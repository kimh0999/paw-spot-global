"use server";

import { revalidatePath } from "next/cache";

import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import { SUPPORTED_LOCALES } from "@/lib/constants";
import { geocodeAddress, isGeocodingConfigured } from "@/lib/geo/geocode";
import { createPlaceRecord } from "@/lib/places/create-place";
import { findPossibleDuplicates } from "@/lib/places/duplicates";
import { MAX_IMPORT_FILE_BYTES, MAX_IMPORT_ROWS } from "@/lib/places/import-sheet/columns";
import { readImportSheet, type CellProblem, type SheetFileError, type SheetRow } from "@/lib/places/import-sheet/parse";
import { listImportRegions } from "@/lib/places/import-sheet/regions";
import { parseRow, validateImportRows, type ImportRowResult } from "@/lib/places/import-sheet/validate";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export type ImportFileError = SheetFileError | "noFile" | "notXlsx" | "tooLarge" | "forbidden";

export type PreviewImportState =
  | { status: "idle" }
  | { status: "fileError"; error: ImportFileError }
  | {
      status: "preview";
      /** 올릴 때마다 새 값. 같은 모양의 파일을 다시 올려도 미리보기 상태(선택·등록 결과)를 새로 잡는다. */
      previewId: string;
      rows: ImportRowResult[];
      geocodingAvailable: boolean;
    };

async function ensureAdmin() {
  try {
    return await requireAdminAction();
  } catch (error) {
    if (error instanceof AdminAuthorizationError) return null;
    throw error;
  }
}

/** ② 올린 파일을 읽어 줄마다 검사한다. DB에 쓰지 않는다. */
export async function previewImport(_prev: PreviewImportState, formData: FormData): Promise<PreviewImportState> {
  if (!(await ensureAdmin())) return { status: "fileError", error: "forbidden" };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "fileError", error: "noFile" };
  if (file.size > MAX_IMPORT_FILE_BYTES) return { status: "fileError", error: "tooLarge" };
  const looksXlsx = file.name.toLowerCase().endsWith(".xlsx") || file.type === XLSX_TYPE;
  if (!looksXlsx) return { status: "fileError", error: "notXlsx" };

  const sheet = await readImportSheet(await file.arrayBuffer());
  if (!sheet.ok) return { status: "fileError", error: sheet.error };

  const rows = await validateImportRows(sheet.rows, {
    regions: await listImportRegions(),
    geocode: geocodeAddress,
    findDuplicates: findPossibleDuplicates,
  });
  return { status: "preview", previewId: crypto.randomUUID(), rows, geocodingAvailable: isGeocodingConfigured() };
}

/** 등록할 줄. 미리보기에서 받은 칸 원문과 좌표를 그대로 돌려보낸다 — 서버가 다시 검사한다. */
export interface RegisterImportRow {
  rowNumber: number;
  cells: SheetRow["cells"];
  location: { lat: number; lng: number };
}

export type RegisterImportResult =
  | { status: "forbidden" }
  | {
      status: "done";
      created: { rowNumber: number; id: string; nameKr: string }[];
      failed: { rowNumber: number; nameKr: string; problems: CellProblem[] }[];
    };

/** ④ 고른 줄을 초안으로 등록한다. 줄마다 따로 저장해 한 줄 실패가 나머지를 막지 않는다. */
export async function registerImport(rows: RegisterImportRow[]): Promise<RegisterImportResult> {
  const admin = await ensureAdmin();
  if (!admin) return { status: "forbidden" };

  const regions = await listImportRegions();
  const created: { rowNumber: number; id: string; nameKr: string }[] = [];
  const failed: { rowNumber: number; nameKr: string; problems: CellProblem[] }[] = [];

  for (const row of rows.slice(0, MAX_IMPORT_ROWS)) {
    const nameKr = row.cells.nameKr ?? "";
    // 관리자가 보낸 값이어도 폼과 같은 스키마로 다시 본다. 좌표는 스키마가 범위를 검사한다.
    const parsed = parseRow({ rowNumber: row.rowNumber, cells: row.cells }, regions, row.location);
    if (!parsed.ok) {
      failed.push({ rowNumber: row.rowNumber, nameKr, problems: parsed.problems });
      continue;
    }
    try {
      const { placeId } = await createPlaceRecord(parsed.input, admin);
      created.push({ rowNumber: row.rowNumber, id: placeId, nameKr });
    } catch (error) {
      console.error("[placeImport] 등록 실패", row.rowNumber, error);
      failed.push({ rowNumber: row.rowNumber, nameKr, problems: [{ column: null, code: "saveFailed" }] });
    }
  }

  // 초안이라 공개 화면은 바뀌지 않는다 — 관리자 목록만 새로 그린다.
  if (created.length > 0) {
    for (const locale of SUPPORTED_LOCALES) revalidatePath(`/${locale}/admin/places`);
  }
  return { status: "done", created, failed };
}
