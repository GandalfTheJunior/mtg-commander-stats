package io.github.gandalfthejunior.mtgcommanderstats.cardrecognition;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Cards are ordered from left to right. Adjacent partners occupy one seat. */
public final class CommanderScan {
    public record Deck(UUID userId, UUID deckId, UUID oracleId, List<String> names, List<String> partners) {
        public Deck(UUID userId, UUID deckId, UUID oracleId, List<String> names) {
            this(userId, deckId, oracleId, names, List.of());
        }
        public Deck {
            names = List.copyOf(names);
            partners = List.copyOf(partners);
            if (names.isEmpty() || java.util.stream.Stream.concat(names.stream(),partners.stream())
                    .anyMatch(s -> s.isBlank() || s.length() > 150 || normalize(s).isEmpty())) {
                throw new IllegalArgumentException("Invalid name");
            }
            if (!partners.isEmpty()) {
                var first = names.stream().map(CommanderScan::normalize).toList();
                if (partners.stream().map(CommanderScan::normalize).anyMatch(first::contains))
                    throw new IllegalArgumentException("Identical partners");
            }
        }
        public boolean paired() { return !partners.isEmpty(); }
    }

    public enum Status { SUGGESTED, REVIEW, UNKNOWN }
    public record Seat(int startPosition, String text, Status status, List<Deck> choices, boolean byExclusion, String partnerText) {
        private Seat with(Status newStatus, List<Deck> selected, boolean inferred) {
            return new Seat(startPosition, text, newStatus, selected, inferred, partnerText);
        }
    }
    private record Score(Deck deck, double value, boolean strong) {}
    public static final int AUTO = -1;
    public static final class GroupingException extends IllegalArgumentException {
        private static final long serialVersionUID = 1L;
        public GroupingException() {
            super("Bitte die Aufteilung prüfen. Markiere zusammengehörige Karten oder lasse sie einzeln und lies die Namen erneut. Eine Runde hat 2 bis 6 Startplätze.");
        }
    }

    private final TesseractReader reader = new TesseractReader();

    public List<Seat> scan(List<BufferedImage> titles, List<Deck> eligible) throws IOException, InterruptedException {
        return scan(titles, eligible, AUTO);
    }

    public List<Seat> scan(List<BufferedImage> titles, List<Deck> eligible, int mask) throws IOException, InterruptedException {
        return scan(titles, eligible, mask, 0);
    }

    public List<Seat> scan(List<BufferedImage> titles, List<Deck> eligible, int mask, int stacks) throws IOException, InterruptedException {
        checkGrouping(titles.size(),mask);
        checkStacks(titles.size(),mask,stacks);
        var lines = new ArrayList<String>();
        for (var image : titles) {
            lines.add(reader.read(image));
        }
        return resolve(lines, eligible, mask, stacks);
    }

    /** Reserve uncontested direct matches first. Exclusion only breaks ties for the same commander. */
    public static List<Seat> resolve(List<String> lines, List<Deck> eligible) {
        return resolve(lines, eligible, AUTO);
    }

    // Bit i joins physical cards i and i+1. A manual mask of zero keeps all cards separate.
    public static List<Seat> resolve(List<String> lines, List<Deck> eligible, int mask) {
        return resolve(lines, eligible, mask, 0);
    }

    public static List<Seat> resolve(List<String> lines, List<Deck> eligible, int mask, int stacks) {
        checkGrouping(lines.size(),mask);
        checkStacks(lines.size(),mask,stacks);
        if (mask == AUTO) mask = autoPairs(lines,eligible,stacks);
        checkGrouping(lines.size(),mask);
        var seats = new ArrayList<Seat>();
        for (int i=0; i<lines.size(); i++) {
            String first = lines.get(i);
            String second = (mask & (1<<i)) == 0 ? null : lines.get(++i);
            seats.add(match(seats.size()+1, first, second, eligible));
        }
        var claimed = new HashSet<UUID>();
        var conflicts = new HashSet<UUID>();
        for (var seat : seats) {
            if (seat.status() != Status.SUGGESTED) continue;
            var user = seat.choices().getFirst().userId();
            if (!claimed.add(user)) conflicts.add(user);
        }
        claimed.removeAll(conflicts);
        var tied = new ArrayList<Seat>();
        for (var seat : seats) {
            if (seat.status() == Status.SUGGESTED && conflicts.contains(seat.choices().getFirst().userId())) {
                seats.set(seat.startPosition()-1, seat.with(Status.REVIEW, seat.choices(), false));
            } else if (seat.choices().size() > 1 && sameCommander(seat)) {
                tied.add(seat);
            }
        }
        // Compute a whole round before assigning anyone, so seat order cannot break a tie.
        while (!tied.isEmpty() && !claimed.isEmpty()) {
            var proposals = new ArrayList<Seat>();
            var proposed = new HashSet<UUID>();
            for (var seat : tied) {
                var remaining = seat.choices().stream().filter(d -> !claimed.contains(d.userId())).toList();
                if (remaining.size() != 1) continue;
                var user = remaining.getFirst().userId();
                if (!proposed.add(user)) conflicts.add(user);
                proposals.add(seat.with(Status.SUGGESTED, remaining, true));
            }
            int before = claimed.size();
            for (var proposal : proposals) {
                var user = proposal.choices().getFirst().userId();
                if (conflicts.contains(user)) continue;
                seats.set(proposal.startPosition()-1, proposal);
                claimed.add(user);
            }
            if (before == claimed.size()) break;
            tied.removeIf(s -> seats.get(s.startPosition()-1).byExclusion());
        }
        return List.copyOf(seats);
    }

    private static boolean sameCommander(Seat seat) {
        String text = normalize(seat.text());
        var first = seat.choices().getFirst();
        if (seat.partnerText() != null) {
            String second = normalize(seat.partnerText());
            for (String a : first.names()) for (String b : first.partners()) {
                String x = normalize(a), y = normalize(b);
                boolean shared = seat.choices().stream().allMatch(d ->
                        has(d.names(),x) && has(d.partners(),y) || has(d.names(),y) && has(d.partners(),x));
                if (shared && (strong(text,similarity(text,x)) && strong(second,similarity(second,y))
                        || strong(text,similarity(text,y)) && strong(second,similarity(second,x)))) return true;
            }
            return false;
        }
        return first.names().stream().map(CommanderScan::normalize)
                .filter(name -> strong(text, similarity(text, name)))
                .anyMatch(name -> seat.choices().stream().allMatch(d -> has(d.names(),name)));
    }

    private static boolean has(List<String> aliases, String normalized) {
        return aliases.stream().map(CommanderScan::normalize).anyMatch(normalized::equals);
    }

    private static boolean strong(String text, double score) {
        return score == 1 || (score >= 0.90 && text.length() >= 10);
    }

    private static void checkGrouping(int n, int mask) {
        if (n < 2 || n > 12) throw new IllegalArgumentException("Expected 2 to 12 cards");
        if (mask == AUTO) return;
        int seats = n - Integer.bitCount(mask);
        if (mask < 0 || mask >= (1 << (n-1)) || (mask & (mask >> 1)) != 0 || seats < 2 || seats > 6)
            throw new GroupingException();
    }

    // A visible stack fixes the seat even when a name is unreadable. Other seats
    // can still be paired by name, so check the final seat count after autoPairs.
    private static void checkStacks(int n, int mask, int stacks) {
        if (stacks < 0 || stacks >= (1 << (n-1)) || (stacks & (stacks >> 1)) != 0
                || (mask & stacks) != stacks) throw new GroupingException();
    }

    private static int autoPairs(List<String> lines, List<Deck> eligible, int stacks) {
        if (eligible.stream().noneMatch(Deck::paired)) return stacks;
        int mask = stacks;
        int reserved = stacks | (stacks << 1) | (stacks >> 1);
        for (int i=0; i+1<lines.size(); i++) {
            if ((reserved & (1 << i)) != 0) continue;
            String a = normalize(lines.get(i)), b = normalize(lines.get(i+1));
            if (a.equals(b)) continue;
            if (eligible.stream().filter(Deck::paired).noneMatch(d -> score(d,a,b).strong())) continue;
            // Do not guess if the same cards could be two independent decks.
            if (singleExists(a,eligible) && singleExists(b,eligible)) throw new GroupingException();
            mask |= 1 << i;
        }
        return mask;
    }

    private static boolean singleExists(String text, List<Deck> eligible) {
        return eligible.stream().anyMatch(d -> !d.paired() && strong(text,best(text,d.names())));
    }

    private static double best(String text, List<String> aliases) {
        if (text.length()<4 || text.length()>160) return 0;
        return aliases.stream().mapToDouble(name -> similarity(text,normalize(name))).max().orElse(0);
    }

    // Score both orientations. A perfect reading on one side cannot compensate for a missing partner.
    private static Score score(Deck d, String a, String b) {
        double left = best(a,d.names());
        if (b == null) return new Score(d,left,strong(a,left));
        if (a.equals(b)) return new Score(d,0,false);
        double right = best(b,d.partners()), swappedLeft = best(a,d.partners()), swappedRight = best(b,d.names());
        double value = Math.max(Math.min(left,right),Math.min(swappedLeft,swappedRight));
        boolean confident = strong(a,left) && strong(b,right) || strong(a,swappedLeft) && strong(b,swappedRight);
        return new Score(d,value,confident);
    }

    private static Seat match(int position, String line, String partner, List<Deck> eligible) {
        String a = normalize(line), b = partner == null ? null : normalize(partner);
        var scores = eligible.stream().filter(d -> d.paired() == (b != null)).map(d -> score(d,a,b))
                .filter(s -> s.value() >= 0.72)
                .sorted(Comparator.comparingDouble(Score::value).reversed()).toList();
        if (scores.isEmpty()) return new Seat(position,line,Status.UNKNOWN,List.of(),false,partner);
        var best = scores.getFirst();
        var choices = scores.stream().filter(s -> best.value() - s.value() < 0.12).map(Score::deck).toList();
        boolean clear = choices.size() == 1 && best.strong();
        return new Seat(position,line,clear ? Status.SUGGESTED : Status.REVIEW,choices,false,partner);
    }

    private static String normalize(String s) {
        return Normalizer.normalize(s.toLowerCase(Locale.ROOT).replace("ß", "ss"), Normalizer.Form.NFD)
                .replaceAll("[^a-z0-9]", "");
    }

    private static double similarity(String a, String b) {
        int[] row = new int[b.length() + 1];
        for (int j = 0; j < row.length; j++) row[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int diagonal = row[0];
            row[0] = i;
            for (int j = 1; j < row.length; j++) {
                int above = row[j];
                row[j] = Math.min(Math.min(row[j - 1], above) + 1,
                        diagonal + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
                diagonal = above;
            }
        }
        return 1.0 - (double) row[b.length()] / Math.max(a.length(), b.length());
    }
}
