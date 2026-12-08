import ExcelJS from "exceljs";

import {
  EXAMPLE_NAME,
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  type ImportColumnKey,
} from "@/lib/places/import-sheet/columns";
import { IMPORT_SHEET_NAME } from "@/lib/places/import-sheet/template";
import { DAY_KEYS, type DayKey } from "@/lib/places/operating-hours";

/** 시트 한 줄. 칸 값은 모두 문자열로 맞춘다(날짜는 `YYYY-MM-DD`). 빈 칸은 키가 없다. */
export interface SheetRow {
  /** 엑셀에서 보이는 줄 번호 — 오류를 그 줄로 찾아가게 한다. */
  rowNumber: number;
  cells: Partial<Record<ImportColumnKey, string>>;
}

export type SheetFileError = "unreadable" | "sheetMissing" | "headerMismatch" | "noRows" | "tooManyRows";

export type ReadSheetResult = { ok: true; rows: SheetRow[] } | { ok: false; error: SheetFileError };

/** 칸 하나를 문자열로. 서식·링크·수식이 섞여도 보이는 값을 쓴다. */
export function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "object") {
    if ("richText" in value) return value.richText.map((part) => part.text).join("").trim();
    if ("hyperlink" in value) return cellText(value.text as ExcelJS.CellValue);
    if ("result" in value) return cellText((value.result ?? null) as ExcelJS.CellValue);
    if ("error" in value) return "";
  }
  return String(value).trim();
}

/** 엑셀 날짜 칸은 UTC 자정으로 들어온다 — 날짜 부분만 쓴다. */
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function normalizeHeader(text: string): string {
  return text.replace(/\*/g, "").replace(/\s+/g, " ").trim();
}

export async function readImportSheet(buffer: ArrayBuffer): Promise<ReadSheetResult> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    return { ok: false, error: "unreadable" };
  }
  const sheet = workbook.getWorksheet(IMPORT_SHEET_NAME);
  if (!sheet) return { ok: false, error: "sheetMissing" };

  // 열 이름으로 칸을 찾는다 — 순서가 바뀌어도 읽되, 양식의 칸이 하나라도 없으면 거부한다.
  const columnIndex = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, col) => columnIndex.set(normalizeHeader(cellText(cell.value)), col));
  if (IMPORT_COLUMNS.some((column) => !columnIndex.has(column.header))) {
    return { ok: false, error: "headerMismatch" };
  }

  const rows: SheetRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const cells: SheetRow["cells"] = {};
    for (const column of IMPORT_COLUMNS) {
      const text = cellText(row.getCell(columnIndex.get(column.header)!).value);
      if (text) cells[column.key] = text;
    }
    const isBlank = Object.keys(cells).length === 0;
    if (isBlank || cells.nameKr === EXAMPLE_NAME) continue;
    rows.push({ rowNumber, cells });
    if (rows.length > MAX_IMPORT_ROWS) return { ok: false, error: "tooManyRows" };
  }
  if (rows.length === 0) return { ok: false, error: "noRows" };
  return { ok: true, rows };
}

// ── 줄 → 폼과 같은 입력 모양 ──────────────────────────────────────────────

/** 칸 문제. `code`는 `admin.placeImport.problem.*` 문구 키다. */
export interface CellProblem {
  column: ImportColumnKey | null;
  code: string;
  /** 문구에 넣을 값(잘못 적힌 원문 등). */
  value?: string;
}

const COLUMN_BY_KEY = new Map(IMPORT_COLUMNS.map((column) => [column.key, column]));

const DAY_BY_LABEL: Record<string, DayKey> = {
  월: "mon", 화: "tue", 수: "wed", 목: "thu", 금: "fri", 토: "sat", 일: "sun",
};
const WEEKDAYS: readonly DayKey[] = ["mon", "tue", "wed", "thu", "fri"];
const WEEKEND: readonly DayKey[] = ["sat", "sun"];
const HOURS_PATTERN = /^(\d{1,2}:\d{2})\s*[-~]\s*(\d{1,2}:\d{2})$/;

/** `10:00-21:00` → `{open, close}`. 형식이 다르면 null. 시각 범위는 스키마가 다시 본다. */
function parseHoursRange(text: string): { open: string; close: string } | null {
  const match = HOURS_PATTERN.exec(text.replace(/\s+/g, ""));
  if (!match) return null;
  const pad = (time: string) => time.padStart(5, "0");
  return { open: pad(match[1]), close: pad(match[2]) };
}

/** `월,화` / `월요일 화요일` → 요일 목록. 모르는 말이 있으면 null. */
function parseClosedDays(text: string): DayKey[] | null {
  const tokens = text.split(/[,\s/·、]+/).filter(Boolean);
  const days: DayKey[] = [];
  for (const token of tokens) {
    const day = DAY_BY_LABEL[token.replace(/요일$/, "")];
    if (!day) return null;
    days.push(day);
  }
  return days;
}

/** 드롭다운 한국어 값 → 저장값. 비었으면 `fallback`, 목록 밖이면 문제. */
function optionValue(
  key: ImportColumnKey,
  cells: SheetRow["cells"],
  problems: CellProblem[],
  fallback = "",
): string {
  const text = cells[key];
  if (!text) return fallback;
  const option = COLUMN_BY_KEY.get(key)?.options?.find((candidate) => candidate.label === text);
  if (option) return option.value;
  problems.push({ column: key, code: "invalidOption", value: text });
  return fallback;
}

function buildHours(cells: SheetRow["cells"], problems: CellProblem[]) {
  const hours = Object.fromEntries(DAY_KEYS.map((day) => [day, { open: "", close: "" }])) as Record<
    DayKey,
    { open: string; close: string }
  >;
  const apply = (key: "hoursWeekday" | "hoursWeekend", days: readonly DayKey[]) => {
    const text = cells[key];
    if (!text) return;
    const range = parseHoursRange(text);
    if (!range) {
      problems.push({ column: key, code: "invalidHoursText", value: text });
      return;
    }
    for (const day of days) hours[day] = { ...range };
  };
  apply("hoursWeekday", WEEKDAYS);
  apply("hoursWeekend", WEEKEND);

  const closed = cells.closedDays ? parseClosedDays(cells.closedDays) : [];
  if (!closed) problems.push({ column: "closedDays", code: "invalidClosedDays", value: cells.closedDays });
  // 휴무는 빈 칸이다(`hoursFormSchema`). 영업시간이 하나도 없으면 휴무일만으로는 운영시간을 만들지 않는다.
  else for (const day of closed) hours[day] = { open: "", close: "" };

  // 평일·주말 중 한쪽만 적으면 비운 쪽 요일이 휴무로 저장된다. 휴무일 칸이 그 요일을 덮을 때만 받는다.
  const halfMissing = (key: "hoursWeekday" | "hoursWeekend", days: readonly DayKey[]) =>
    !cells[key] && days.some((day) => !closed?.includes(day));
  if (cells.hoursWeekday && halfMissing("hoursWeekend", WEEKEND)) {
    problems.push({ column: "hoursWeekend", code: "hoursHalfMissing" });
  }
  if (cells.hoursWeekend && halfMissing("hoursWeekday", WEEKDAYS)) {
    problems.push({ column: "hoursWeekday", code: "hoursHalfMissing" });
  }
  return hours;
}

function parseCoordinate(
  key: "lat" | "lng",
  cells: SheetRow["cells"],
  problems: CellProblem[],
): number | null {
  const text = cells[key];
  if (!text) return null;
  const value = Number(text);
  if (Number.isFinite(value)) return value;
  problems.push({ column: key, code: "invalidNumber", value: text });
  return null;
}

/** `2026.12.8`·`2026/12/08` → `2026-12-08`. 그 밖의 모양은 그대로 두고 스키마가 판단한다. */
function normalizeDateText(text: string): string {
  const match = /^(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})\.?$/.exec(text.trim());
  if (!match) return text;
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
}

/** 시트에 적힌 좌표. 위도·경도가 **둘 다** 있어야 쓴다. */
export function sheetCoordinates(
  cells: SheetRow["cells"],
  problems: CellProblem[],
): { lat: number; lng: number } | null {
  const lat = parseCoordinate("lat", cells, problems);
  const lng = parseCoordinate("lng", cells, problems);
  if (lat != null && lng != null) return { lat, lng };
  if ((lat != null) !== (lng != null)) {
    problems.push({ column: lat == null ? "lat" : "lng", code: "coordinatePair" });
  }
  return null;
}

/**
 * 줄 → `placeInputSchema`가 받는 모양(폼의 `parsePlaceFormData`와 같은 모양).
 * 좌표는 따로 받는다 — 시트 좌표 또는 주소 변환 결과. 등록은 언제나 초안이다(계획 X3).
 */
export function sheetRowToPlaceInput(
  row: SheetRow,
  regionIdByName: ReadonlyMap<string, string>,
  location: { lat: number; lng: number } | null,
  problems: CellProblem[],
) {
  const { cells } = row;
  const regionName = cells.region;
  const regionId = regionName ? regionIdByName.get(regionName) : undefined;
  // 양식에서 지역은 필수다. 스키마는 공개 저장에서만 지역을 요구하므로(등록은 초안) 여기서 막는다.
  if (!regionName) problems.push({ column: "region", code: "required" });
  else if (!regionId) problems.push({ column: "region", code: "invalidOption", value: regionName });

  return {
    nameKr: cells.nameKr ?? "",
    nameEn: cells.nameEn ?? null,
    category: optionValue("category", cells, problems),
    address: cells.address ?? "",
    regionId: regionId ?? null,
    // 좌표가 없으면 스키마가 위치 오류로 막는다(NaN은 범위 검사를 통과하지 못한다).
    location: location ?? { lat: Number.NaN, lng: Number.NaN },
    phone: cells.phone ?? null,
    website: cells.website ?? null,
    instagram: cells.instagram?.replace(/^@/, "") ?? null,
    thumbnailUrl: null,
    tourApiId: null,
    visibility: "DRAFT",
    hours: buildHours(cells, problems),
    hoursNote: cells.hoursNote ?? null,
    descriptionKr: null,
    descriptionEn: null,
    parking: optionValue("parking", cells, problems, "UNKNOWN"),
    parkingNote: null,
    usageGuideKr: null,
    usageGuideEn: null,
    condition: {
      indoor: optionValue("indoor", cells, problems),
      carrierStrollerPolicy: optionValue("carrier", cells, problems),
      maxDogSize: optionValue("maxDogSize", cells, problems),
      leash: optionValue("leash", cells, problems, "UNKNOWN"),
      muzzle: optionValue("muzzle", cells, problems, "UNKNOWN"),
      vaccinationCertificatePolicy: "UNKNOWN",
      breedRestrictions: null,
      requiredItems: [],
      cautions: cells.cautions ?? null,
      clearPolicyDetails: false,
    },
    verification: {
      method: optionValue("verificationMethod", cells, problems),
      verifiedAt: normalizeDateText(cells.verifiedAt ?? ""),
      note: cells.verificationNote,
      sourceLanguages: [],
      sourceUrl: cells.sourceUrl ?? null,
    },
  };
}
