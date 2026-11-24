// A small D1 stand-in on node:sqlite, with the API surface the Worker uses:
// prepare(sql).bind(...).first() / .all() / .run(), and batch(statements) in one transaction.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

class Statement {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...params) {
    return new Statement(this.db, this.sql, params);
  }
  _exec() {
    const stmt = this.db.prepare(this.sql);
    if (/\breturning\b/i.test(this.sql) || /^\s*select/i.test(this.sql)) {
      const results = stmt.all(...this.params);
      return { results, meta: { changes: /^\s*select/i.test(this.sql) ? 0 : results.length } };
    }
    const info = stmt.run(...this.params);
    return { results: [], meta: { changes: Number(info.changes) } };
  }
  async first() {
    return this._exec().results[0] ?? null;
  }
  async all() {
    return this._exec();
  }
  async run() {
    return this._exec();
  }
}

export function createD1(sqlFiles = [], { extraSql = "" } = {}) {
  const db = new DatabaseSync(":memory:");
  for (const file of sqlFiles) db.exec(readFileSync(file, "utf8"));
  if (extraSql) db.exec(extraSql);
  return {
    raw: db,
    prepare(sql) {
      return new Statement(db, sql);
    },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const out = statements.map((s) => s._exec());
        db.exec("COMMIT");
        return out;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
