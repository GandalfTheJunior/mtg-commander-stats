package io.github.gandalfthejunior.mtgcommanderstats.deck.application;

import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.ArtworkFraming;
import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.InvalidCommanderException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Split flat framing fields from a slot before its existing strict selection parser runs. */
public record ArtworkFramingInput(JsonNode selection, ArtworkFraming framing) {
    public static ArtworkFramingInput from(JsonNode value) {
        if (!(value instanceof ObjectNode object)) {
            throw new InvalidCommanderException();
        }
        if (!object.has("artworkPositionX") && !object.has("artworkPositionY") && !object.has("artworkZoom")) {
            return new ArtworkFramingInput(value, null);
        }
        ObjectNode selection = object.deepCopy();
        return new ArtworkFramingInput(selection, new ArtworkFraming(
                number(selection.remove("artworkPositionX")),
                number(selection.remove("artworkPositionY")),
                number(selection.remove("artworkZoom"))));
    }

    private static double number(JsonNode node) {
        if (node == null || !node.isNumber()) {
            throw new InvalidCommanderException();
        }
        return node.doubleValue();
    }
}
