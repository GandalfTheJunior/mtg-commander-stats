-- Existing games were never measured, so their duration stays unknown.
ALTER TABLE games ADD COLUMN duration_millis BIGINT CHECK (duration_millis BETWEEN 0 AND 43200000);

-- A game in progress (#580). It never counts as a game; only finalization writes one.
CREATE TABLE running_games (
    id UUID PRIMARY KEY,
    group_id UUID NOT NULL REFERENCES play_groups(id) ON DELETE CASCADE,
    starter_id UUID NOT NULL REFERENCES users(id),
    start_key UUID NOT NULL,
    result_key UUID,
    version BIGINT NOT NULL CHECK (version > 0),
    state TEXT NOT NULL CHECK (state IN ('RUNNING', 'AWAITING_RESULT', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ended_at TIMESTAMP WITH TIME ZONE,
    -- Calendar day of the start in the starter's time zone, the default for games.played_on.
    started_on DATE NOT NULL,
    -- Deleting the saved game leaves a completed row without a game, never a reopened one.
    game_id UUID UNIQUE REFERENCES games(id) ON DELETE SET NULL,
    CONSTRAINT running_games_start_key_unique UNIQUE (group_id, starter_id, start_key),
    CONSTRAINT running_games_end_valid CHECK (
        (ended_at IS NULL OR ended_at >= started_at)
        AND (state <> 'RUNNING' OR ended_at IS NULL)
        AND (state NOT IN ('AWAITING_RESULT', 'COMPLETED') OR ended_at IS NOT NULL)
    ),
    CONSTRAINT running_games_completion_valid CHECK (
        (state = 'COMPLETED') = (result_key IS NOT NULL) AND (state = 'COMPLETED' OR game_id IS NULL)
    )
);
CREATE INDEX running_games_open_index ON running_games(group_id, started_at)
    WHERE state IN ('RUNNING', 'AWAITING_RESULT');
CREATE TRIGGER running_games_starter_account BEFORE INSERT OR UPDATE ON running_games
    FOR EACH ROW EXECUTE FUNCTION require_account_reference('starter_id');

-- Seats exist only while a game is open. They never block deleting an unused deck.
CREATE TABLE running_game_seats (
    running_game_id UUID NOT NULL REFERENCES running_games(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deck_id UUID,
    start_position INTEGER NOT NULL CHECK (start_position BETWEEN 1 AND 6),
    -- Commander identities and names at the start, to detect a changed or deleted deck.
    commander_identity TEXT NOT NULL,
    commander_names TEXT NOT NULL,
    PRIMARY KEY (running_game_id, user_id),
    UNIQUE (running_game_id, start_position),
    CONSTRAINT running_game_seats_deck_owner_fk FOREIGN KEY (deck_id, user_id) REFERENCES decks(id, owner_id)
        ON DELETE SET NULL (deck_id) DEFERRABLE INITIALLY IMMEDIATE
);
CREATE INDEX running_game_seats_user_index ON running_game_seats(user_id);
CREATE INDEX running_game_seats_deck_index ON running_game_seats(deck_id);
