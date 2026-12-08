package com.waretwin.plan;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class SchemaFix implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    public SchemaFix(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    @Override
    public void run(ApplicationArguments args) {
        String[] sql = {
            "ALTER TABLE demand_signal MODIFY source_url VARCHAR(800)",
            "ALTER TABLE demand_signal MODIFY reason VARCHAR(2000)",
            "ALTER TABLE demand_signal MODIFY evidence VARCHAR(700)",
            "ALTER TABLE demand_signal MODIFY source VARCHAR(300)",
            "ALTER TABLE demand_signal MODIFY product VARCHAR(200)"
        };
        for (String s : sql) {
            try { jdbc.execute(s); } catch (Exception ignored) {  }
        }
    }
}