import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { IMPORT_COLUMNS, MAX_IMPORT_ROWS, type ImportColumnKey } from "./columns";
import { readImportSheet, type SheetRow } from "./parse";
import { buildImportTemplate, IMPORT_SHEET_NAME } from "./template";
import { parseRow, validateImportRows, type Geocoder, type ImportRegion } from "./validate";

const REGIONS: ImportRegion[] = [
  { id: "region-daejeon", name: "대전", bounds: { minLat: 36.18, maxLat: 36.5, minLng: 127.24, maxLng: 127.56 } },
];

/** 양식에 그대로 적을 한 줄(드롭다운 값은 한국어). */
const FILLED: Partial<Record<ImportColumnKey, string | Date>> = {
  nameKr: "테스트 카페",
  category: "카페",
  address: "대전광역시 유성구 대학로 99",
  region: "대전",
  phone: "042-123-4567",
  instagram: "@test_cafe",
  hoursWeekday: "11:00-21:00",
  hoursWeekend: "10:00 ~ 22:00",
  closedDays: "월",
  parking: "가능",
  indoor: "실내 가능",
  maxDogSize: "중형견까지",
  carrier: "확인 필요",
  leash: "필수",
  verificationMethod: "전화 문의",
  verifiedAt: new Date(Date.UTC(2026, 11, 1)),
  verificationNote: "사장님 통화",
};

async function templateWithRows(rows: Partial<Record<ImportColumnKey, string | Date>>[]): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  const template = await buildImportTemplate(["대전"]);
  // exceljs 타입은 옛 Buffer를 기대한다 — parse.ts처럼 ArrayBuffer로 넘긴다.
  await workbook.xlsx.load(template.buffer.slice(template.byteOffset, template.byteOffset + template.byteLength) as ArrayBuffer);
  const sheet = workbook.getWorksheet(IMPORT_SHEET_NAME)!;
  rows.forEach((values, index) => {
    IMPORT_COLUMNS.forEach((column, col) => {
      const value = values[column.key];
      if (value !== undefined) sheet.getCell(3 + index, col + 1).value = value;
    });
  });
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

function row(cells: SheetRow["cells"], rowNumber = 3): SheetRow {
  return { rowNumber, cells };
}

const found: Geocoder = async () => ({ status: "found", lat: 36.36, lng: 127.35, roadAddress: "대전 유성구 대학로 99", candidates: 1 });
const noDuplicates = async () => [];

describe("양식 → 읽기 왕복", () => {
  it("내려받은 양식에 적은 줄을 같은 값으로 읽고, 예시 줄은 건너뛴다", async () => {
    const result = await readImportSheet(await templateWithRows([FILLED]));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].rowNumber).toBe(3);
    expect(result.rows[0].cells).toMatchObject({ nameKr: "테스트 카페", category: "카페", verifiedAt: "2026-12-01" });
  });

  it("빈 시트는 noRows, 열 이름이 다르면 headerMismatch", async () => {
    expect(await readImportSheet(await templateWithRows([]))).toEqual({ ok: false, error: "noRows" });

    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet(IMPORT_SHEET_NAME).getCell(1, 1).value = "이름";
    const buffer = (await workbook.xlsx.writeBuffer()) as ArrayBuffer;
    expect(await readImportSheet(buffer)).toEqual({ ok: false, error: "headerMismatch" });
  });

  it(`${MAX_IMPORT_ROWS}줄을 넘으면 파일 전체를 거부한다`, async () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => ({ ...FILLED, nameKr: `장소 ${i}` }));
    expect(await readImportSheet(await templateWithRows(rows))).toEqual({ ok: false, error: "tooManyRows" });
  });

  it("엑셀이 아닌 파일은 unreadable", async () => {
    expect(await readImportSheet(new TextEncoder().encode("hello").buffer)).toEqual({ ok: false, error: "unreadable" });
  });
});

describe("parseRow — 시트 값 → 저장값", () => {
  const cells = Object.fromEntries(
    Object.entries(FILLED).map(([key, value]) => [key, value instanceof Date ? "2026-12-01" : value]),
  ) as SheetRow["cells"];

  it("드롭다운 한국어를 저장값으로, 평일·주말·휴무일을 요일별 시간으로 바꾸고 초안으로 둔다", () => {
    const parsed = parseRow(row(cells), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.input).toMatchObject({
      category: "CAFE",
      regionId: "region-daejeon",
      visibility: "DRAFT",
      instagram: "test_cafe",
      parking: "AVAILABLE",
      condition: { indoor: "ALLOWED", maxDogSize: "MEDIUM", carrierStrollerPolicy: "UNKNOWN", leash: "REQUIRED", muzzle: "UNKNOWN" },
      verification: { method: "PHONE" },
    });
    expect(parsed.input.hours).toMatchObject({
      mon: null,
      tue: { open: "11:00", close: "21:00" },
      sat: { open: "10:00", close: "22:00" },
    });
    expect(parsed.coreConfirmed).toBe(2);
  });

  it("목록 밖 값·빠진 필수 칸은 칸 이름과 함께 막는다", () => {
    const parsed = parseRow(row({ ...cells, indoor: "가능", verificationMethod: undefined }), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(parsed.ok).toBe(false);
    expect(parsed.problems).toEqual(
      expect.arrayContaining([
        { column: "indoor", code: "invalidOption", value: "가능" },
        expect.objectContaining({ column: "verificationMethod", code: "required" }),
      ]),
    );
    // 같은 칸 문제는 하나만 보인다.
    expect(parsed.problems.filter((problem) => problem.column === "indoor")).toHaveLength(1);
  });

  it("점으로 쓴 날짜를 받고, 미래 확인일은 막는다", () => {
    expect(parseRow(row({ ...cells, verifiedAt: "2026.12.1" }), REGIONS, { lat: 36.36, lng: 127.35 }).ok).toBe(true);
    const future = parseRow(row({ ...cells, verifiedAt: "2099-01-01" }), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(future.problems).toEqual([{ column: "verifiedAt", code: "futureVerifiedAt" }]);
  });

  it("평일만 적고 주말을 비우면 막는다 — 비운 요일이 휴무로 저장되지 않게. 휴무일 칸이 덮으면 받는다", () => {
    const weekdayOnly = parseRow(row({ ...cells, hoursWeekend: undefined, closedDays: undefined }), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(weekdayOnly.problems).toEqual([{ column: "hoursWeekend", code: "hoursHalfMissing" }]);

    const weekendClosed = parseRow(row({ ...cells, hoursWeekend: undefined, closedDays: "토,일" }), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(weekendClosed.ok).toBe(true);

    const noHours = parseRow(row({ ...cells, hoursWeekday: undefined, hoursWeekend: undefined, closedDays: undefined }), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(noHours.ok).toBe(true);
    if (noHours.ok) expect(noHours.input.hours).toBeNull();
  });

  it("지역 칸이 비면 필수로 막는다 — 초안이어도 공개 때 막히지 않게", () => {
    const parsed = parseRow(row({ ...cells, region: undefined }), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(parsed.problems).toEqual([{ column: "region", code: "required" }]);
  });

  it("영업시간 형식이 다르면 그 칸을 짚는다", () => {
    const parsed = parseRow(row({ ...cells, hoursWeekday: "11시~21시" }), REGIONS, { lat: 36.36, lng: 127.35 });
    expect(parsed.problems).toEqual([{ column: "hoursWeekday", code: "invalidHoursText", value: "11시~21시" }]);
  });
});

describe("validateImportRows — 미리보기 상태", () => {
  const cells: SheetRow["cells"] = {
    nameKr: "테스트 카페",
    category: "카페",
    address: "대전광역시 유성구 대학로 99",
    region: "대전",
    indoor: "실내 가능",
    maxDogSize: "중형견까지",
    carrier: "필요 없음",
    verificationMethod: "현장 방문",
    verifiedAt: "2026-12-01",
  };

  it("주소로 좌표를 찾으면 ready, 찾은 주소를 함께 준다", async () => {
    const [result] = await validateImportRows([row(cells)], { regions: REGIONS, geocode: found, findDuplicates: noDuplicates });
    expect(result).toMatchObject({ status: "ready", location: { lat: 36.36, lng: 127.35 }, geocodedAddress: "대전 유성구 대학로 99", coreConfirmed: 3 });
  });

  it("주소를 못 찾거나 지역 범위 밖이면 error", async () => {
    const notFound: Geocoder = async () => ({ status: "notFound" });
    const [missing] = await validateImportRows([row(cells)], { regions: REGIONS, geocode: notFound, findDuplicates: noDuplicates });
    expect(missing.status).toBe("error");
    expect(missing.problems).toContainEqual({ column: "address", code: "addressNotFound" });

    const seoul: Geocoder = async () => ({ status: "found", lat: 37.56, lng: 126.97, roadAddress: "서울", candidates: 1 });
    const [outside] = await validateImportRows([row(cells)], { regions: REGIONS, geocode: seoul, findDuplicates: noDuplicates });
    expect(outside.problems).toContainEqual({ column: "address", code: "outsideRegion", value: "대전" });
  });

  it("시트 좌표가 있으면 주소 변환을 부르지 않는다", async () => {
    let called = 0;
    const counting: Geocoder = async () => {
      called += 1;
      return { status: "notFound" };
    };
    const [result] = await validateImportRows([row({ ...cells, lat: "36.3", lng: "127.4" })], {
      regions: REGIONS,
      geocode: counting,
      findDuplicates: noDuplicates,
    });
    expect(called).toBe(0);
    expect(result.status).toBe("ready");
  });

  it("시트 좌표도 지역 범위 밖이면 위도 칸을 짚는다", async () => {
    // 36.35를 37.35로 잘못 적은 경우.
    const [result] = await validateImportRows([row({ ...cells, lat: "37.35", lng: "127.38" })], {
      regions: REGIONS,
      geocode: found,
      findDuplicates: noDuplicates,
    });
    expect(result.status).toBe("error");
    expect(result.problems).toContainEqual({ column: "lat", code: "outsideRegion", value: "대전" });
  });

  it("DB에 비슷한 장소가 있거나 시트 안에서 이름이 겹치면 duplicate", async () => {
    const existing = async () => [{ id: "p1", nameKr: "테스트 카페" }];
    const [dbDup] = await validateImportRows([row(cells)], { regions: REGIONS, geocode: found, findDuplicates: existing });
    expect(dbDup).toMatchObject({ status: "duplicate", duplicates: [{ id: "p1", nameKr: "테스트 카페" }] });

    const results = await validateImportRows([row(cells, 3), row({ ...cells, nameKr: "테스트  카페" }, 4)], {
      regions: REGIONS,
      geocode: found,
      findDuplicates: noDuplicates,
    });
    expect(results.map((r) => [r.status, r.sameAsRow])).toEqual([["ready", null], ["duplicate", 3]]);
  });
});
