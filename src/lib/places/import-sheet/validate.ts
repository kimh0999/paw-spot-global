import type { ImportColumnKey } from "@/lib/places/import-sheet/columns";
import {
  sheetCoordinates,
  sheetRowToPlaceInput,
  type CellProblem,
  type SheetRow,
} from "@/lib/places/import-sheet/parse";
import { placeInputSchema, type PlaceInput } from "@/lib/validation/place";

/** 주소 → 좌표. 미리보기 단계에서만 부른다. */
export type Geocoder = (
  address: string,
) => Promise<
  | { status: "found"; lat: number; lng: number; roadAddress: string | null; candidates: number }
  | { status: "notFound" }
  | { status: "unavailable" }
>;

export interface DuplicatePlace {
  id: string;
  nameKr: string;
}

export type DuplicateFinder = (input: { nameKr: string; lat: number; lng: number }) => Promise<DuplicatePlace[]>;

export interface RegionBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface ImportRegion {
  id: string;
  name: string;
  /** 주소 변환 결과가 이 범위 밖이면 오류다. 범위를 모르면 검사하지 않는다. */
  bounds: RegionBounds | null;
}

export type ImportRowStatus = "ready" | "duplicate" | "error";

/** 미리보기 한 줄. 클라이언트로 그대로 보낸다 — 직렬화되는 값만 담는다. */
export interface ImportRowResult {
  rowNumber: number;
  status: ImportRowStatus;
  cells: SheetRow["cells"];
  /** 등록할 때 다시 쓰는 좌표(시트 또는 주소 변환). */
  location: { lat: number; lng: number } | null;
  /** 주소 변환이 찾은 도로명 주소. 엉뚱한 곳을 찍지 않았는지 사람이 본다. */
  geocodedAddress: string | null;
  /** 주소 변환 후보 수. 2 이상이면 첫 번째를 썼다. */
  geocodeCandidates: number;
  problems: CellProblem[];
  duplicates: DuplicatePlace[];
  /** 같은 시트에서 같은 이름이 먼저 나온 줄 번호. */
  sameAsRow: number | null;
  /** 핵심 조건 3개(실내·크기·이동장) 중 `확인 필요`가 아닌 수. 공개 기준은 2 이상. */
  coreConfirmed: number;
}

/** 스키마 경로 → 시트 칸. 시트에 없는 칸의 오류는 줄 전체 문제(null)로 보인다. */
function columnForPath(path: readonly PropertyKey[]): ImportColumnKey | null {
  const [head, second] = path;
  if (head === "location") return second === "lng" ? "lng" : "lat";
  if (head === "regionId") return "region";
  if (head === "hours") return second === "sat" || second === "sun" ? "hoursWeekend" : "hoursWeekday";
  if (head === "condition") {
    const map: Record<string, ImportColumnKey> = {
      indoor: "indoor",
      maxDogSize: "maxDogSize",
      carrierStrollerPolicy: "carrier",
      leash: "leash",
      muzzle: "muzzle",
      cautions: "cautions",
    };
    return map[String(second)] ?? null;
  }
  if (head === "verification") {
    const map: Record<string, ImportColumnKey> = {
      method: "verificationMethod",
      verifiedAt: "verifiedAt",
      note: "verificationNote",
      sourceUrl: "sourceUrl",
    };
    return map[String(second)] ?? null;
  }
  const direct: readonly ImportColumnKey[] = [
    "nameKr", "nameEn", "category", "address", "phone", "website", "instagram", "hoursNote", "parking",
  ];
  return (direct as readonly PropertyKey[]).includes(head) ? (head as ImportColumnKey) : null;
}

/** 스키마의 사용자 문구 키(폼과 같은 키)는 그대로 쓰고, 나머지는 칸 종류로 나눈다. */
const SCHEMA_MESSAGE_CODES = new Set([
  "invalidPhone",
  "invalidInstagram",
  "futureVerifiedAt",
  "hoursIncompleteDay",
  "invalidHours",
  "regionRequired",
]);

function schemaProblem(issue: { path: readonly PropertyKey[]; message: string; code: string }): CellProblem {
  const column = columnForPath(issue.path);
  if (issue.code === "custom" && SCHEMA_MESSAGE_CODES.has(issue.message)) {
    return { column, code: issue.message };
  }
  if (column === "lat" || column === "lng") return { column, code: "locationMissing" };
  if (column === "website" || column === "sourceUrl") return { column, code: "invalidUrl" };
  if (column === "verifiedAt") return { column, code: "invalidDate" };
  return { column, code: "required" };
}

/** 같은 칸 문제는 하나만 남긴다 — 드롭다운 밖 값이 `필수`로 한 번 더 나오지 않게. */
function dedupeProblems(problems: CellProblem[]): CellProblem[] {
  const seen = new Set<string>();
  return problems.filter((problem) => {
    const key = problem.column ?? `row:${problem.code}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function countCoreConfirmed(input: { condition: { indoor: string; maxDogSize: string; carrierStrollerPolicy: string } }) {
  const { indoor, maxDogSize, carrierStrollerPolicy } = input.condition;
  return [indoor, maxDogSize, carrierStrollerPolicy].filter((value) => value !== "" && value !== "UNKNOWN").length;
}

function withinBounds(point: { lat: number; lng: number }, bounds: RegionBounds): boolean {
  return (
    point.lat >= bounds.minLat && point.lat <= bounds.maxLat && point.lng >= bounds.minLng && point.lng <= bounds.maxLng
  );
}

export type ParsedRow =
  | { ok: true; input: PlaceInput; problems: CellProblem[]; coreConfirmed: number }
  | { ok: false; problems: CellProblem[]; coreConfirmed: number };

/** 좌표가 정해진 줄을 폼과 같은 스키마로 검사한다. 미리보기와 등록이 같이 쓴다. */
export function parseRow(
  row: SheetRow,
  regions: readonly ImportRegion[],
  location: { lat: number; lng: number } | null,
  problems: CellProblem[] = [],
): ParsedRow {
  const regionIdByName = new Map(regions.map((region) => [region.name, region.id]));
  const raw = sheetRowToPlaceInput(row, regionIdByName, location, problems);
  const coreConfirmed = countCoreConfirmed(raw);
  const parsed = placeInputSchema.safeParse(raw);
  if (!parsed.success) {
    const all = [...problems, ...parsed.error.issues.map(schemaProblem)];
    return { ok: false, problems: dedupeProblems(all), coreConfirmed };
  }
  if (problems.length > 0) return { ok: false, problems: dedupeProblems(problems), coreConfirmed };
  return { ok: true, input: parsed.data, problems: [], coreConfirmed };
}

const GEOCODE_CONCURRENCY = 5;

async function mapWithConcurrency<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** 미리보기: 줄마다 좌표 정하기 → 스키마 → 중복. 시트 안 같은 이름도 중복으로 본다. */
export async function validateImportRows(
  rows: readonly SheetRow[],
  deps: { regions: readonly ImportRegion[]; geocode: Geocoder; findDuplicates: DuplicateFinder },
): Promise<ImportRowResult[]> {
  const results = await mapWithConcurrency(rows, GEOCODE_CONCURRENCY, async (row): Promise<ImportRowResult> => {
    const problems: CellProblem[] = [];
    let location = sheetCoordinates(row.cells, problems);
    let geocodedAddress: string | null = null;
    let geocodeCandidates = 0;

    if (!location && row.cells.address && problems.length === 0) {
      const found = await deps.geocode(row.cells.address);
      if (found.status === "found") {
        location = { lat: found.lat, lng: found.lng };
        geocodedAddress = found.roadAddress;
        geocodeCandidates = found.candidates;
      } else {
        problems.push({ column: "address", code: found.status === "notFound" ? "addressNotFound" : "geocodeUnavailable" });
      }
    }

    // 시트에 적은 좌표도 같은 범위로 본다 — 위도 한 자리 오타가 다른 도시를 찍는다.
    const region = deps.regions.find((candidate) => candidate.name === row.cells.region);
    if (location && region?.bounds && !withinBounds(location, region.bounds)) {
      problems.push({ column: geocodeCandidates > 0 ? "address" : "lat", code: "outsideRegion", value: region.name });
    }

    const parsed = parseRow(row, deps.regions, location, problems);
    const base = { rowNumber: row.rowNumber, cells: row.cells, location, geocodedAddress, geocodeCandidates, sameAsRow: null };
    if (!parsed.ok) {
      return { ...base, status: "error", problems: parsed.problems, duplicates: [], coreConfirmed: parsed.coreConfirmed };
    }
    const duplicates = await deps.findDuplicates({
      nameKr: parsed.input.nameKr,
      lat: parsed.input.location.lat,
      lng: parsed.input.location.lng,
    });
    return {
      ...base,
      status: duplicates.length > 0 ? "duplicate" : "ready",
      problems: [],
      duplicates,
      coreConfirmed: parsed.coreConfirmed,
    };
  });

  // 시트 안에서 같은 이름이 두 번 나오면 뒤의 줄을 중복으로 둔다.
  const seenNames = new Map<string, number>();
  for (const result of results) {
    const key = (result.cells.nameKr ?? "").replace(/\s+/g, "").toLowerCase();
    if (!key || result.status === "error") continue;
    const first = seenNames.get(key);
    if (first === undefined) {
      seenNames.set(key, result.rowNumber);
      continue;
    }
    result.status = "duplicate";
    result.sameAsRow = first;
  }
  return results;
}
