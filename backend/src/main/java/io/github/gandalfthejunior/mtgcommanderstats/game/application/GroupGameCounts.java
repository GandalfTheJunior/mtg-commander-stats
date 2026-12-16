package io.github.gandalfthejunior.mtgcommanderstats.game.application;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.GameRepository;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.GameRepository.GroupGameCount;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Game-owned count of persisted games per group for group summaries (#537); callers authorize the groups. */
@Service
public class GroupGameCounts {
    private final GameRepository games;

    public GroupGameCounts(GameRepository games) {
        this.games = games;
    }

    /** Groups without games are absent from the result; an empty input reads nothing. */
    @Transactional(readOnly = true)
    public Map<UUID, Long> countByGroup(Collection<UUID> groupIds) {
        if (groupIds.isEmpty()) {
            return Map.of();
        }
        return games.countByGroupIds(groupIds).stream()
                .collect(Collectors.toMap(GroupGameCount::getGroupId, GroupGameCount::getTotal));
    }
}
