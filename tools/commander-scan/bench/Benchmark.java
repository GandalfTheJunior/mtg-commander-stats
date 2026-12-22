import io.github.gandalfthejunior.mtgcommanderstats.cardrecognition.CommanderScan;
import io.github.gandalfthejunior.mtgcommanderstats.cardrecognition.CommanderScan.Deck;
import java.awt.Color;
import java.awt.Font;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/** Measures OCR cost on Linux. Title strips are synthetic with added noise, not photos. */
public class Benchmark {
    private static final List<String> NAMES = List.of("Tymna the Weaver", "Thrasios, Triton Hero", "Kraum, Ludevic's Opus",
            "Ishai, Ojutai Dragonspeaker", "Akiri, Line-Slinger", "Silas Renn, Seeker Adept", "Vial Smasher the Fierce",
            "Sidar Kondo of Jamuraa", "Bruse Tarl, Boorish Herder", "Ikra Shidiqi, the Usurper", "Reyhan, Last of the Abzan",
            "Ludevic, Necro-Alchemist");
    private static final AtomicLong PEAK_ONE = new AtomicLong(), PEAK_ALL = new AtomicLong(), PEAK_JVM = new AtomicLong();

    public static void main(String[] args) throws Exception {
        List<BufferedImage> strips = new ArrayList<>();
        Random random = new Random(583);
        for (String name : NAMES) strips.add(strip(name, random));
        List<Deck> decks = new ArrayList<>();
        for (int i = 0; i < NAMES.size(); i += 2) {
            decks.add(new Deck(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), List.of(NAMES.get(i)), List.of(NAMES.get(i + 1))));
        }
        if (args[0].equals("hang")) hang(args[1], strips, decks);
        else load(strips, decks);
    }

    private static void load(List<BufferedImage> strips, List<Deck> decks) throws Exception {
        System.out.printf("Processors %d, memory limit %s%n", Runtime.getRuntime().availableProcessors(), read("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"));
        Thread sampler = Thread.ofPlatform().daemon().start(Benchmark::sample);
        report("Process start only", 20, () -> {
            Process p = new ProcessBuilder("tesseract", "--version").redirectErrorStream(true).start();
            p.getInputStream().readAllBytes();
            return p.waitFor() == 0;
        });
        report("Scan, 2 cards", 10, () -> scan(strips.subList(0, 2), decks, 1));
        report("Scan, 6 cards", 10, () -> scan(strips.subList(0, 6), decks, 3));
        report("Scan, 12 cards", 6, () -> scan(strips, decks, 6));
        for (int parallel : new int[]{2, 4, 8}) {
            PEAK_ALL.set(0);
            List<Long> times = new ArrayList<>();
            AtomicInteger failed = new AtomicInteger();
            long start = System.nanoTime(), cpu = childCpuMillis();
            try (ExecutorService pool = Executors.newFixedThreadPool(parallel)) {
                List<Future<Long>> all = new ArrayList<>();
                for (int i = 0; i < parallel * 2; i++) all.add(pool.submit(() -> {
                    long t = System.nanoTime();
                    try { if (!scan(strips, decks, 6)) failed.incrementAndGet(); }
                    catch (IOException e) { failed.incrementAndGet(); }
                    return millis(t);
                }));
                for (Future<Long> f : all) times.add(f.get());
            }
            times.sort(null);
            System.out.printf("%d scans of 12 cards at once: median %d ms, maximum %d ms, failed %d of %d, %.1f scans per second, OCR CPU %d ms per scan, OCR memory %d MiB%n",
                    parallel, median(times), times.getLast(), failed.get(), times.size(),
                    times.size() * 1000.0 / millis(start), (childCpuMillis() - cpu) / times.size(), PEAK_ALL.get() / 1024);
        }
        sampler.interrupt();
        System.out.printf("Peak memory: one OCR process %d MiB, harness JVM %d MiB, container including file cache %d MiB%n", PEAK_ONE.get() / 1024,
                PEAK_JVM.get() / 1024, Long.parseLong(read("/sys/fs/cgroup/memory.peak", "/sys/fs/cgroup/memory/memory.max_usage_in_bytes")) / 1048576);
    }

    private static boolean scan(List<BufferedImage> strips, List<Deck> decks, int seats) throws IOException, InterruptedException {
        // The two-card case holds one pair, so keep its cards separate to satisfy the minimum of two seats.
        List<CommanderScan.Seat> result = new CommanderScan().scan(strips, decks, seats == 1 ? 0 : CommanderScan.AUTO);
        return seats == 1 ? result.size() == 2 : result.size() == seats
                && result.stream().allMatch(s -> s.status() == CommanderScan.Status.SUGGESTED);
    }

    private static void report(String label, int runs, Callable<Boolean> task) throws Exception {
        List<Long> times = new ArrayList<>();
        int failed = 0;
        PEAK_ALL.set(0);
        long cpu = childCpuMillis();
        for (int i = 0; i < runs; i++) {
            long t = System.nanoTime();
            if (!task.call()) failed++;
            times.add(millis(t));
        }
        long used = (childCpuMillis() - cpu) / runs;
        long first = times.getFirst();
        times.sort(null);
        System.out.printf("%s: first %d ms, median %d ms, maximum %d ms, wrong %d of %d, OCR CPU %d ms, OCR memory %d MiB%n", label, first,
                median(times), times.getLast(), failed, runs, used, PEAK_ALL.get() / 1024);
    }

    private static void hang(String kind, List<BufferedImage> strips, List<Deck> decks) throws Exception {
        try (ExecutorService pool = Executors.newSingleThreadExecutor(Thread.ofPlatform().daemon().factory())) {
            long start = System.nanoTime();
            Future<Boolean> result = pool.submit(() -> scan(strips, decks, 6));
            String outcome;
            try { outcome = "returned " + result.get(8, TimeUnit.SECONDS); }
            catch (java.util.concurrent.ExecutionException e) { outcome = "failed with " + e.getCause().getMessage(); }
            catch (java.util.concurrent.TimeoutException e) { outcome = "still blocked, the five-second limit did not apply"; }
            long children = ProcessHandle.current().descendants().count();
            System.out.printf("OCR process %s: %s after %d ms, %d process(es) left%n", kind, outcome, millis(start), children);
            System.out.flush();
            ProcessHandle.current().descendants().forEach(ProcessHandle::destroyForcibly);
            Runtime.getRuntime().halt(0);
        }
    }

    private static BufferedImage strip(String name, Random random) {
        BufferedImage image = new BufferedImage(960, 120, BufferedImage.TYPE_BYTE_GRAY);
        var g = image.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, 960, 120);
        g.setColor(Color.BLACK);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setFont(new Font("DejaVu Serif", Font.BOLD, 46));
        g.drawString(name, 24, 78);
        g.dispose();
        byte[] pixels = new byte[960 * 120];
        image.getRaster().getDataElements(0, 0, 960, 120, pixels);
        for (int i = 0; i < pixels.length; i++) {
            pixels[i] = (byte) Math.clamp((pixels[i] & 255) - 14 + (int) (random.nextGaussian() * 14), 0, 255);
        }
        image.getRaster().setDataElements(0, 0, 960, 120, pixels);
        return image;
    }

    static long median(List<Long> sorted) {
        int middle = sorted.size() / 2;
        return sorted.size() % 2 == 1 ? sorted.get(middle) : Math.round((sorted.get(middle - 1) + sorted.get(middle)) / 2.0);
    }
    private static long millis(long start) {
        return (System.nanoTime() - start) / 1_000_000;
    }
    /** User and system time of finished child processes. Linux reports 100 ticks per second. */
    private static long childCpuMillis() throws IOException {
        String stat = Files.readString(Path.of("/proc/self/stat"));
        String[] fields = stat.substring(stat.lastIndexOf(')') + 2).split(" ");
        return (Long.parseLong(fields[13]) + Long.parseLong(fields[14])) * 10;
    }
    private static void sample() {
        while (!Thread.currentThread().isInterrupted()) {
            long all = ProcessHandle.current().children().mapToLong(p -> {
                long size = resident(p.pid(), "tesseract");
                PEAK_ONE.accumulateAndGet(size, Math::max);
                return size;
            }).sum();
            PEAK_ALL.accumulateAndGet(all, Math::max);
            PEAK_JVM.accumulateAndGet(resident(ProcessHandle.current().pid(), "java"), Math::max);
            try { Thread.sleep(5); } catch (InterruptedException e) { return; }
        }
    }
    /** Checks the name because a new child is briefly still a copy of the JVM. */
    private static long resident(long pid, String name) {
        try {
            List<String> status = Files.readAllLines(Path.of("/proc/" + pid + "/status"));
            if (!status.getFirst().equals("Name:\t" + name)) return 0;
            return status.stream().filter(l -> l.startsWith("VmRSS:"))
                    .mapToLong(l -> Long.parseLong(l.replaceAll("\\D", ""))).findFirst().orElse(0);
        } catch (IOException | java.util.NoSuchElementException e) { return 0; }
    }
    private static String read(String... paths) throws IOException {
        for (String path : paths) if (Files.exists(Path.of(path))) return Files.readString(Path.of(path)).strip();
        return "0";
    }
}
