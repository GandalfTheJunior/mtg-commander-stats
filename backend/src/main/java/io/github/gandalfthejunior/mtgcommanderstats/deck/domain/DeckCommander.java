package io.github.gandalfthejunior.mtgcommanderstats.deck.domain;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import io.github.gandalfthejunior.mtgcommanderstats.deck.persistence.CardFacesConverter;
import io.github.gandalfthejunior.mtgcommanderstats.deck.persistence.ColorIdentityConverter;
import io.github.gandalfthejunior.mtgcommanderstats.deck.persistence.PairingCapabilitiesConverter;
import io.github.gandalfthejunior.mtgcommanderstats.deck.persistence.RelatedTokensConverter;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.application.ResolvedCommander;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.Artwork;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.CardFace;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.CommanderSelectionRef;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.GameplayCard;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.PairingCapabilities;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.RelatedToken;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Authoritative gameplay identity and a separately stored printing/artwork snapshot. */
@Embeddable
public class DeckCommander {
    @Column(name = "position")
    private int position;

    @Column(name = "oracle_id", nullable = false)
    private UUID oracleId;

    @Column(name = "name", nullable = false, columnDefinition = "text")
    private String name;

    @Column(name = "gameplay_face_index")
    private Integer gameplayFaceIndex;

    @Convert(converter = ColorIdentityConverter.class)
    @Column(name = "base_color_identity", nullable = false, columnDefinition = "text")
    private ColorIdentity baseColorIdentity;

    @Column(name = "requires_chosen_color", nullable = false)
    private boolean requiresChosenColor;

    @Column(name = "can_be_sole_commander", nullable = false)
    private boolean canBeSoleCommander;

    @Convert(converter = PairingCapabilitiesConverter.class)
    @Column(name = "pairing", columnDefinition = "text")
    private PairingCapabilities pairing;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "chosen_color", columnDefinition = "char(1)")
    private String chosenColor;

    @Column(name = "scryfall_card_id", nullable = false)
    private UUID scryfallCardId;

    @Embedded
    private ArtworkFraming framing = ArtworkFraming.DEFAULT;

    @Column(name = "artwork_face_index")
    private Integer artworkFaceIndex;

    @Column(name = "usable_artwork_faces")
    private Integer usableArtworkFaces;

    @Column(name = "art_crop_url", columnDefinition = "text")
    private String artCropUrl;

    @Column(name = "illustration_id", columnDefinition = "text")
    private String illustrationId;

    @Column(name = "artist", columnDefinition = "text")
    private String artist;

    @Column(name = "scryfall_uri", columnDefinition = "text")
    private String scryfallUri;

    @Convert(converter = CardFacesConverter.class)
    @Column(name = "card_faces", columnDefinition = "text")
    private CardFaces cardFaces;

    @Convert(converter = RelatedTokensConverter.class)
    @Column(name = "related_tokens", columnDefinition = "text")
    private RelatedTokens relatedTokens;

    @Column(name = "token_generation")
    private UUID tokenGeneration;

    @Column(name = "token_due_at")
    private Instant tokenDueAt;

    @Column(name = "token_attempts", nullable = false)
    private int tokenAttempts;

    @Column(name = "token_claim")
    private UUID tokenClaim;

    @Column(name = "token_last_failure", columnDefinition = "text")
    private String tokenLastFailure;

    public void replaceRelatedTokens(List<RelatedToken> tokens, Instant notBefore) {
        relatedTokens = tokens == null ? null : new RelatedTokens(tokens);
        tokenGeneration = UUID.randomUUID();
        tokenDueAt = tokens == null ? Instant.now().plusSeconds(60) : null;
        if (tokenDueAt != null && notBefore != null && notBefore.isAfter(tokenDueAt)) {
            Instant latest = Instant.parse("9999-01-01T00:00:00Z");
            tokenDueAt = notBefore.isAfter(latest) ? latest : notBefore;
        }
        tokenAttempts = 0;
        tokenClaim = null;
        tokenLastFailure = tokens == null ? "TOKEN_METADATA_UNAVAILABLE" : null;
    }

    public List<RelatedToken> getRelatedTokens() {
        return relatedTokens == null ? null : relatedTokens.tokens();
    }

    protected DeckCommander() {
    }

    public DeckCommander(int position, ResolvedCommander resolved, String chosenColor) {
        replaceRelatedTokens(resolved.relatedTokens(), resolved.tokenRetryNotBefore());
        GameplayCard gameplay = resolved.gameplay();
        if (position < 1 || position > 2
                || (gameplay.requiresChosenColor() ? chosenColor == null || !List.of("W", "U", "B", "R", "G").contains(chosenColor)
                        : chosenColor != null)) {
            throw new InvalidCommanderException();
        }
        this.pairing = gameplay.pairing();
        this.position = position;
        this.oracleId = UUID.fromString(gameplay.oracleId());
        this.name = gameplay.name();
        this.gameplayFaceIndex = gameplay.gameplayFaceIndex();
        this.baseColorIdentity = ColorIdentity.fromSymbols(gameplay.colorIdentity());
        this.requiresChosenColor = gameplay.requiresChosenColor();
        this.canBeSoleCommander = gameplay.canBeSoleCommander();
        this.chosenColor = chosenColor;
        Artwork art = gameplay.defaultArtwork();
        this.scryfallCardId = resolved.card().scryfallCardId();
        this.cardFaces = new CardFaces(resolved.card().cardFaces());
        this.artworkFaceIndex = art.artworkFaceIndex();
        this.usableArtworkFaces = resolved.usableArtworkFaces() < 0 ? null : resolved.usableArtworkFaces();
        this.artCropUrl = art.artCropUrl();
        this.illustrationId = art.illustrationId();
        this.artist = art.artist();
        this.scryfallUri = art.scryfallUri();
    }

    public ColorIdentity effectiveColorIdentity() {
        List<String> colors = new ArrayList<>(baseColorIdentity.symbols());
        if (chosenColor != null && !colors.contains(chosenColor)) {
            colors.add(chosenColor);
        }
        return ColorIdentity.fromSymbols(colors);
    }

    public boolean sameGameplay(DeckCommander other) {
        return position == other.position && oracleId.equals(other.oracleId)
                && Objects.equals(chosenColor, other.chosenColor)
                && effectiveColorIdentity().canonicalValue().equals(other.effectiveColorIdentity().canonicalValue());
    }

    /** Stable gameplay identity of this slot, without position or presentation. */
    String identity() {
        return chosenColor == null ? oracleId.toString() : oracleId + ":" + chosenColor;
    }

    void preserveArtwork(DeckCommander previous) {
        this.scryfallCardId = previous.scryfallCardId;
        this.gameplayFaceIndex = previous.gameplayFaceIndex;
        this.cardFaces = previous.cardFaces;
        this.relatedTokens = previous.relatedTokens;
        this.tokenGeneration = previous.tokenGeneration;
        this.tokenDueAt = previous.tokenDueAt;
        this.tokenAttempts = previous.tokenAttempts;
        this.tokenClaim = previous.tokenClaim;
        this.tokenLastFailure = previous.tokenLastFailure;
        this.framing = previous.framing;
        this.artworkFaceIndex = previous.artworkFaceIndex;
        this.usableArtworkFaces = previous.usableArtworkFaces;
        this.artCropUrl = previous.artCropUrl;
        this.illustrationId = previous.illustrationId;
        this.artist = previous.artist;
        this.scryfallUri = previous.scryfallUri;
    }

    public ArtworkFraming getFraming() {
        return framing;
    }

    public void applyFraming(ArtworkFraming adjustment) {
        if (adjustment != null) {
            framing = adjustment;
        }
    }

    public void changeArtwork(CommanderSelectionRef reference, Artwork artwork, List<CardFace> cardFaces,
            int usableArtworkFaces) {
        this.cardFaces = new CardFaces(cardFaces);
        if (!scryfallCardId.equals(reference.scryfallCardId()) || !Objects.equals(artworkFaceIndex, artwork.artworkFaceIndex())) {
            framing = ArtworkFraming.DEFAULT;
        }
        this.scryfallCardId = reference.scryfallCardId();
        // This selector is printing-local; remap it to the same immutable Oracle identity.
        this.gameplayFaceIndex = reference.gameplayFaceIndex();
        this.artworkFaceIndex = artwork.artworkFaceIndex();
        this.usableArtworkFaces = usableArtworkFaces;
        this.artCropUrl = artwork.artCropUrl();
        this.illustrationId = artwork.illustrationId();
        this.artist = artwork.artist();
        this.scryfallUri = artwork.scryfallUri();
    }

    public CommanderSelectionRef selectionRef() {
        return new CommanderSelectionRef(scryfallCardId, gameplayFaceIndex);
    }

    public PairingCapabilities getPairing() {
        return pairing == null ? PairingCapabilities.NONE : pairing;
    }

    public int getPosition() {
        return position;
    }

    public UUID getOracleId() {
        return oracleId;
    }

    public String getName() {
        return name;
    }

    public Integer getGameplayFaceIndex() {
        return gameplayFaceIndex;
    }

    public ColorIdentity getBaseColorIdentity() {
        return baseColorIdentity;
    }

    public boolean getRequiresChosenColor() {
        return requiresChosenColor;
    }

    public boolean getCanBeSoleCommander() {
        return canBeSoleCommander;
    }

    public String getChosenColor() {
        return chosenColor;
    }

    public UUID getScryfallCardId() {
        return scryfallCardId;
    }

    public Integer getArtworkFaceIndex() {
        return artworkFaceIndex;
    }

    public Integer getUsableArtworkFaces() {
        return usableArtworkFaces;
    }

    public String getArtCropUrl() {
        return artCropUrl;
    }

    public String getIllustrationId() {
        return illustrationId;
    }

    public String getArtist() {
        return artist;
    }

    public List<CardFace> getCardFaces() {
        return cardFaces == null ? null : cardFaces.faces();
    }

    public String getScryfallUri() {
        return scryfallUri;
    }
}
