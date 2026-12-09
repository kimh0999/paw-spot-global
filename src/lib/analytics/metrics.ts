import { prisma } from "@/lib/db/prisma";
import { RETENTION_DAYS } from "@/lib/analytics/events";

const DAY_MS = 24 * 60 * 60 * 1000;
/** 서울은 일광 절약 시간이 없어 늘 UTC+9다. */
const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;
export const METRICS_WINDOW_DAYS = 7;
const TOP_LIMIT = 10;

export interface MetricsTotals {
  visitors: number;
  returning: number;
  placeViews: number;
  /** 반려견 맞춤 안내 상세 열람(계획 §8 "주 30회 이상"). */
  guideViews: number;
  directions: number;
  favorites: number;
  visits: number;
  reviews: number;
}

export interface MetricsSummary {
  current: MetricsTotals;
  /** 바로 앞 7일의 같은 숫자. 재방문은 비교하지 않는다(0으로 둔다). */
  previous: MetricsTotals;
  /** 기간의 날짜(서울) 7개 전부. 기록이 없는 날은 0. */
  daily: { day: string; visitors: number }[];
  topViewed: { placeId: string; count: number }[];
  topDirections: { placeId: string; count: number }[];
  topGuides: { guideId: string; count: number }[];
  zeroResultSearches: { q: string; count: number }[];
}

type CountRow = Record<keyof Omit<MetricsTotals, "returning">, bigint>;

async function totalsBetween(from: Date, to: Date): Promise<Omit<MetricsTotals, "returning">> {
  const [row] = await prisma.$queryRaw<CountRow[]>`
    SELECT
      COUNT(DISTINCT "anonId") AS "visitors",
      COUNT(*) FILTER (WHERE "name" = 'page_view' AND "placeId" IS NOT NULL) AS "placeViews",
      COUNT(*) FILTER (WHERE "name" = 'page_view' AND "path" = '/guides/:id') AS "guideViews",
      COUNT(*) FILTER (WHERE "name" = 'directions_click') AS "directions",
      COUNT(*) FILTER (WHERE "name" = 'favorite_add') AS "favorites",
      COUNT(*) FILTER (WHERE "name" = 'visit_save') AS "visits",
      COUNT(*) FILTER (WHERE "name" = 'review_save') AS "reviews"
    FROM "AnalyticsEvent"
    WHERE "createdAt" >= ${from} AND "createdAt" < ${to}`;
  return {
    visitors: Number(row?.visitors ?? 0),
    placeViews: Number(row?.placeViews ?? 0),
    guideViews: Number(row?.guideViews ?? 0),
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

/** 많이 본 안내. id는 열람 때 `props.guideId`에 담긴다(`guideIdFromPath`). */
async function topGuides(since: Date) {
  const rows = await prisma.$queryRaw<{ guideId: string; count: bigint }[]>`
    SELECT "props"->>'guideId' AS "guideId", COUNT(*) AS "count"
    FROM "AnalyticsEvent"
    WHERE "name" = 'page_view' AND "path" = '/guides/:id' AND "props"->>'guideId' IS NOT NULL AND "createdAt" >= ${since}
    GROUP BY 1
    ORDER BY "count" DESC, 1
    LIMIT ${TOP_LIMIT}`;
  return rows.map((row) => ({ guideId: row.guideId, count: Number(row.count) }));
}

/** 오늘 포함 최근 7일(서울 날짜)의 시작 시각과 날짜 목록. */
export function metricsWindow(now: Date): { since: Date; days: string[] } {
  const seoulTodayStart = Math.floor((now.getTime() + SEOUL_OFFSET_MS) / DAY_MS) * DAY_MS;
  const firstDay = seoulTodayStart - (METRICS_WINDOW_DAYS - 1) * DAY_MS;
  const days = Array.from({ length: METRICS_WINDOW_DAYS }, (_, index) =>
    new Date(firstDay + index * DAY_MS).toISOString().slice(0, 10),
  );
  return { since: new Date(firstDay - SEOUL_OFFSET_MS), days };
}

/** 보관 기간(400일)이 지난 기록을 지운다. 실패해도 측정 화면은 그대로 보인다. */
async function pruneExpiredEvents(now: Date): Promise<void> {
  try {
    await prisma.analyticsEvent.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - RETENTION_DAYS * DAY_MS) } },
    });
  } catch (caught) {
    console.warn("[analytics] prune failed", caught instanceof Error ? caught.message : caught);
  }
}

/**
 * 관리자 측정 화면의 숫자(측정 기반 계획 §5). 오늘 포함 최근 7일(서울 날짜)과 그 앞 7일.
 * 부를 때 보관 기간이 지난 기록도 지운다 — 따로 예약 작업을 두지 않는다.
 */
export async function getMetricsSummary(now: Date = new Date()): Promise<MetricsSummary> {
  await pruneExpiredEvents(now);

  const { since, days } = metricsWindow(now);
  const previousSince = new Date(since.getTime() - METRICS_WINDOW_DAYS * DAY_MS);

  const [current, previous, returningRows, daily, topViewed, topDirections, guideRows, zeroRows] = await Promise.all([
    totalsBetween(since, new Date(now.getTime() + 1)),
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
    topGuides(since),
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
    daily: days.map((day) => ({
      day,
      visitors: Number(daily.find((row) => row.day === day)?.visitors ?? 0),
    })),
    topViewed,
    topDirections,
    topGuides: guideRows,
    zeroResultSearches: zeroRows.map((row) => ({ q: row.q, count: Number(row.count) })),
  };
}
