package io.github.gandalfthejunior.mtgcommanderstats.deck.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/** A point in the original illustration and a scale relative to the frame's cover size. */
@Embeddable
public record ArtworkFraming(
        @Column(name = "artwork_position_x", nullable = false) double artworkPositionX,
        @Column(name = "artwork_position_y", nullable = false) double artworkPositionY,
        @Column(name = "artwork_zoom", nullable = false) double artworkZoom) {
    public static final ArtworkFraming DEFAULT = new ArtworkFraming(0.5, 0.5, 1);

    public ArtworkFraming {
        if (!(artworkPositionX >= 0 && artworkPositionX <= 1
                && artworkPositionY >= 0 && artworkPositionY <= 1
                && artworkZoom >= 1 && artworkZoom <= 3)) {
            throw new InvalidCommanderException();
        }
    }
}
