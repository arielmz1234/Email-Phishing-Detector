import pg from "pg";

const COLUMNS = [
  "id", "visitor_id", "checked_at", "sender", "subject", "score", "verdict", "findings", "is_partial",
  "fingerprint", "was_phishing", "is_sender_proven", "bad_sites",
];

// Two servers may start at the same moment, so the lock lets them create the table one at a time.
const CREATE_TABLE = `
  SELECT pg_advisory_xact_lock(1);

  CREATE TABLE IF NOT EXISTS scans (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    visitor_id  uuid        NOT NULL,
    checked_at  timestamptz NOT NULL DEFAULT now(),
    sender      text        NOT NULL,
    subject     text        NOT NULL,
    score       integer     NOT NULL,
    verdict     text        NOT NULL,
    findings    jsonb       NOT NULL,
    is_partial  boolean     NOT NULL,

    -- For judging later emails:
    fingerprint      text    NOT NULL,
    was_phishing     boolean NOT NULL,
    is_sender_proven boolean NOT NULL,
    bad_sites        text[]  NOT NULL
  );

  CREATE INDEX IF NOT EXISTS scans_by_visitor ON scans (visitor_id, checked_at DESC);

  -- ANALYZE reads 300 rows for each point of the statistics target, so 3,000 rows here and not the
  -- default 30,000, which is slow on a small database. The largest target decides, so every column
  -- needs it. The searches always use the index above, so a smaller sample is enough.
  ALTER TABLE scans
    ${COLUMNS.map((name) => `ALTER COLUMN ${name} SET STATISTICS 10`).join(", ")};

  -- VACUUM runs after every 5,000 new rows, and not after the table grew by a fifth. Many short runs
  -- are lighter than a long one.
  ALTER TABLE scans SET (
    autovacuum_vacuum_insert_scale_factor = 0,
    autovacuum_vacuum_insert_threshold = 5000
  );
`;

// The address, user and password come from the standard PGHOST, PGUSER, PGPASSWORD... variables.
export function createHistory(log, settings = {}) {
  const pool = new pg.Pool({
    max: 5, // with 10, the small database saves fewer scans (load-test/RESULTS.md)
    connectionTimeoutMillis: 3000,
    query_timeout: 3000,
    ...settings,
  });

  // An unhandled error of an idle connection would stop the whole server.
  pool.on("error", (error) => log("warn", "database connection lost", { reason: error.message }));

  let tableReady = null;

  async function query(sql, values) {
    // If this fails, forget it, so the next request tries again.
    tableReady ??= pool.query(CREATE_TABLE).catch((error) => {
      tableReady = null;
      throw error;
    });
    await tableReady;
    return pool.query(sql, values);
  }

  return {
    // What do this visitor's other phishing emails have in common with this one?
    async findPast(visitorId, sender, { fingerprint, isSenderProven, sites }) {
      const senders = await query(
        `SELECT count(DISTINCT fingerprint)::int AS emails
         FROM scans
         WHERE visitor_id = $1 AND was_phishing AND fingerprint <> $2
           AND sender = $3 AND sender <> '' AND is_sender_proven = $4`,
        [visitorId, fingerprint, clean(sender), isSenderProven]
      );
      const badSites = await query(
        `SELECT DISTINCT site
         FROM scans, unnest(bad_sites) AS site
         WHERE visitor_id = $1 AND was_phishing AND fingerprint <> $2
           AND site = ANY($3)`,
        [visitorId, fingerprint, sites]
      );
      return {
        emailsFromSender: senders.rows[0].emails,
        badSites: badSites.rows.map((row) => row.site),
      };
    },

    async save(visitorId, { sender, subject, score, verdict, findings, isPartial }, clues) {
      await query(
        `INSERT INTO scans (visitor_id, sender, subject, score, verdict, findings, is_partial,
                            fingerprint, was_phishing, is_sender_proven, bad_sites)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          visitorId, clean(sender), clean(subject), score, verdict, toCleanJson(findings), isPartial,
          clues.fingerprint, clues.wasPhishing, clues.isSenderProven, clues.newBadSites,
        ]
      );
    },

    async list(visitorId) {
      const { rows } = await query(
        `SELECT checked_at AS "checkedAt", sender, subject, score, verdict, findings,
                is_partial AS "isPartial"
         FROM scans WHERE visitor_id = $1
         ORDER BY checked_at DESC LIMIT 20`,
        [visitorId]
      );
      return rows;
    },

    close: () => pool.end(),
  };
}

// PostgreSQL refuses text with a zero character or half an emoji, and an email can contain both.
function clean(text) {
  return text.slice(0, 500).toWellFormed().replaceAll("\0", "");
}

function toCleanJson(findings) {
  return JSON.stringify(findings, (key, value) => (typeof value === "string" ? clean(value) : value));
}
