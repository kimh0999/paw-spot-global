import ExcelJS from "exceljs";

import {
  headerText,
  MAX_IMPORT_ROWS,
  withRegionOptions,
  type ImportColumn,
} from "@/lib/places/import-sheet/columns";

/** 시트 이름. 읽을 때도 이 이름으로 찾는다. */
export const IMPORT_SHEET_NAME = "장소 입력";
const GUIDE_SHEET_NAME = "작성 안내";
const LISTS_SHEET_NAME = "목록값";

/** 1줄 = 열 이름, 2줄 = 예시, 3줄부터 입력. */
const FIRST_INPUT_ROW = 3;

const COLOR = {
  required: "FFC00000",
  header: "FFEFF3F8",
  example: "FF808080",
  exampleFill: "FFF7F7F7",
} as const;

const GUIDE_LINES: readonly { text: string; kind?: "title" | "head" }[] = [
  { text: "장소 등록 양식 — 작성 안내", kind: "title" },
  { text: "" },
  { text: "한 줄에 장소 하나. '장소 입력' 시트 3번째 줄부터 적습니다. 2번째 회색 줄은 예시이고 올려도 등록되지 않습니다." },
  { text: "빨간 열 이름(*)은 꼭 채웁니다. 열 이름에 마우스를 올리면 설명이 나옵니다." },
  { text: `고르는 칸은 드롭다운에서만 고릅니다. 한 번에 ${MAX_IMPORT_ROWS}곳까지 올릴 수 있습니다.` },
  { text: "" },
  { text: "올리면 이렇게 됩니다", kind: "head" },
  { text: "1. 주소로 지도 위치를 찾습니다. 못 찾으면 그 줄은 빨갛게 표시됩니다 — 주소를 고치거나 위도·경도를 적어 다시 올립니다." },
  { text: "2. 이름이 같거나 100m 안에 이미 있는 장소는 노랗게 표시되고, 기본으로 건너뜁니다." },
  { text: "3. 등록은 언제나 초안입니다. 공개는 관리자 장소 목록에서 골라서 합니다." },
  { text: "" },
  { text: "값 읽는 법", kind: "head" },
  { text: "모르는 조건은 비우지 말고 '확인 필요'를 고릅니다. 추측으로 채우지 않습니다." },
  { text: "공개 기준: 실내 동반·크기 제한·이동장·유모차 중 2개 이상이 '확인 필요'가 아니어야 합니다." },
  { text: "확인일은 실제로 전화·DM·방문·공지 확인을 한 날입니다." },
  { text: "영업시간은 10:00-21:00 형식. 요일마다 다르면 비워 두고 등록 후 편집 화면에서 넣습니다." },
  { text: "사진·소개·예방접종·견종 제한은 등록 후 편집 화면에서 넣습니다." },
];

function addListsSheet(workbook: ExcelJS.Workbook, columns: readonly ImportColumn[]) {
  const sheet = workbook.addWorksheet(LISTS_SHEET_NAME, { state: "hidden" });
  const ranges = new Map<string, string>();
  columns
    .filter((column) => column.options && column.options.length > 0)
    .forEach((column, index) => {
      const col = sheet.getColumn(index + 1);
      sheet.getCell(1, index + 1).value = column.header;
      column.options!.forEach((option, row) => {
        sheet.getCell(row + 2, index + 1).value = option.label;
      });
      const letter = col.letter;
      ranges.set(column.key, `'${LISTS_SHEET_NAME}'!$${letter}$2:$${letter}$${column.options!.length + 1}`);
    });
  return ranges;
}

function fillInputSheet(
  sheet: ExcelJS.Worksheet,
  columns: readonly ImportColumn[],
  listRanges: Map<string, string>,
) {
  sheet.columns = columns.map((column) => ({ key: column.key, width: column.width }));

  const header = sheet.getRow(1);
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = headerText(column);
    cell.font = { bold: true, color: { argb: column.required ? COLOR.required : "FF000000" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR.header } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    if (column.hint) cell.note = column.hint;
  });
  header.height = 30;

  const example = sheet.getRow(2);
  columns.forEach((column, index) => {
    const cell = example.getCell(index + 1);
    cell.value = column.example ?? null;
    cell.font = { italic: true, color: { argb: COLOR.example } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR.exampleFill } };
  });

  // 전화는 텍스트 칸으로 둔다 — 숫자 칸이면 엑셀이 `0421234567`의 앞자리 0을 지운다.
  const phoneColumn = sheet.getColumn(columns.findIndex((column) => column.key === "phone") + 1);
  phoneColumn.numFmt = "@";

  columns.forEach((column, index) => {
    const range = listRanges.get(column.key);
    if (!range) return;
    for (let row = FIRST_INPUT_ROW; row < FIRST_INPUT_ROW + MAX_IMPORT_ROWS; row += 1) {
      sheet.getCell(row, index + 1).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [range],
        showErrorMessage: true,
        errorTitle: "목록에서 골라 주세요",
        error: "드롭다운에 있는 값만 넣을 수 있어요.",
      };
    }
  });
}

function addGuideSheet(workbook: ExcelJS.Workbook) {
  const sheet = workbook.addWorksheet(GUIDE_SHEET_NAME);
  sheet.getColumn(1).width = 110;
  GUIDE_LINES.forEach((line, index) => {
    const cell = sheet.getCell(index + 1, 1);
    cell.value = line.text;
    if (line.kind === "title") cell.font = { bold: true, size: 14 };
    if (line.kind === "head") cell.font = { bold: true, color: { argb: "FF1F4E78" } };
  });
}

/** 내려받는 등록 양식. 지역 선택지는 지금 DB에 있는 지역 이름이다. */
export async function buildImportTemplate(regionNames: readonly string[]): Promise<Buffer> {
  const columns = withRegionOptions(regionNames);
  const workbook = new ExcelJS.Workbook();
  // 시트 순서: 입력 → 안내 → (숨김) 목록값. 열면 입력 시트부터 보인다.
  const input = workbook.addWorksheet(IMPORT_SHEET_NAME, {
    // 이름 칸이 늘 보이게 한다.
    views: [{ state: "frozen", xSplit: 1, ySplit: 1 }],
  });
  addGuideSheet(workbook);
  const listRanges = addListsSheet(workbook, columns);
  fillInputSheet(input, columns, listRanges);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
