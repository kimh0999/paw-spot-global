#!/usr/bin/env node
/**
 * 동네 시드를 넣는다. `prisma/seed/neighborhoods.json` → `Neighborhood` 테이블.
 *
 *   node scripts/seed-neighborhoods.mjs            # DRY RUN (검증 + 되돌림)
 *   node scripts/seed-neighborhoods.mjs --commit   # 실제로 쓴다
 *
 * - (sido, sigungu, dong) 기준 upsert라 여러 번 돌려도 결과가 같다.
 * - 지우지 않는다. 파일에서 뺀 동네는 DB에 남는다(사용자가 고른 동네가 사라지지 않게).
 * - 마이그레이션 `20261204000000_neighborhood`가 적용된 DB에서만 동작한다.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SEED_PATH = path.resolve("prisma/seed/neighborhoods.json");

function readDatabaseUrl() {
  const lines = fs.readFileSync(path.resolve(".env.local"), "utf8").split(/\r?\n/);
  for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
    const line = lines.find((l) => l.startsWith(`${key}=`));
    if (line) return line.slice(key.length + 1).replace(/^["']|["']$/g, "").trim();
  }
  throw new Error(".env.local에서 DATABASE_URL을 찾지 못했습니다.");
}

/** 한국 안의 좌표인지까지만 본다. 동 경계 검증은 하지 않는다. */
function validate(item, index) {
  const where = `#${index} (${item?.dong ?? "?"})`;
  for (const key of ["sido", "sigungu", "dong"]) {
    if (typeof item?.[key] !== "string" || item[key].trim() === "") return `${where}: ${key}가 비었습니다`;
  }
  const inKorea =
    typeof item.lat === "number" && typeof item.lng === "number" &&
    item.lat > 33 && item.lat < 39 && item.lng > 124 && item.lng < 132;
  if (!inKorea) return `${where}: lat/lng가 한국 범위의 숫자가 아닙니다`;
  return null;
}

async function main() {
  const commit = process.argv.includes("--commit");
  const { neighborhoods } = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
  const errors = neighborhoods.map(validate).filter(Boolean);
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  if (neighborhoods.length === 0) {
    console.log("넣을 동네가 없습니다. prisma/seed/neighborhoods.json을 채워 주세요.");
    return;
  }

  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: readDatabaseUrl() });
  await client.connect();
  try {
    await client.query("BEGIN");
    for (const n of neighborhoods) {
      await client.query(
        `INSERT INTO "Neighborhood" (id, sido, sigungu, dong, "nameEn", center)
         VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography)
         ON CONFLICT (sido, sigungu, dong)
         DO UPDATE SET "nameEn" = EXCLUDED."nameEn", center = EXCLUDED.center`,
        [crypto.randomUUID(), n.sido, n.sigungu, n.dong, n.nameEn ?? null, n.lng, n.lat],
      );
    }
    const { rows } = await client.query(`SELECT count(*)::int AS count FROM "Neighborhood"`);
    console.log(`동네 ${neighborhoods.length}건 처리, 테이블 전체 ${rows[0].count}건`);
    await client.query(commit ? "COMMIT" : "ROLLBACK");
    if (!commit) console.log("DRY RUN이라 되돌렸습니다. 실제로 넣으려면 --commit 을 붙이세요.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
