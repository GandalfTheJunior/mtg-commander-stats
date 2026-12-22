import java.awt.Color;
import java.awt.Font;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

// Optional integration check. Run with Tesseract on PATH and TESSDATA_PREFIX set.
public class SharedOcrTest {
    public static void main(String[] args) throws Exception {
        var request = new ByteArrayOutputStream();
        request.write(2);
        for (String line : new String[]{"Kwain, Itinerant Meddler", "Akroma, Angel of Wrath"}) {
            var strip = new BufferedImage(960, 120, BufferedImage.TYPE_BYTE_GRAY);
            var g = strip.createGraphics();
            g.setColor(Color.WHITE);
            g.fillRect(0,0,960,120);
            g.setColor(Color.BLACK);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setFont(new Font("Serif", Font.BOLD, 58));
            g.drawString(line,24,80);
            g.dispose();
            request.write((byte[])strip.getRaster().getDataElements(0,0,960,120,null));
        }
        request.write("""
                Ada | Deck A | Akroma, Angel of Wrath
                Ada | Deck K | Kwain, Itinerant Meddler
                Dara | Deck K | Kwain, Itinerant Meddler
                """.getBytes(StandardCharsets.UTF_8));
        String response = LocalScanner.recognize(request.toByteArray());
        System.out.print(response);
        var lines = response.lines().toList();
        if (lines.size()!=2 || !lines.get(0).startsWith("INFERRED\t") || !lines.get(0).endsWith("\t2")
                || !lines.get(1).startsWith("SUGGESTED\t") || !lines.get(1).endsWith("\t0")) {
            throw new AssertionError("Expected Dara for Kwain and Ada for Akroma");
        }
        var partner = new ByteArrayOutputStream();
        partner.write(3);
        for(String name : new String[]{"Karn, Silver Golem","Thrasios, Triton Hero","Tymna the Weaver"}) {
            var strip=new BufferedImage(960,120,BufferedImage.TYPE_BYTE_GRAY);
            var g=strip.createGraphics();
            g.setColor(Color.WHITE);
            g.fillRect(0,0,960,120);
            g.setColor(Color.BLACK);
            g.setFont(new Font("Serif",Font.BOLD,58));
            g.drawString(name,24,80);
            g.dispose();
            partner.write((byte[])strip.getRaster().getDataElements(0,0,960,120,null));
        }
        partner.write(("Ada | Solo | Karn, Silver Golem\nDara | Duo | Tymna the Weaver + Thrasios, Triton Hero")
                .getBytes(StandardCharsets.UTF_8));
        var paired=LocalScanner.recognize(partner.toByteArray());
        System.out.print(paired);
        if(paired.lines().count()!=2 || !paired.contains("PAIR_SUGGESTED\tThrasios, Triton Hero\tTymna the Weaver\t1"))
            throw new AssertionError("Expected one seat for both partners");
    }
}
