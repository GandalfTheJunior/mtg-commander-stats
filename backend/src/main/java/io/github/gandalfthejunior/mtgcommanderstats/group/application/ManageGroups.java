package io.github.gandalfthejunior.mtgcommanderstats.group.application;

import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import io.github.gandalfthejunior.mtgcommanderstats.displaytext.DisplayText;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.GameParticipations;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.GroupGameCounts;
import io.github.gandalfthejunior.mtgcommanderstats.group.domain.GroupMembership;
import io.github.gandalfthejunior.mtgcommanderstats.group.domain.GroupRole;
import io.github.gandalfthejunior.mtgcommanderstats.group.domain.OwnershipTransfer.State;
import io.github.gandalfthejunior.mtgcommanderstats.group.domain.PlayGroup;
import io.github.gandalfthejunior.mtgcommanderstats.group.domain.PlaygroupName;
import io.github.gandalfthejunior.mtgcommanderstats.group.persistence.GroupMembershipRepository;
import io.github.gandalfthejunior.mtgcommanderstats.group.persistence.GroupMembershipRepository.GroupCount;
import io.github.gandalfthejunior.mtgcommanderstats.group.persistence.InvitationRepository;
import io.github.gandalfthejunior.mtgcommanderstats.group.persistence.OwnershipTransferRepository;
import io.github.gandalfthejunior.mtgcommanderstats.group.persistence.PlayGroupRepository;
import io.github.gandalfthejunior.mtgcommanderstats.user.application.UserDirectory;
import io.github.gandalfthejunior.mtgcommanderstats.user.application.UserDirectory.PublicUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ManageGroups {
    private static final Pattern JOIN_CODE = Pattern.compile("[A-Za-z0-9_-]{22}");

    private final PlayGroupRepository groups;
    private final GroupMembershipRepository memberships;
    private final UserDirectory users;
    private final JoinCodeGenerator codes;
    private final GroupCreationTransaction creation;
    private final InvitationRepository invitations;
    private final OwnershipTransferRepository transfers;
    private final GroupGameCounts gameCounts;
    private final GameParticipations participations;

    public ManageGroups(PlayGroupRepository groups, GroupMembershipRepository memberships, UserDirectory users,
            JoinCodeGenerator codes, GroupCreationTransaction creation,
            InvitationRepository invitations, OwnershipTransferRepository transfers, GroupGameCounts gameCounts,
            GameParticipations participations) {
        this.groups = groups;
        this.memberships = memberships;
        this.users = users;
        this.codes = codes;
        this.creation = creation;
        this.invitations = invitations;
        this.transfers = transfers;
        this.gameCounts = gameCounts;
        this.participations = participations;
    }

    public GroupSummary create(UUID actorId, String name) {
        String canonicalName = new PlaygroupName(name).value();
        PlayGroup group = creation.create(actorId, canonicalName);
        // A new group has exactly its owner and no games yet.
        return new GroupSummary(group.getId(), group.getName(), GroupRole.OWNER, 1, 0);
    }

    @Transactional(readOnly = true)
    public List<GroupSummary> list(UUID actorId) {
        List<GroupMembership> activeMemberships = memberships.findAllByUserIdAndActiveTrue(actorId);
        Map<UUID, PlayGroup> joinedGroups = groups.findAllById(activeMemberships.stream()
                        .map(GroupMembership::getGroupId).toList()).stream()
                .collect(Collectors.toMap(PlayGroup::getId, group -> group));
        Counts counts = counts(joinedGroups.keySet());
        return activeMemberships.stream()
                .map(membership -> summary(joinedGroups.get(membership.getGroupId()), membership, counts))
                .sorted(Comparator.comparing(GroupSummary::name).thenComparing(GroupSummary::id))
                .toList();
    }

    @Transactional(readOnly = true)
    public GroupDetails details(UUID actorId, UUID groupId) {
        PlayGroup group = groups.findById(groupId).orElseThrow(GroupNotFoundException::new);
        GroupMembership actor = activeMembership(groupId, actorId);
        List<GroupMembership> activeMembers = memberships.findAllByGroupIdAndActiveTrue(groupId);
        Map<UUID, PublicUser> publicUsers = users.findAll(activeMembers.stream()
                .map(GroupMembership::getUserId).toList());
        List<MemberSummary> memberSummaries = activeMembers.stream()
                .map(membership -> memberSummary(membership, publicUsers))
                .sorted(Comparator.comparing(MemberSummary::role)
                        .thenComparing(MemberSummary::username)
                        .thenComparing(MemberSummary::userId))
                .toList();
        return new GroupDetails(group.getId(), group.getName(), actor.getRole(), memberSummaries);
    }

    @Transactional
    public GroupSummary join(UUID actorId, String suppliedCode) {
        String hash = InvitationToken.hash(validJoinCode(suppliedCode));
        UUID groupId = invitations.groupId(hash).orElseThrow(InvalidJoinCodeException::new);
        PlayGroup group = groups.findByIdForUpdate(groupId).orElseThrow(InvalidJoinCodeException::new);
        // All membership operations lock the group first; invitation state is checked after that lock.
        if (!invitations.available(hash)) {
            throw new InvalidJoinCodeException();
        }
        GroupMembership membership = memberships.findByGroupIdAndUserId(groupId, actorId).orElse(null);
        if (membership != null && membership.isActive()) {
            throw new AlreadyGroupMemberException();
        }
        if (membership == null) {
            membership = memberships.save(GroupMembership.member(groupId, actorId));
        } else {
            membership.reactivateAsMember();
        }
        memberships.flush();
        // Use wall-clock database time after lock waits and membership writes, not transaction start time.
        if (!invitations.consume(hash, actorId)) {
            throw new InvalidJoinCodeException();
        }
        return summary(group, membership, counts(List.of(groupId)));
    }

    @Transactional
    public Invitation createInvitation(UUID actorId, UUID groupId) {
        groups.findByIdForUpdate(groupId).orElseThrow(GroupNotFoundException::new);
        activeMembership(groupId, actorId);
        for (int attempt = 0; attempt < 5; attempt++) {
            String code = codes.generate();
            Optional<Instant> expiresAt = invitations.create(InvitationToken.hash(code), groupId, actorId);
            if (expiresAt.isPresent()) {
                return new Invitation(code, expiresAt.get());
            }
        }
        throw new IllegalStateException("Could not generate a unique invitation.");
    }

    @Transactional(readOnly = true)
    public InvitationPreview preview(String code) {
        return new InvitationPreview(invitations.preview(InvitationToken.hash(validJoinCode(code)))
                .orElseThrow(InvalidJoinCodeException::new));
    }

    public record Invitation(String code, Instant expiresAt) {
    }

    public record InvitationPreview(String groupName) {
    }

    @Transactional
    public void leave(UUID actorId, UUID groupId) {
        groups.findByIdForUpdate(groupId).orElseThrow(GroupNotFoundException::new);
        activeMembership(groupId, actorId).leave();
        participations.cancelRunningGamesOf(groupId, actorId);
        cancelPendingTransferTo(groupId, actorId);
    }

    @Transactional
    public MemberSummary changeRole(UUID actorId, UUID groupId, UUID userId, GroupRole role) {
        groups.findByIdForUpdate(groupId).orElseThrow(GroupNotFoundException::new);
        requireOwner(groupId, actorId);
        if (role != GroupRole.ADMIN && role != GroupRole.MEMBER) {
            throw new IllegalArgumentException("Only ADMIN and MEMBER roles may be requested.");
        }
        GroupMembership target = activeTarget(groupId, userId);
        // Quick profiles never hold elevated roles (#223).
        if (target.getRole() == GroupRole.OWNER || isQuickProfile(userId)) {
            throw new GroupAccessDeniedException();
        }
        GroupRole previous = target.getRole();
        target.changeRole(role);
        if (previous == GroupRole.ADMIN && role == GroupRole.MEMBER) {
            cancelPendingTransferTo(groupId, userId);
        }
        return memberSummary(target, users.findAll(List.of(userId)));
    }

    @Transactional
    public void removeMember(UUID actorId, UUID groupId, UUID userId) {
        groups.findByIdForUpdate(groupId).orElseThrow(GroupNotFoundException::new);
        GroupRole role = activeMembership(groupId, actorId).getRole();
        if (role != GroupRole.OWNER && role != GroupRole.ADMIN) {
            throw new GroupAccessDeniedException();
        }
        GroupMembership target = activeTarget(groupId, userId);
        // Quick profiles are deleted through their own endpoint instead of being removed.
        if (target.getRole() != GroupRole.MEMBER || isQuickProfile(userId)) {
            throw new GroupAccessDeniedException();
        }
        target.leave();
        participations.cancelRunningGamesOf(groupId, userId);
        cancelPendingTransferTo(groupId, userId);
    }

    /**
     * A target that loses active ADMIN eligibility permanently invalidates its pending ownership offer (#294).
     * Callers hold the group row lock, which serializes this with acceptance, decline and withdrawal.
     */
    private void cancelPendingTransferTo(UUID groupId, UUID userId) {
        transfers.findByGroupIdAndState(groupId, State.PENDING)
                .filter(transfer -> transfer.getTargetId().equals(userId))
                .ifPresent(transfer -> transfer.resolve(State.CANCELLED));
    }

    private boolean isQuickProfile(UUID userId) {
        return users.findAll(List.of(userId)).values().stream().anyMatch(PublicUser::quickProfile);
    }

    private GroupMembership activeTarget(UUID groupId, UUID userId) {
        return memberships.findByGroupIdAndUserId(groupId, userId)
                .filter(GroupMembership::isActive)
                .orElseThrow(GroupMemberNotFoundException::new);
    }

    private GroupMembership activeMembership(UUID groupId, UUID userId) {
        return memberships.findByGroupIdAndUserId(groupId, userId)
                .filter(GroupMembership::isActive)
                .orElseThrow(GroupAccessDeniedException::new);
    }

    private void requireOwner(UUID groupId, UUID actorId) {
        if (activeMembership(groupId, actorId).getRole() != GroupRole.OWNER) {
            throw new GroupAccessDeniedException();
        }
    }

    private String validJoinCode(String suppliedCode) {
        try {
            String code = new DisplayText(suppliedCode).value();
            if (!JOIN_CODE.matcher(code).matches()) {
                throw new InvalidJoinCodeException();
            }
            return code;
        } catch (RuntimeException exception) {
            if (exception instanceof InvalidJoinCodeException) {
                throw exception;
            }
            throw new InvalidJoinCodeException();
        }
    }

    /** Two grouped reads for all requested groups, independent of how many groups there are. */
    private Counts counts(Collection<UUID> groupIds) {
        if (groupIds.isEmpty()) {
            return new Counts(Map.of(), Map.of());
        }
        Map<UUID, Long> members = memberships.countActiveByGroupIds(groupIds).stream()
                .collect(Collectors.toMap(GroupCount::getGroupId, GroupCount::getTotal));
        return new Counts(members, gameCounts.countByGroup(groupIds));
    }

    private GroupSummary summary(PlayGroup group, GroupMembership membership, Counts counts) {
        return new GroupSummary(group.getId(), group.getName(), membership.getRole(),
                counts.members().getOrDefault(group.getId(), 0L), counts.games().getOrDefault(group.getId(), 0L));
    }

    private record Counts(Map<UUID, Long> members, Map<UUID, Long> games) {
    }

    private MemberSummary memberSummary(GroupMembership membership, Map<UUID, PublicUser> publicUsers) {
        PublicUser user = publicUsers.get(membership.getUserId());
        return new MemberSummary(user.id(), user.username(), membership.getRole(), user.quickProfile());
    }

    /** {@code memberCount} counts active memberships including quick profiles; {@code gameCount} persisted games. */
    public record GroupSummary(UUID id, String name, GroupRole role, long memberCount, long gameCount) {
    }

    public record GroupDetails(UUID id, String name, GroupRole role, List<MemberSummary> members) {
    }

    public record MemberSummary(UUID userId, String username, GroupRole role, boolean quickProfile) {
    }
}
