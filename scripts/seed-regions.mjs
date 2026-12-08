#!/usr/bin/env node
/**
 * 지역(시) 시드를 넣고, 지역이 비어 있는 장소의 regionId를 미리 채운다. `prisma/seed/regions.json` 기준.
 *
 *   node scripts/seed-regions.mjs            # DRY RUN (무엇이 바뀌는지 출력하고 되돌림)
 *   node scripts/seed-regions.mjs --commit   # 실제로 쓴다
 *
 * - 지역은 name 기준 upsert라 여러 번 돌려도 결과가 같다. 지우지 않는다.
 * - 이미 regionId가 있는 장소는 건드리지 않는다.
 * - 자동 채움: 좌표가 bbox 안 **그리고** 주소가 addressPrefixes로 시작할 때만.
 *   둘 중 하나만 맞으면 "사람 확인" 목록으로 출력만 한다(주소 표기가 제각각이다 — 설계서 §4-4).
 * - 마이그레이션 `20261208010000_region`이 적용된 DB에서만 동작한다.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SEED_PATH = path.resolve("prisma/seed/regions.json");

function readDatabaseUrl() {
  const lines = fs.readFileSync(path.resolve(".env.local"), "utf8").split(/\r?\n/);
  for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
    const line = lines.find((l) => l.startsWith(`${key}=`));
    if (line) return line.slice(key.length + 1).replace(/^["']|["']$/g, "").trim();
  }
  throw new Error(".env.local에서 DATABASE_URL을 찾지 못했습니다.");
}

function validate(item, index) {
  const where = `#${index} (${item?.name ?? "?"})`;
  if (typeof item?.name !== "string" || item.name.trim() === "") return `${where}: name이 비었습니다`;
  if (!Array.isArray(item.addressPrefixes) || item.addressPrefixes.length === 0) return `${where}: addressPrefixes가 비었습니다`;
  const b = item.bbox;
  const ok = b && [b.minLat, b.maxLat, b.minLng, b.maxLng].every((v) => typeof v === "number") && b.minLat < b.maxLat && b.minLng < b.maxLng;
  if (!ok) return `${where}: bbox가 올바르지 않습니다`;
  return null;
}

const inBox = (b, lat, lng) => lat != null && lng != null && lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng;
const hasPrefix = (prefixes, address) => prefixes.some((p) => address.trim().startsWith(p));

async function main() {
  const commit = process.argv.includes("--commit");
  const { regions } = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
  const errors = regions.map(validate).filter(Boolean);
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }

  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: readDatabaseUrl() });
  await client.connect();
  try {
    await client.query("BEGIN");
    const regionIds = new Map();
    for (const r of regions) {
      const { rows } = await client.query(
        `INSERT INTO "Region" (id, name, "nameEn") VALUES ($1, $2, $3)
         ON CONFLICT (name) DO UPDATE SET "nameEn" = EXCLUDED."nameEn"
         RETURNING id`,
        [crypto.randomUUID(), r.name, r.nameEn ?? null],
      );
      regionIds.set(r.name, rows[0].id);
    }

    const { rows: places } = await client.query(
      `SELECT id, "nameKr", address, visibility::text AS visibility,
              ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
         FROM "Place" WHERE "regionId" IS NULL ORDER BY visibility, "nameKr"
          FOR UPDATE`,
      // 읽은 주소·좌표로 지역을 정한다 — 끝날 때까지 행을 잠가, 그 사이 편집이 주소를 바꾼 뒤
      // 옛 값으로 지역이 들어가지 않게 한다. 동시 편집은 이 트랜잭션이 끝난 뒤 자기 값으로 쓴다.
    );

    const auto = [];
    const review = [];
    for (const p of places) {
      const lat = p.lat == null ? null : Number(p.lat);
      const lng = p.lng == null ? null : Number(p.lng);
      for (const r of regions) {
        const box = inBox(r.bbox, lat, lng);
        const prefix = hasPrefix(r.addressPrefixes, p.address);
        if (box && prefix) auto.push({ ...p, region: r.name });
        else if (box || prefix) review.push({ ...p, region: r.name, reason: box ? "좌표만 맞음" : "주소만 맞음" });
      }
    }

    for (const p of auto) {
      await client.query(`UPDATE "Place" SET "regionId" = $1 WHERE id = $2 AND "regionId" IS NULL`, [regionIds.get(p.region), p.id]);
    }

    console.log(`지역 ${regions.length}건 upsert`);
    console.log(`\n[자동 채움 ${auto.length}건]`);
    for (const p of auto) console.log(`  ${p.visibility}\t${p.region}\t${p.nameKr}\t${p.address}`);
    console.log(`\n[사람 확인 ${review.length}건 — 채우지 않음]`);
    for (const p of review) console.log(`  ${p.visibility}\t${p.region}?\t${p.reason}\t${p.nameKr}\t${p.address}`);
    const untouched = places.length - auto.length - review.length;
    console.log(`\n[어느 지역에도 해당 없음 ${untouched}건 — 지역 비워 둠]`);

    await client.query(commit ? "COMMIT" : "ROLLBACK");
    if (!commit) console.log("\nDRY RUN이라 되돌렸습니다. 실제로 쓰려면 --commit 을 붙이세요.");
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
