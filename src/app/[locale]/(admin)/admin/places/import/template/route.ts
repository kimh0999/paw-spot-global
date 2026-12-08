import { getCurrentAdmin } from "@/lib/auth/require-admin";
import { buildImportTemplate } from "@/lib/places/import-sheet/template";
import { listImportRegions } from "@/lib/places/import-sheet/regions";

const FILE_NAME = "장소-등록-양식.xlsx";

/** 등록 양식 내려받기. 지역 선택지가 DB에서 오므로 요청마다 만든다. 관리자만. */
export async function GET() {
  // 관리자 화면 레이아웃의 권한 검사는 route handler에 닿지 않는다 — 여기서 직접 본다.
  if (!(await getCurrentAdmin())) return new Response(null, { status: 403 });

  const regions = await listImportRegions();
  const body = await buildImportTemplate(regions.map((region) => region.name));
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="place-import-template.xlsx"; filename*=UTF-8''${encodeURIComponent(FILE_NAME)}`,
      "Cache-Control": "no-store",
    },
  });
}
