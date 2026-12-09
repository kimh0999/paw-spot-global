import type { DogGuide } from "@prisma/client";

import { GUIDE_CATEGORY_LABELS } from "@/components/admin/guides/guide-admin-labels";
import { Link } from "@/i18n/navigation";
import { todayInServiceZone } from "@/lib/dates/service-day";
import { isGuideVisible, needsRecheck } from "@/lib/guides/matching";
import { getAdminGuides, toGuideForMatching } from "@/lib/guides/queries";

interface GuideRow {
  row: DogGuide;
  checkedAt: string | null;
  recheck: boolean;
  visible: boolean;
}

/** 재확인 필요한 글이 먼저, 그 안에서는 오래 전에 확인한 글이 먼저(계획 §6 V2). */
function sortForRecheck(a: GuideRow, b: GuideRow): number {
  if (a.recheck !== b.recheck) return a.recheck ? -1 : 1;
  return (a.checkedAt ?? "").localeCompare(b.checkedAt ?? "");
}

/** 관리자 안내 글 목록. `/admin/*` 레이아웃 가드가 권한을 확인한다. */
export default async function AdminGuidesPage() {
  const today = todayInServiceZone(new Date());
  let rows: GuideRow[] = [];
  let loadFailed = false;
  try {
    rows = (await getAdminGuides())
      .map((row) => {
        const guide = toGuideForMatching(row);
        return {
          row,
          checkedAt: guide.checkedAt,
          recheck: needsRecheck(guide, today),
          visible: isGuideVisible(guide, today),
        };
      })
      .sort(sortForRecheck);
  } catch (error) {
    console.error("[admin/guides] 목록 조회 실패", error);
    loadFailed = true;
  }

  return (
    <main className="mx-auto max-w-[900px] px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-content">반려견 맞춤 안내</h1>
        <Link
          href="/admin/guides/new"
          className="h-11 rounded-lg bg-primary px-4 text-sm font-semibold leading-[2.75rem] text-primary-foreground"
        >
          글 쓰기
        </Link>
      </div>

      {loadFailed && (
        <p className="mt-8 text-sm text-destructive">안내 목록을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</p>
      )}
      {!loadFailed && rows.length === 0 && (
        <p className="mt-8 text-sm text-content-secondary">아직 안내 글이 없습니다.</p>
      )}
      {rows.length > 0 && (
        <ul className="mt-6 divide-y divide-border rounded-card border border-border bg-surface">
          {rows.map(({ row, checkedAt, recheck, visible }) => (
            <li key={row.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold text-content">{row.titleKo}</p>
                <p className="text-xs text-content-secondary">
                  {GUIDE_CATEGORY_LABELS[row.category]} · {row.status === "PUBLISHED" ? "공개" : "초안"} ·{" "}
                  {checkedAt ? `${checkedAt} 확인` : "확인한 날 없음"}
                  {recheck && " · 재확인 필요"}
                  {row.status === "PUBLISHED" && !visible && " · 지금 이용자에게 안 보임"}
                </p>
              </div>
              <Link
                href={`/admin/guides/${row.id}/edit`}
                className="shrink-0 rounded-md border border-border-control px-3 py-1.5 text-sm"
              >
                수정
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
