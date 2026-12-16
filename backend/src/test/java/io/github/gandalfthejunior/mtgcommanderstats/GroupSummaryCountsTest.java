package io.github.gandalfthejunior.mtgcommanderstats;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameResult;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpStatus.CREATED;
import static org.springframework.http.HttpStatus.NO_CONTENT;
import static org.springframework.http.HttpStatus.OK;

/** Member and game counts in every group summary response (#537). */
class GroupSummaryCountsTest extends GameTestSupport {

    @Test
    void createdGroupHasItsOwnerAndNoGames() throws Exception {
        Actor owner = register("solo", "Solo");

        JsonNode created = expect(owner, "POST", "/api/groups", "{\"name\":\"Solo Pod\"}", CREATED.value());

        assertThat(created.get("memberCount").asLong()).isEqualTo(1);
        assertThat(created.get("gameCount").asLong()).isZero();
        assertThat(summaries(owner)).containsExactly(Map.entry(id(created), List.of(1L, 0L)));
    }

    @Test
    void actorWithoutGroupsReceivesAnEmptyList() throws Exception {
        Actor loner = register("loner", "Loner");

        assertThat(expect(loner, "GET", "/api/groups", "", OK.value()).isEmpty()).isTrue();
    }

    @Test
    void countsActiveMembersIncludingQuickProfilesAndPersistedGamesPerGroup() throws Exception {
        Fixture f = fixture();
        String group = "/api/groups/" + f.groupId();
        expect(f.owner(), "POST", group + "/quick-profiles", "", CREATED.value());
        createGame(f.creator().id(), f.groupId(), assignments(f), GameResult.WIN, f.creator().id());
        UUID deleted = createGame(f.creator().id(), f.groupId(), assignments(f), GameResult.DRAW, null).id();
        createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.WIN, f.member().id());
        // Owner, two joined members and one quick profile; three games recorded.
        assertThat(summaries(f.owner()).get(f.groupId())).containsExactly(4L, 3L);

        expect(f.owner(), "DELETE", group + "/games/" + deleted, "", NO_CONTENT.value());
        expect(f.member(), "DELETE", group + "/membership", "", NO_CONTENT.value());
        // The departed member and the deleted game no longer count; history of the member stays.
        assertThat(summaries(f.owner()).get(f.groupId())).containsExactly(3L, 2L);

        UUID other = id(expect(f.outsider(), "POST", "/api/groups", "{\"name\":\"Other\"}", CREATED.value()));
        String code = groupService.createInvitation(f.owner().id(), f.groupId()).code();
        JsonNode joined = expect(f.outsider(), "POST", "/api/groups/join",
                json.writeValueAsString(Map.of("code", code)), OK.value());
        // The join response already includes the joining member.
        assertThat(joined.get("memberCount").asLong()).isEqualTo(4);
        assertThat(joined.get("gameCount").asLong()).isEqualTo(2);

        // Counts stay per group when the actor belongs to several groups.
        assertThat(summaries(f.outsider())).containsExactlyInAnyOrderEntriesOf(Map.of(
                f.groupId(), List.of(4L, 2L),
                other, List.of(1L, 0L)));
        assertThat(summaries(f.member())).doesNotContainKey(f.groupId());
    }

    private Map<UUID, List<Long>> summaries(Actor actor) throws Exception {
        JsonNode list = expect(actor, "GET", "/api/groups", "", OK.value());
        LinkedHashMap<UUID, List<Long>> counts = new LinkedHashMap<>();
        for (JsonNode summary : list) {
            counts.put(id(summary), List.of(summary.get("memberCount").asLong(), summary.get("gameCount").asLong()));
        }
        return counts;
    }
}
