import io.github.gandalfthejunior.mtgcommanderstats.cardrecognition.CommanderScan;
import io.github.gandalfthejunior.mtgcommanderstats.cardrecognition.CommanderScan.Deck;
import static io.github.gandalfthejunior.mtgcommanderstats.cardrecognition.CommanderScan.Status.*;
import java.util.List;
import java.util.UUID;

public class ScanTest {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    private static Deck deck(UUID user, String... names) {
        return new Deck(user, UUID.randomUUID(), UUID.randomUUID(), List.of(names));
    }
    private static void sharedCommander() {
        var ada = UUID.randomUUID();
        var dara = UUID.randomUUID();
        var akroma = deck(ada, "Akroma, Angel of Wrath", "Akroma");
        var kwainA = deck(ada, "Kwain, Itinerant Meddler", "Kwain");
        var kwainD = deck(dara, "Kwain, Itinerant Meddler", "Kwain");
        for (var pool : List.of(List.of(akroma, kwainA, kwainD), List.of(kwainD, kwainA, akroma))) {
            for (var lines : List.of(List.of("Akroma", "Kwain"), List.of("Kwain", "Akroma"))) {
                var seats = CommanderScan.resolve(lines, pool);
                var first = seats.get(lines.indexOf("Akroma"));
                var second = seats.get(lines.indexOf("Kwain"));
                check(first.status() == SUGGESTED && first.choices().equals(List.of(akroma)));
                check(second.status() == SUGGESTED && second.choices().equals(List.of(kwainD)));
                check(!first.byExclusion() && second.byExclusion());
            }
            var unknown = CommanderScan.resolve(List.of("Unknown Card", "Kwain"), pool);
            check(unknown.getFirst().status() == UNKNOWN && unknown.getLast().status() == REVIEW);
            var both = CommanderScan.resolve(List.of("Kwain", "Kwain"), pool);
            check(both.stream().allMatch(s -> s.status() == REVIEW));
            var clash = CommanderScan.resolve(List.of("Kwain", "Akroma", "Kwain"), pool);
            check(clash.getFirst().status() == REVIEW && clash.getLast().status() == REVIEW);
            check(clash.get(1).status() == SUGGESTED);
            check(CommanderScan.resolve(List.of("Akroma", "Kwain", "Akroma"), pool)
                    .stream().allMatch(s -> s.status() == REVIEW));
            check(CommanderScan.resolve(List.of("Akroma", "Kwaim"), pool).getLast().status() == REVIEW);
        }
        var third = deck(UUID.randomUUID(), "Kwain");
        var other = deck(dara, "Queen Marchessa");
        var near = CommanderScan.resolve(List.of("Akroma", "Queen Marchesa"),
                List.of(akroma, deck(ada, "Queen Marchesa"), other));
        check(near.getLast().status() == REVIEW);
        var chain = CommanderScan.resolve(List.of("Sisay", "Kwain", "Akroma"),
                List.of(kwainA,kwainD,akroma,deck(dara,"Sisay"),deck(third.userId(),"Sisay")));
        check(chain.getFirst().byExclusion() && chain.getFirst().choices().getFirst().userId().equals(third.userId()));
        var sameOwner = CommanderScan.resolve(List.of("Akroma", "Kwain"),
                List.of(akroma, kwainA, kwainD, deck(dara,"Kwain")));
        check(sameOwner.getLast().status() == REVIEW);
        check(CommanderScan.resolve(List.of("Akroma", "Kwain"), List.of(akroma,kwainA,kwainD,third))
                .getLast().status() == REVIEW);
        var six = CommanderScan.resolve(List.of("Kwain, Itinerant Meddler", "Sisay", "Akroma", "Omnath", "Breya", "Karn"),
                List.of(kwainD, deck(UUID.randomUUID(),"Sisay"), kwainA, akroma, deck(UUID.randomUUID(),"Omnath"),
                        deck(UUID.randomUUID(),"Breya"),deck(UUID.randomUUID(),"Karn")));
        check(six.stream().allMatch(s -> s.status() == SUGGESTED));
        check(six.getFirst().choices().equals(List.of(kwainD)));
    }
    private static Deck pair(UUID user, String a, String b) {
        return new Deck(user,UUID.randomUUID(),UUID.randomUUID(),List.of(a),List.of(b));
    }
    private static void partners() {
        var ada=UUID.randomUUID();
        var dara=UUID.randomUUID();
        var solo=deck(ada,"Akroma");
        var duo=new Deck(dara,UUID.randomUUID(),UUID.randomUUID(),
                List.of("Tymna the Weaver","Tymna"),List.of("Thrasios, Triton Hero","Thrasios"));
        var alt=pair(UUID.randomUUID(),"Tymna","Kraum");
        var pool=List.of(solo,duo,alt);
        for(var lines:List.of(List.of("Thrasios","Tymna","Akroma"),List.of("Tymna","Thrasios","Akroma"),
                List.of("Tymna the Weaver","Thrasios","Akroma"))){
            var seats=CommanderScan.resolve(lines,pool);
            check(seats.size()==2 && seats.getFirst().choices().equals(List.of(duo)));
            check(seats.getFirst().partnerText().equals(lines.get(1)) && seats.getLast().startPosition()==2);
            check(seats.stream().allMatch(s->s.status()==SUGGESTED));
        }
        var same=pair(ada,"Thrasios","Tymna");
        var shared=CommanderScan.resolve(List.of("Akroma","Thrasios","Tymna"),List.of(duo,same,solo));
        check(shared.getLast().byExclusion() && shared.getLast().choices().equals(List.of(duo)));
        check(CommanderScan.resolve(List.of("Tymna","Thrasios","Unknown"),List.of(same,duo))
                .getFirst().status()==REVIEW);
        check(CommanderScan.resolve(List.of("Akroma","Tymna"),pool).getLast().status()==UNKNOWN);
        check(CommanderScan.resolve(List.of("Akroma","Tymna",""),pool,2).getLast().status()==UNKNOWN);
        check(CommanderScan.resolve(List.of("Akroma","Tymna","Tymna"),pool,2).getLast().status()==UNKNOWN);
        check(CommanderScan.resolve(List.of("Akroma","Tymna","Kraum"),pool).getLast().choices().equals(List.of(alt)));
        check(CommanderScan.resolve(List.of("Akroma","Tymna","Thrasios"),List.of(solo,same))
                .stream().allMatch(s->s.status()==REVIEW));
        var ambiguous=List.of(solo,duo,deck(dara,"Tymna"),deck(UUID.randomUUID(),"Thrasios"));
        var three=List.of("Tymna","Thrasios","Akroma");
        check(CommanderScan.resolve(three,ambiguous,CommanderScan.AUTO,1).size()==2);
        var partial=CommanderScan.resolve(List.of("Akroma","Tymna",""),pool,CommanderScan.AUTO,2);
        check(partial.size()==2 && partial.getLast().status()==UNKNOWN);
        var mixed=CommanderScan.resolve(List.of("Unknown","Tymna","Thrasios","Tymna","Akroma"),
                pool,CommanderScan.AUTO,1);
        check(mixed.size()==3 && mixed.getFirst().status()==UNKNOWN && mixed.get(1).choices().equals(List.of(duo)));
        for(int stacks:new int[]{3,4,-1}) {
            try { CommanderScan.resolve(three,pool,CommanderScan.AUTO,stacks); throw new AssertionError("invalid stack"); }
            catch (CommanderScan.GroupingException expected) { }
        }
        try { CommanderScan.resolve(three,ambiguous); throw new AssertionError("ambiguous pair"); }
        catch (CommanderScan.GroupingException expected) { }
        check(CommanderScan.resolve(three,ambiguous,0).size()==3);
        check(CommanderScan.resolve(three,ambiguous,1).size()==2);
        for(int mask:new int[]{3,4,8,-2}) {
            try { CommanderScan.resolve(three,pool,mask); throw new AssertionError("invalid mask"); }
            catch (CommanderScan.GroupingException expected) { }
        }
        try { CommanderScan.resolve(List.of("Thrasios","Tymna","Kraum","Akroma"),pool);
            throw new AssertionError("overlapping pairs"); } catch (CommanderScan.GroupingException expected) { }
        var cards=List.of("Alpha","Bravo","Charlie","Delta","Echo","Foxtrot","Golf","Hotel","India","Juliet","Kilo","Lima");
        var six=new java.util.ArrayList<Deck>();
        for(int i=0;i<12;i+=2)six.add(pair(UUID.randomUUID(),cards.get(i),cards.get(i+1)));
        var seats=CommanderScan.resolve(cards,six);
        check(seats.size()==6 && seats.stream().allMatch(s->s.status()==SUGGESTED));
        check(seats.getLast().choices().equals(List.of(six.getLast())));
    }
    public static void main(String[] args) throws Exception {
        check(Benchmark.median(List.of(1L, 9L)) == 5 && Benchmark.median(List.of(1L, 2L, 9L)) == 2);
        partners();
        sharedCommander();
        var a = UUID.randomUUID();
        var b = UUID.randomUUID();
        Deck krenko = deck(a, "Krenko, Mob Boss", "Krenko der Boss");
        Deck queen = deck(b, "Queen Marchesa", "Königin Marchesa");
        var roster = List.of(krenko, queen);
        var seats = CommanderScan.resolve(List.of("KÖNIGIN MARCHESA", "", "Krenko, Mob B0ss"), roster);
        check(seats.getFirst().choices().equals(List.of(queen)));
        check(seats.get(1).status() == UNKNOWN && seats.get(1).choices().isEmpty());
        check(seats.getLast().startPosition() == 3 && seats.getLast().status() == SUGGESTED);
        check(seats.getLast().choices().equals(List.of(krenko)));
        var same = new Deck(b, UUID.randomUUID(), krenko.oracleId(), krenko.names());
        var shared = CommanderScan.resolve(List.of("Krenko der Boss", "Some other card"), List.of(krenko, same));
        check(shared.getFirst().status() == REVIEW && shared.getFirst().choices().size() == 2);
        check(shared.getLast().status() == UNKNOWN);
        var duplicate = CommanderScan.resolve(List.of("Krenko der Boss", "Krenko Mob Boss"), roster);
        check(duplicate.stream().allMatch(s -> s.status() == REVIEW));
        var owner = CommanderScan.resolve(List.of("Sisay", "Krenko der Boss"), List.of(krenko, deck(a,"Sisay")));
        check(owner.stream().allMatch(s -> s.status() == REVIEW));
        var near = CommanderScan.resolve(List.of("Queen Marchesa","Kren"),List.of(queen, deck(a,"Queen Marchessa"),krenko));
        check(near.getFirst().status() == REVIEW && near.getLast().status() == UNKNOWN);
        for (int count = 2; count <= 6; count++) {
            var empty = CommanderScan.resolve(java.util.Collections.nCopies(count,""), roster);
            check(empty.size() == count && empty.getLast().startPosition() == count);
        }
        for (byte[] bad : List.of(new byte[0], new byte[]{1}, new byte[]{4,1,1}, new byte[]{7}, new byte[800000])) {
            try {
                LocalScanner.recognize(bad);
                throw new AssertionError("Invalid input accepted");
            } catch (IllegalArgumentException expected) { }
        }
        System.out.println("Seat order, aliases, fuzzy matches, shared commanders, user collisions and payload bounds passed.");
    }
}
