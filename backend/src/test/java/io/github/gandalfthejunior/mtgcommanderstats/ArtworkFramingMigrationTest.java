package io.github.gandalfthejunior.mtgcommanderstats;

import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;

import io.github.gandalfthejunior.mtgcommanderstats.MtgCommanderStatsApplicationTest.DatabaseConfiguration;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(DatabaseConfiguration.class)
class ArtworkFramingMigrationTest {
    @Autowired
    private DataSource dataSource;

    @Test
    void existingSlotsStartCenteredAndRejectInvalidFraming() {
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        String schema = "framing_upgrade";
        try {
            Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema).target("27").load().migrate();
            UUID owner = UUID.randomUUID();
            UUID deck = UUID.randomUUID();
            // Deferred membership triggers resolve unqualified tables on the seed connection at commit.
            new TransactionTemplate(new DataSourceTransactionManager(dataSource)).executeWithoutResult(status -> {
                jdbc.execute("SET LOCAL search_path TO framing_upgrade");
                jdbc.update("INSERT INTO users (id, username, encoded_password, email) VALUES (?, 'Owner', 'hash', ?)",
                        owner, owner + "@example.com");
                jdbc.update("INSERT INTO decks (id, owner_id, name, color_identity, ever_used, archived) "
                        + "VALUES (?, ?, 'Deck', 'G', true, true)", deck, owner);
                jdbc.update("""
                        INSERT INTO deck_commanders
                        (deck_id, position, oracle_id, name, base_color_identity, requires_chosen_color, can_be_sole_commander, scryfall_card_id)
                        VALUES (?, 1, ?, 'Commander', 'G', false, true, ?)
                        """, deck, UUID.randomUUID(), UUID.randomUUID());
                jdbc.update("""
                        INSERT INTO deck_companions (deck_id, oracle_id, name, base_color_identity, scryfall_card_id)
                        VALUES (?, ?, 'Companion', 'G', ?)
                        """, deck, UUID.randomUUID(), UUID.randomUUID());
            });

            Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema).target("28").load().migrate();
            for (String table : List.of("framing_upgrade.deck_commanders", "framing_upgrade.deck_companions")) {
                assertThat(jdbc.queryForMap("SELECT * FROM " + table + " WHERE deck_id = ?", deck))
                        .containsEntry("artwork_position_x", 0.5).containsEntry("artwork_position_y", 0.5)
                        .containsEntry("artwork_zoom", 1.0);
                for (String invalid : List.of("artwork_position_x = -1", "artwork_position_y = 2", "artwork_zoom = 'NaN'")) {
                    assertThatThrownBy(() -> jdbc.update("UPDATE " + table + " SET " + invalid))
                            .isInstanceOf(DataIntegrityViolationException.class);
                }
            }
        } finally {
            jdbc.execute("DROP SCHEMA IF EXISTS framing_upgrade CASCADE");
        }
    }
}
