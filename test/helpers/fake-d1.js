import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

// A stand-in for Cloudflare D1 (which is SQLite) over node:sqlite, covering
// the parts of its API the worker uses.
export function fakeD1() {
  const sqlite = new DatabaseSync(":memory:");
  // Every migration in order, as `wrangler d1 migrations apply` does.
  const dir = new URL("../../site/migrations/", import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(new URL(file, dir), "utf8"));
  }
  const statement = (sql, args = []) => ({
    bind: (...values) => statement(sql, values),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
  });
  return {
    prepare: (sql) => statement(sql),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const s of statements) out.push(await s.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

