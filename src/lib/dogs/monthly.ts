/**
 * "이번 달 {이름}" 계산 (설계서 반려견-성장-기록 §9-3). DB·화면과 무관한 순수 함수다.
 *
 * 날짜는 모두 `YYYY-MM-DD`(한국 날짜), 달은 `YYYY-MM`이다. 같은 형식이라 문자열 비교로 순서를 정한다.
 * 도장은 저장하지 않고 매번 기록에서 계산한다 — 기록을 지우면 다음 기록이 저절로 첫 방문이 된다.
 */

export type AgeParts = { years: number; months: number } | "underMonth";

export type DogAge =
  | { kind: "age"; parts: AgeParts }
  | { kind: "together"; parts: AgeParts };

/** 도장을 찍는 카테고리. `ETC`는 묶음이 넓어 도장을 주지 않는다(계획 §9-1). */
export const STAMP_CATEGORIES = ["CAFE", "RESTAURANT", "TRAVEL"] as const;
export type StampCategory = (typeof STAMP_CATEGORIES)[number];

export interface MonthlyVisit {
  id: string;
  /** `YYYY-MM-DD` */
  visitedOn: string;
  /** 같은 날 기록이 여럿일 때 먼저 저장한 것을 첫 방문으로 친다. */
  createdAt: Date;
  category: StampCategory | "ETC";
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function splitDate(value: string): [number, number, number] {
  const [y, m, d] = value.split("-").map(Number);
  return [y, m, d];
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * `from`부터 `today`까지 **꽉 찬** 달 수. 1월 31일 → 2월 28일(말일)처럼 그 달에 같은 날이 없으면
 * 말일을 채운 날로 본다. `from`이 미래면 null.
 */
export function ageParts(from: string, today: string): AgeParts | null {
  const [fy, fm, fd] = splitDate(from);
  const [ty, tm, td] = splitDate(today);
  let months = (ty - fy) * 12 + (tm - fm);
  const anniversaryDay = Math.min(fd, daysInMonth(ty, tm));
  if (td < anniversaryDay) months -= 1;
  if (months < 0) return null;
  if (months === 0) return "underMonth";
  return { years: Math.floor(months / 12), months: months % 12 };
}

/** 생일이 있으면 나이, 없고 입양일이 있으면 함께한 기간, 둘 다 없으면 null(줄을 숨긴다). */
export function describeDogAge(
  dog: { birthDate: string | null; adoptedAt: string | null },
  today: string,
): DogAge | null {
  const age = dog.birthDate ? ageParts(dog.birthDate, today) : null;
  if (age) return { kind: "age", parts: age };
  const together = dog.adoptedAt ? ageParts(dog.adoptedAt, today) : null;
  if (together) return { kind: "together", parts: together };
  return null;
}

/** 기록이 있는 가장 이른 달. 기록이 없으면 null. */
export function earliestMonth(visits: readonly MonthlyVisit[]): string | null {
  let earliest: string | null = null;
  for (const visit of visits) {
    const month = visit.visitedOn.slice(0, 7);
    if (earliest === null || month < earliest) earliest = month;
  }
  return earliest;
}

/**
 * `?month=` → 보여 줄 달(E8). 형식이 틀리거나 미래 달이면 이번 달, 첫 기록 달보다 이르면 그 달.
 * 기록이 없으면 이번 달만 있다.
 */
export function parseMonthParam(raw: unknown, today: string, earliest: string | null): string {
  const thisMonth = today.slice(0, 7);
  if (typeof raw !== "string" || !MONTH_PATTERN.test(raw) || raw > thisMonth) return thisMonth;
  if (earliest === null) return thisMonth;
  return raw < earliest ? earliest : raw;
}

/** `YYYY-MM`에서 `delta`달 이동. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const index = y * 12 + (m - 1) + delta;
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
}

function compareVisitOrder(a: MonthlyVisit, b: MonthlyVisit): number {
  if (a.visitedOn !== b.visitedOn) return a.visitedOn < b.visitedOn ? -1 : 1;
  return a.createdAt.getTime() - b.createdAt.getTime();
}

/** 카테고리별 첫 방문. 날짜가 같으면 먼저 저장한 기록. */
export function firstStamps<T extends MonthlyVisit>(
  visits: readonly T[],
): Partial<Record<StampCategory, T>> {
  const firsts: Partial<Record<StampCategory, T>> = {};
  for (const visit of visits) {
    if (visit.category === "ETC") continue;
    const current = firsts[visit.category];
    if (!current || compareVisitOrder(visit, current) < 0) firsts[visit.category] = visit;
  }
  return firsts;
}

export interface MonthView<T> {
  /** 이 달에 생긴 도장. 카테고리 순서(`STAMP_CATEGORIES`)대로. */
  firsts: { category: StampCategory; visit: T }[];
  /** 이 달 기록. 최근 날짜부터. */
  visits: T[];
}

/** 한 반려견의 **전체** 기록 → 한 달 화면. 도장은 전체 기록에서 정해야 하므로 달로 미리 자르지 않는다. */
export function monthView<T extends MonthlyVisit>(visits: readonly T[], month: string): MonthView<T> {
  const stamps = firstStamps(visits);
  const firsts = STAMP_CATEGORIES.flatMap((category) => {
    const visit = stamps[category];
    return visit && visit.visitedOn.startsWith(month) ? [{ category, visit }] : [];
  });
  const inMonth = visits
    .filter((visit) => visit.visitedOn.startsWith(month))
    .sort((a, b) => compareVisitOrder(b, a));
  return { firsts, visits: inMonth };
}
