ALTER TABLE deck_commanders
    ADD COLUMN artwork_position_x double precision NOT NULL DEFAULT 0.5 CHECK (artwork_position_x BETWEEN 0 AND 1),
    ADD COLUMN artwork_position_y double precision NOT NULL DEFAULT 0.5 CHECK (artwork_position_y BETWEEN 0 AND 1),
    ADD COLUMN artwork_zoom double precision NOT NULL DEFAULT 1 CHECK (artwork_zoom BETWEEN 1 AND 3);

ALTER TABLE deck_companions
    ADD COLUMN artwork_position_x double precision NOT NULL DEFAULT 0.5 CHECK (artwork_position_x BETWEEN 0 AND 1),
    ADD COLUMN artwork_position_y double precision NOT NULL DEFAULT 0.5 CHECK (artwork_position_y BETWEEN 0 AND 1),
    ADD COLUMN artwork_zoom double precision NOT NULL DEFAULT 1 CHECK (artwork_zoom BETWEEN 1 AND 3);
