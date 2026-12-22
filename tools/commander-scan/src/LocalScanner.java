import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import io.github.gandalfthejunior.mtgcommanderstats.cardrecognition.CommanderScan;
import io.github.gandalfthejunior.mtgcommanderstats.cardrecognition.CommanderScan.Deck;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Throwaway loopback harness. Never deploy this server or trust its roster in the application. */
public class LocalScanner {
    private static final int PORT = Integer.getInteger("commander.port", 8765);
    private static final int WIDTH = 960, HEIGHT = 120, PIXELS = WIDTH * HEIGHT;
    private static final int MAX_BYTES = 1 + 12 * PIXELS + 64000;

    private static String tesseract;

    public static void main(String[] args) throws Exception {
        System.setProperty("sun.net.httpserver.maxReqTime", "45");
        System.setProperty("sun.net.httpserver.maxRspTime", "60");
        System.setProperty("jdk.httpserver.maxConnections", "32");
        var languages = new ProcessBuilder("tesseract", "--list-langs").redirectErrorStream(true).start();
        try (var output = languages.inputReader()) {
            if (!output.lines().toList().containsAll(List.of("eng", "deu")) || languages.waitFor() != 0) {
                throw new IOException("Install both eng and deu for Tesseract. Check TESSDATA_PREFIX.");
            }
        }
        var version = new ProcessBuilder("tesseract", "--version").redirectErrorStream(true).start();
        try (var output = version.inputReader()) {
            tesseract = output.lines().findFirst().orElse("unknown").strip();
        }
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", PORT), 4);
        server.createContext("/", LocalScanner::handle);
        server.start();
        System.out.println("Commander Scan  http://127.0.0.1:" + PORT + "/  (Ctrl+C to stop)");
    }

    private static void handle(HttpExchange exchange) throws IOException {
        try (exchange) {
            var headers = exchange.getResponseHeaders();
            headers.set("Cache-Control", "no-store");
            headers.set("X-Content-Type-Options", "nosniff");
            headers.set("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; "
                    + "frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
            String path = exchange.getRequestURI().getPath();
            var request = exchange.getRequestHeaders();
            if (!List.of("127.0.0.1:" + PORT, "localhost:" + PORT).contains(request.getFirst("Host"))) {
                reply(exchange, 403, "Forbidden");
            } else if (exchange.getRequestMethod().equals("GET")) {
                String resource = path.equals("/") ? "/index.html" : path;
                String type = switch (resource) {
                    case "/index.html", "/evaluate.html" -> "text/html";
                    case "/scan.js", "/cards.js", "/pipeline.js", "/render.js", "/score.js", "/evaluate.js" -> "text/javascript";
                    case "/scan.css" -> "text/css";
                    case "/decks.txt" -> "text/plain";
                    case "/synthetic-cases.json" -> "application/json";
                    default -> null;
                };
                if (type == null) {
                    reply(exchange, 404, "Not found");
                    return;
                }
                resource(exchange, resource, type);
            } else if (path.equals("/scan") && exchange.getRequestMethod().equals("POST")
                    && "1".equals(request.getFirst("X-Local-Scan"))
                    && ("http://" + request.getFirst("Host")).equals(request.getFirst("Origin"))) {
                String result;
                long started = System.nanoTime();
                try {
                    String grouping = request.getFirst("X-Partners");
                    int mask = grouping == null || grouping.equals("auto") ? CommanderScan.AUTO : Integer.parseInt(grouping);
                    String stacks = request.getFirst("X-Stacks");
                    result = recognize(exchange.getRequestBody().readNBytes(MAX_BYTES + 1), mask,
                            stacks == null ? 0 : Integer.parseInt(stacks));
                } catch (CommanderScan.GroupingException ex) {
                    reply(exchange, 422, ex.getMessage());
                    return;
                } catch (IllegalArgumentException ex) {
                    reply(exchange, 400, "Bilddaten oder Deckliste ungültig. Bitte das Format prüfen.");
                    return;
                } catch (IOException | InterruptedException ex) {
                    if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
                    reply(exchange, 503, "OCR fehlgeschlagen. Tesseract und Sprachdaten prüfen.");
                    return;
                }
                headers.set("X-Ocr-Millis", String.valueOf((System.nanoTime() - started) / 1_000_000));
                headers.set("X-Tesseract", tesseract);
                reply(exchange, 200, result);
            } else {
                reply(exchange, 403, "Forbidden");
            }
        }
    }

    private static void resource(HttpExchange x, String path, String type) throws IOException {
        try (var input = LocalScanner.class.getResourceAsStream("/web" + path)) {
            x.getResponseHeaders().set("Content-Type", type + "; charset=utf-8");
            reply(x, 200, new String(input.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    private static void reply(HttpExchange exchange, int code, String message) throws IOException {
        byte[] bytes = message.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().putIfAbsent("Content-Type", List.of("text/plain; charset=utf-8"));
        exchange.sendResponseHeaders(code, bytes.length);
        exchange.getResponseBody().write(bytes);
    }

    // One byte for the physical card count, fixed-size grayscale strips, then the UTF-8 test roster.
    // Avoids decoding arbitrary uploaded files or sending the rest of the photo.
    static String recognize(byte[] body) throws IOException, InterruptedException {
        return recognize(body, CommanderScan.AUTO);
    }

    static String recognize(byte[] body, int mask) throws IOException, InterruptedException {
        return recognize(body, mask, 0);
    }

    static String recognize(byte[] body, int mask, int stacks) throws IOException, InterruptedException {
        int count = body.length == 0 ? 0 : body[0];
        int offset = 1 + count * PIXELS;
        if (count < 2 || count > 12 || body.length <= offset || body.length > MAX_BYTES
                || body.length - offset > 64000) throw new IllegalArgumentException();
        var rows = new String(body, offset, body.length - offset, StandardCharsets.UTF_8)
                .lines().filter(s -> !s.isBlank()).toList();
        if (rows.isEmpty() || rows.size() > 200) throw new IllegalArgumentException();
        var decks = new ArrayList<Deck>();
        for (String row : rows) {
            String[] fields = row.strip().split("\\s*\\|\\s*", -1);
            if (fields.length < 3 || fields.length > 6 || fields[0].isBlank() || fields[1].isBlank()) {
                throw new IllegalArgumentException();
            }
            var names = new ArrayList<String>();
            var partners = new ArrayList<String>();
            boolean paired = fields[2].contains("+");
            for (int i=2; i<fields.length; i++) {
                var parts = fields[i].split("\\s*\\+\\s*", -1);
                if (parts.length != (paired ? 2 : 1)) throw new IllegalArgumentException("Invalid pair");
                names.add(parts[0]);
                if (paired) partners.add(parts[1]);
            }
            decks.add(new Deck(id(fields[0]), id("row-" + decks.size()), id(fields[2]), names, partners));
        }
        var titles = new ArrayList<BufferedImage>();
        for (int i = 0; i < count; i++) {
            var image = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_BYTE_GRAY);
            image.getRaster().setDataElements(0, 0, WIDTH, HEIGHT,
                    java.util.Arrays.copyOfRange(body, 1 + i * PIXELS, 1 + (i + 1) * PIXELS));
            titles.add(image);
        }
        var response = new StringBuilder();
        for (var seat : new CommanderScan().scan(titles, decks, mask, stacks)) {
            if (seat.partnerText() != null) response.append("PAIR_");
            response.append(seat.byExclusion() ? "INFERRED" : seat.status().name()).append('\t').append(seat.text());
            if (seat.partnerText() != null) response.append('\t').append(seat.partnerText());
            for (var choice : seat.choices()) response.append('\t').append(decks.indexOf(choice));
            response.append('\n');
        }
        return response.toString();
    }

    private static UUID id(String key) {
        return UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8));
    }
}
