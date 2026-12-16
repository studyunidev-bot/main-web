import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import pg from "pg";

// These fixtures already have published versions in the dev snapshot. Only the
// disposable copy should expose them for checkout and part-availability tests.
const local = parse(readFileSync(".env.local"));
const e2e = parse(readFileSync(".env.e2e.local"));
const target = new URL(e2e.DATABASE_URL);
const database = target.pathname.slice(1);
if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(target.hostname) ||
    !/^webb_e2e_[a-z0-9_]+$/.test(database) || database !== e2e.WEBB_E2E_DATABASE_NAME ||
    local.DATABASE_URL !== e2e.DATABASE_URL || (process.env.DATABASE_URL && process.env.DATABASE_URL !== e2e.DATABASE_URL)) {
  throw new Error("Run this only in a local UAT copy with matching .env.local and .env.e2e.local");
}
const db = new pg.Client({ connectionString: target.href });
await db.connect();
try {
  await db.query("BEGIN");
  const { rows } = await db.query(`
    SELECT b."examSetId", o.id AS "offerId", o."productId"
    FROM webb_offer_sets b JOIN webb_offers o ON o.id = b."offerId"
    JOIN webb_exam_versions v ON v.id = b."examVersionId" AND v."examSetId" = b."examSetId"
    WHERE (b."examSetId", o.code) IN (
      ('tgat-b', 'offer-tgat-b-full'),
      ('d741da58-d349-415f-a623-8a1f4cf3fd60', 'package-3685191e-3e20-49ef-8971-ee99463ac1a2')
    ) AND b."versionBindingStatus" = 'KNOWN' AND v.status = 'PUBLISHED'
  `);
  if (rows.length !== 2) throw new Error("UAT snapshot needs the published TGAT B and single-part TGAT fixtures");
  await db.query('UPDATE webb_exam_sets SET "isActive" = true WHERE id = ANY($1)', [rows.map((r) => r.examSetId)]);
  await db.query("UPDATE webb_offers SET status = 'ACTIVE' WHERE id = ANY($1)", [rows.map((r) => r.offerId)]);
  await db.query('UPDATE webb_products SET "isOnSale" = true WHERE id = ANY($1)', [rows.map((r) => r.productId)]);
  await db.query("COMMIT");
  console.log(`Prepared two published sale fixtures in ${database}`);
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}
