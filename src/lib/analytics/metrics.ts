import { prisma } from "@/lib/db/prisma";
import { RETENTION_DAYS } from "@/lib/analytics/events";

const DAY_MS = 24 * 60 * 60 * 1000;
export const METRICS_WINDOW_DAYS = 7;
const TOP_LIMIT = 10;

export interface MetricsTotals {
  visitors: number;
  returning: number;
  placeViews: number;
  directions: number;
  favorites: number;
  visits: number;
  reviews: number;
}

export interface MetricsSummary {
  current: MetricsTotals;
  /** 바로 앞 7일의 같은 숫자. 재방문은 비교하지 않는다(0으로 둔다). */
  previous: MetricsTotals;
  daily: { day: string; visitors: number }[];
  topViewed: { placeId: string; count: number }[];
  topDirections: { placeId: string; count: number }[];
  zeroResultSearches: { q: string; count: number }[];
}

type CountRow = Record<keyof Omit<MetricsTotals, "returning">, bigint>;

async function totalsBetween(from: Date, to: Date): Promise<Omit<MetricsTotals, "returning">> {
  const [row] = await prisma.$queryRaw<CountRow[]>`
    SELECT
      COUNT(DISTINCT "anonId") AS "visitors",
      COUNT(*) FILTER (WHERE "name" = 'page_view' AND "placeId" IS NOT NULL) AS "placeViews",
      COUNT(*) FILTER (WHERE "name" = 'directions_click') AS "directions",
      COUNT(*) FILTER (WHERE "name" = 'favorite_add') AS "favorites",
      COUNT(*) FILTER (WHERE "name" = 'visit_save') AS "visits",
      COUNT(*) FILTER (WHERE "name" = 'review_save') AS "reviews"
    FROM "AnalyticsEvent"
    WHERE "createdAt" >= ${from} AND "createdAt" < ${to}`;
  return {
    visitors: Number(row?.visitors ?? 0),
    placeViews: Number(row?.placeViews ?? 0),
    directions: Number(row?.directions ?? 0),
    favorites: Number(row?.favorites ?? 0),
    visits: Number(row?.visits ?? 0),
    reviews: Number(row?.reviews ?? 0),
  };
}

async function topPlaces(name: string, since: Date, placeOnlyViews: boolean) {
  const rows = await prisma.$queryRaw<{ placeId: string; count: bigint }[]>`
    SELECT "placeId", COUNT(*) AS "count"
    FROM "AnalyticsEvent"
    WHERE "name" = ${name} AND "placeId" IS NOT NULL AND "createdAt" >= ${since}
      AND (${placeOnlyViews} = false OR "path" = '/places/:id')
    GROUP BY "placeId"
    ORDER BY "count" DESC, "placeId"
    LIMIT ${TOP_LIMIT}`;
  return rows.map((row) => ({ placeId: row.placeId, count: Number(row.count) }));
}

/**
 * 관리자 측정 화면의 숫자(측정 기반 계획 §5). 최근 7일과 그 앞 7일.
 * 부를 때 보관 기간(400일)이 지난 기록을 먼저 지운다 — 따로 예약 작업을 두지 않는다.
 */
export async function getMetricsSummary(now: Date = new Date()): Promise<MetricsSummary> {
  await prisma.analyticsEvent.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - RETENTION_DAYS * DAY_MS) } },
  });

  const since = new Date(now.getTime() - METRICS_WINDOW_DAYS * DAY_MS);
  const previousSince = new Date(since.getTime() - METRICS_WINDOW_DAYS * DAY_MS);

  const [current, previous, returningRows, daily, topViewed, topDirections, zeroRows] = await Promise.all([
    totalsBetween(since, now),
    totalsBetween(previousSince, since),
    prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(DISTINCT e."anonId") AS "count"
      FROM "AnalyticsEvent" e
      WHERE e."createdAt" >= ${since} AND e."anonId" IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM "AnalyticsEvent" o
          WHERE o."anonId" = e."anonId" AND o."createdAt" < ${since}
        )`,
    prisma.$queryRaw<{ day: string; visitors: bigint }[]>`
      SELECT to_char((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul')::date, 'YYYY-MM-DD') AS "day",
             COUNT(DISTINCT "anonId") AS "visitors"
      FROM "AnalyticsEvent"
      WHERE "createdAt" >= ${since}
      GROUP BY 1
      ORDER BY 1`,
    topPlaces("page_view", since, true),
    topPlaces("directions_click", since, false),
    prisma.$queryRaw<{ q: string; count: bigint }[]>`
      SELECT "props"->>'q' AS "q", COUNT(*) AS "count"
      FROM "AnalyticsEvent"
      WHERE "name" = 'search' AND "createdAt" >= ${since} AND ("props"->>'count')::int = 0
      GROUP BY 1
      ORDER BY "count" DESC, "q"
      LIMIT ${TOP_LIMIT}`,
  ]);

  return {
    current: { ...current, returning: Number(returningRows[0]?.count ?? 0) },
    previous: { ...previous, returning: 0 },
    daily: daily.map((row) => ({ day: row.day, visitors: Number(row.visitors) })),
    topViewed,
    topDirections,
    zeroResultSearches: zeroRows.map((row) => ({ q: row.q, count: Number(row.count) })),
  };
}
