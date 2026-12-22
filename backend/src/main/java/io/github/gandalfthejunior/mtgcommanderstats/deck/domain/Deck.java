package io.github.gandalfthejunior.mtgcommanderstats.deck.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import io.github.gandalfthejunior.mtgcommanderstats.deck.persistence.ColorIdentityConverter;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.InvalidCompanionSelectionException;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.Fetch;
import org.hibernate.annotations.FetchMode;

@Entity
@Table(name = "decks")
public class Deck {
    @Id
    private UUID id;

    @Column(name = "owner_id", nullable = false)
    private UUID ownerId;

    @Column(name = "idempotency_key")
    private UUID idempotencyKey;

    @Column(nullable = false, columnDefinition = "text")
    private String name;

    @Column(name = "mana_box_url", columnDefinition = "text")
    private String manaBoxUrl;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "text")
    private DeckFormat format = DeckFormat.COMMANDER;

    @ElementCollection(fetch = FetchType.EAGER)
    @Fetch(FetchMode.SUBSELECT)
    @CollectionTable(name = "deck_commanders", joinColumns = @JoinColumn(name = "deck_id"))
    @OrderBy("position ASC")
    @BatchSize(size = 100)
    private List<DeckCommander> commanders = new ArrayList<>();

    // At most one row, enforced by deck_companions' deck_id primary key.
    @ElementCollection(fetch = FetchType.EAGER)
    @Fetch(FetchMode.SUBSELECT)
    @CollectionTable(name = "deck_companions", joinColumns = @JoinColumn(name = "deck_id"))
    @BatchSize(size = 100)
    private List<DeckCompanion> companions = new ArrayList<>();

    @Convert(converter = ColorIdentityConverter.class)
    @Column(name = "color_identity", nullable = false, columnDefinition = "text")
    private ColorIdentity colorIdentity;

    @Column(name = "ever_used", nullable = false)
    private boolean everUsed;

    @Column(nullable = false)
    private boolean archived;

    protected Deck() {
    }

    public Deck(UUID ownerId, String name, List<DeckCommander> commanders) {
        if (ownerId == null) {
            throw new IllegalArgumentException("Deck owner is required.");
        }
        this.id = UUID.randomUUID();
        this.ownerId = ownerId;
        rename(name);
        replaceCommanders(commanders);
    }

    public void rename(String name) {
        this.name = new DeckName(name).value();
    }

    public void changeManaBoxUrl(String value) {
        manaBoxUrl = value == null ? null : new ManaBoxUrl(value).value();
    }

    public String getManaBoxUrl() {
        return manaBoxUrl;
    }

    public DeckCompanion getCompanion() {
        return companions.isEmpty() ? null : companions.getFirst();
    }

    public void replaceCommanders(List<DeckCommander> replacement) {
        replaceConfiguration(replacement, getCompanion());
    }

    /** Validate the prospective composition together, allowing simultaneous compatible changes. */
    public void replaceConfiguration(List<DeckCommander> replacement, DeckCompanion companion) {
        replaceConfiguration(replacement, companion, format);
    }

    public void requireFormatChangeAllowed(DeckFormat target) {
        if (target == null) {
            throw new InvalidDeckFormatException();
        }
        if (target != format && everUsed) {
            throw new DeckLifecycleConflictException();
        }
    }

    public DeckFormat getFormat() {
        return format;
    }

    public void replaceConfiguration(List<DeckCommander> replacement, DeckCompanion companion, DeckFormat target) {
        replaceConfiguration(replacement, companion, target, Set.of(), false);
    }

    public void replaceConfiguration(List<DeckCommander> replacement, DeckCompanion companion, DeckFormat target,
            Set<Integer> artworkPositions, boolean companionArtworkSupplied) {
        requireFormatChangeAllowed(target);
        if (target == DeckFormat.PAUPER_COMMANDER && companion != null) {
            throw new InvalidDeckFormatException();
        }
        if (replacement == null || replacement.isEmpty() || replacement.size() > 2) {
            throw new InvalidCommanderException();
        }
        for (int i = 0; i < replacement.size(); i++) {
            if (replacement.get(i) == null || replacement.get(i).getPosition() != i + 1
                    || (i == 1 && replacement.get(0).getOracleId().equals(replacement.get(i).getOracleId()))) {
                throw new InvalidCommanderException();
            }
        }
        if (replacement.size() == 1 && !replacement.getFirst().getCanBeSoleCommander()) {
            throw new InvalidCommanderException();
        }
        boolean same = commanders.size() == replacement.size();
        for (int i = 0; same && i < commanders.size(); i++) {
            same = commanders.get(i).sameGameplay(replacement.get(i));
        }
        if (!same && everUsed) {
            throw new DeckLifecycleConflictException();
        }
        for (DeckCommander candidate : replacement) {
            for (DeckCommander saved : commanders) {
                if (saved.getOracleId().equals(candidate.getOracleId()) && !saved.selectionRef().equals(candidate.selectionRef())
                        && !artworkPositions.contains(candidate.getPosition())) {
                    throw new InvalidCommanderException();
                }
                if (saved.getOracleId().equals(candidate.getOracleId())) {
                    candidate.preserveArtwork(saved);
                }
            }
        }
        DeckCompanion savedCompanion = getCompanion();
        boolean sameCompanion = savedCompanion == null ? companion == null
                : companion != null && savedCompanion.getOracleId().equals(companion.getOracleId());
        if (!sameCompanion && everUsed) {
            throw new DeckLifecycleConflictException();
        }
        if (sameCompanion && companion != null) {
            if (!savedCompanion.selectionRef().equals(companion.selectionRef()) && !companionArtworkSupplied) {
                throw new InvalidCompanionSelectionException("Companion printing changes require the Companion artwork endpoint.");
            }
            companion = savedCompanion;
        }
        ColorIdentity prospectiveColors = ColorIdentity.fromSymbols(replacement.stream()
                .flatMap(commander -> commander.effectiveColorIdentity().symbols().stream()).distinct().toList());
        if (companion != null && !prospectiveColors.symbols().containsAll(companion.getBaseColorIdentity().symbols())) {
            throw new InvalidCompanionSelectionException("The saved or selected Companion colors must fit the prospective Commander color identity."
                    + " Choose compatible Commanders/chosen colors or explicitly remove or replace the Companion on an unused deck.");
        }
        if (!sameCompanion) {
            companions.clear();
            if (companion != null) {
                companions.add(companion);
            }
        }
        this.format = target;
        if (same) {
            // An idempotent full update must never revert newer presentation snapshots.
            return;
        }
        this.commanders.clear();
        this.commanders.addAll(replacement);
        this.colorIdentity = prospectiveColors;
    }

    /** Changes exactly when a Commander or its chosen color changes; the order of partners is irrelevant. */
    public String commanderIdentity() {
        return commanders.stream().map(DeckCommander::identity).sorted().collect(Collectors.joining(","));
    }

    public void markUsed() {
        everUsed = true;
    }

    public void archive() {
        archived = true;
    }

    public void requireDeletable() {
        if (everUsed) {
            throw new DeckLifecycleConflictException();
        }
    }

    public boolean isEverUsed() {
        return everUsed;
    }

    public boolean isArchived() {
        return archived;
    }

    public UUID getId() {
        return id;
    }

    public UUID getOwnerId() {
        return ownerId;
    }

    public UUID getIdempotencyKey() {
        return idempotencyKey;
    }

    public void setIdempotencyKey(UUID key) {
        idempotencyKey = key;
    }

    public String getName() {
        return name;
    }

    public List<DeckCommander> getCommanders() {
        return List.copyOf(commanders);
    }

    public ColorIdentity getColorIdentity() {
        return colorIdentity;
    }
}
