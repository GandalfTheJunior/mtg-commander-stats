package io.github.gandalfthejunior.mtgcommanderstats.game.persistence;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGame;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGameState;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RunningGameRepository extends JpaRepository<RunningGame, UUID> {
    Optional<RunningGame> findByIdAndGroupId(UUID id, UUID groupId);

    Optional<RunningGame> findByGroupIdAndStarterIdAndStartKey(UUID groupId, UUID starterId, UUID startKey);

    @EntityGraph(attributePaths = "seats")
    List<RunningGame> findAllByGroupIdAndStateInOrderByStartedAtAscIdAsc(UUID groupId, Collection<RunningGameState> states);
}
