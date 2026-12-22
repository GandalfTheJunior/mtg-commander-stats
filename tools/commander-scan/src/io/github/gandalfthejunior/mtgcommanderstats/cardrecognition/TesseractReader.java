package io.github.gandalfthejunior.mtgcommanderstats.cardrecognition;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageOutputStream;

/** Single line, CPU only. No shell, photo files or OCR logs. */
final class TesseractReader {
    String read(BufferedImage title) throws IOException, InterruptedException {
        var builder = new ProcessBuilder("tesseract", "stdin", "stdout", "-l", "eng+deu", "--psm", "7");
        builder.environment().put("OMP_THREAD_LIMIT", "1");
        builder.redirectError(ProcessBuilder.Redirect.DISCARD);
        var process = builder.start();
        try {
            try (var input = process.getOutputStream(); var stream = new MemoryCacheImageOutputStream(input)) {
                ImageIO.write(title, "png", stream);
            }
            if (!process.waitFor(5, TimeUnit.SECONDS) || process.exitValue() != 0) {
                throw new IOException("OCR failed or timed out");
            }
            try (var output = process.getInputStream()) {
                return new String(output.readNBytes(512), StandardCharsets.UTF_8)
                        .replaceAll("[\\p{Cntrl}]+", " ").strip();
            }
        } finally {
            if (process.isAlive()) process.destroyForcibly();
        }
    }
}
