package io.github.gandalfthejunior.mtgcommanderstats.group.persistence;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import io.github.gandalfthejunior.mtgcommanderstats.group.domain.GroupMembership;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface GroupMembershipRepository extends JpaRepository<GroupMembership, UUID> {
    Optional<GroupMembership> findByGroupIdAndUserId(UUID groupId, UUID userId);

    List<GroupMembership> findAllByUserIdAndActiveTrue(UUID userId);

    List<GroupMembership> findAllByGroupIdAndActiveTrue(UUID groupId);

    /** Active memberships per group, quick profiles included; groups without one are omitted. */
    @Query("""
            SELECT m.groupId AS groupId, COUNT(m) AS total FROM GroupMembership m
            WHERE m.active = true AND m.groupId IN :groupIds GROUP BY m.groupId
            """)
    List<GroupCount> countActiveByGroupIds(Collection<UUID> groupIds);

    interface GroupCount {
        UUID getGroupId();

        long getTotal();
    }
}
