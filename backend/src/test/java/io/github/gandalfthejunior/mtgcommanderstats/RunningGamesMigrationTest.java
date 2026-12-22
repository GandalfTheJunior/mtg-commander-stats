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
class RunningGamesMigrationTest {
    @Autowired
    private DataSource dataSource;

    @Test
    void existingGamesStayUnchangedWithAnUnknownDuration() {
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        String schema = "running_games_upgrade";
        try {
            Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema).target("28").load().migrate();
            UUID group = UUID.randomUUID();
            UUID game = UUID.randomUUID();
            List<UUID> players = List.of(UUID.randomUUID(), UUID.randomUUID());
            // Trigger functions resolve unqualified tables through the search path of the connection.
            TransactionTemplate upgraded = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
            upgraded.executeWithoutResult(status -> {
                jdbc.execute("SET LOCAL search_path TO running_games_upgrade");
                for (int i = 0; i < 2; i++) {
                    jdbc.update("INSERT INTO users (id, username, encoded_password, email) VALUES (?, ?, 'hash', ?)",
                            players.get(i), "Player" + i, players.get(i) + "@example.com");
                    jdbc.update("INSERT INTO decks (id, owner_id, name, color_identity, ever_used) VALUES (?, ?, 'Deck', 'G', true)",
                            players.get(i), players.get(i));
                    jdbc.update("""
                            INSERT INTO deck_commanders
                            (deck_id, position, oracle_id, name, base_color_identity, requires_chosen_color, can_be_sole_commander, scryfall_card_id)
                            VALUES (?, 1, ?, 'Commander', 'G', false, true, ?)
                            """, players.get(i), UUID.randomUUID(), UUID.randomUUID());
                }
                jdbc.update("INSERT INTO play_groups (id, name, owner_id) VALUES (?, 'Pod', ?)", group, players.getFirst());
                jdbc.update("INSERT INTO group_memberships (id, group_id, user_id, role, active) VALUES (?, ?, ?, 'OWNER', true)",
                        UUID.randomUUID(), group, players.getFirst());
                jdbc.update("INSERT INTO games (id, group_id, creator_id, recorded_at, played_on, result, alternate_win_con)"
                        + " VALUES (?, ?, ?, now(), DATE '2026-10-31', 'WIN', false)", game, group, players.getFirst());
                for (int i = 0; i < 2; i++) {
                    jdbc.update("INSERT INTO game_participants (game_id, user_id, deck_id, start_position, placement) VALUES (?, ?, ?, ?, ?)",
                            game, players.get(i), players.get(i), i + 1, i + 1);
                }
            });
            String columns = "SELECT g.id, g.recorded_at, g.played_on, g.result, p.user_id, p.deck_id, p.placement"
                    + " FROM running_games_upgrade.games g JOIN running_games_upgrade.game_participants p ON p.game_id = g.id ORDER BY 7";
            Object before = jdbc.queryForList(columns);

            Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema).target("29").load().migrate();
            assertThat(jdbc.queryForList(columns)).isEqualTo(before);
            assertThat(jdbc.queryForMap("SELECT duration_millis FROM running_games_upgrade.games")).containsEntry("duration_millis", null);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM running_games_upgrade.running_games", Long.class)).isZero();
            for (String invalid : List.of("-1", "43200001")) {
                assertThatThrownBy(() -> upgraded.executeWithoutResult(status -> {
                    jdbc.execute("SET LOCAL search_path TO running_games_upgrade");
                    jdbc.update("UPDATE games SET duration_millis = " + invalid);
                })).isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("duration_millis");
            }
        } finally {
            jdbc.execute("DROP SCHEMA IF EXISTS running_games_upgrade CASCADE");
        }
    }
}
