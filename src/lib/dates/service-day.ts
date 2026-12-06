/**
 * 서비스 날짜(`YYYY-MM-DD`) 도우미. 방문 날짜·반려견 생일처럼 **시각 없는 날짜**를 다룬다.
 *
 * "오늘"은 **한국 날짜**다. 서비스 지역이 한국이고, 서버(UTC)의 날짜로 판단하면
 * 오전 0~9시에 오늘 날짜가 "미래"로 거절된다.
 */

const SERVICE_TIME_ZONE = "Asia/Seoul";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 한국 기준 오늘(`YYYY-MM-DD`). */
export function todayInServiceZone(now: Date): string {
  // en-CA는 `YYYY-MM-DD` 형식으로 낸다.
  return new Intl.DateTimeFormat("en-CA", { timeZone: SERVICE_TIME_ZONE }).format(now);
}

/** `YYYY-MM-DD` 형식이고 달력에 있는 날짜인가(2월 30일 등은 거짓). */
export function isServiceDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** `@db.Date` 열에 넣을 값. 그날 UTC 0시로 둔다 — 날짜만 저장되므로 시간대가 끼지 않는다. */
export function toDateColumn(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** `@db.Date` 열에서 읽은 값 → `YYYY-MM-DD`. Prisma는 UTC 0시의 Date로 돌려준다. */
export function fromDateColumn(value: Date): string {
  return value.toISOString().slice(0, 10);
}
