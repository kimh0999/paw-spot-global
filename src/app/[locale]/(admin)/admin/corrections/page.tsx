import { getTranslations } from "next-intl/server";

import MarkCorrectionDoneButton from "@/components/admin/MarkCorrectionDoneButton";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { listOpenCorrections, type OpenCorrection } from "@/lib/corrections/queries";
import { CORRECTION_ITEMS, type CorrectionItem } from "@/lib/corrections/validation";
import { displayPlaceName, isSupportedLocale } from "@/lib/i18n/locale";

interface Props {
  params: Promise<{ locale: string }>;
}

/** 실내 출입 값 → 상세와 같은 메시지 키. 관리자도 이용자가 본 문구 그대로 읽는다. */
const INDOOR_LABEL_KEY: Record<string, string> = {
  ALLOWED: "allowed",
  PARTIAL_AREA: "partial_area",
  OUTDOOR_ONLY: "outdoor_only",
  NOT_ALLOWED: "not_allowed",
  UNKNOWN: "unknown",
};

/**
 * 관리자 재확인 대기열 — 이용자가 보낸 `장소 정보 수정 제안`.
 * 장소 조건은 자동으로 바뀌지 않는다. 장소 편집에서 확인·수정한 뒤 `확인 완료`로 닫는다.
 */
export default async function CorrectionQueuePage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const [t, tCorrection, tIndoor, corrections] = await Promise.all([
    getTranslations({ locale, namespace: "admin.corrections" }),
    getTranslations({ locale, namespace: "places.detail.correction" }),
    getTranslations({ locale, namespace: "places.detail.beforeYouGo.indoor" }),
    listOpenCorrections(),
  ]);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Seoul" });

  function valueLabel(item: CorrectionItem, value: string | null): string {
    if (value === null) return "—";
    if (item === "indoor") return tIndoor(INDOOR_LABEL_KEY[value] ?? "unknown");
    if (value === "UNKNOWN") return t("unknown");
    return tCorrection(`${item}.${value}`);
  }

  function renderRows(correction: OpenCorrection) {
    const items = CORRECTION_ITEMS.filter((item) => correction.proposed[item] !== null);
    return items.map((item) => (
      <tr key={item} className="border-t border-border">
        <td className="py-2 pr-4 text-content-secondary">{tCorrection(`items.${item}`)}</td>
        <td className="py-2 pr-4">
          {correction.current ? valueLabel(item, correction.current[item]) : t("notSet")}
        </td>
        <td className="py-2 font-semibold text-content">{valueLabel(item, correction.proposed[item])}</td>
      </tr>
    ));
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
        <p className="mt-1 text-sm text-content-secondary">{t("description")}</p>
      </div>

      {corrections.length === 0 ? (
        <p className="rounded-card border border-border p-8 text-center text-sm text-content-muted">{t("empty")}</p>
      ) : (
        <ul className="space-y-4">
          {corrections.map((correction) => (
            <li key={correction.id} className="rounded-card border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-content">{displayPlaceName(correction.place, locale).primary}</p>
                  <p className="text-xs text-content-muted">
                    {t("submittedAt")} {dateFormat.format(correction.createdAt)}
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/admin/places/${correction.place.id}/edit`}>{t("editPlace")}</Link>
                  </Button>
                  <MarkCorrectionDoneButton correctionId={correction.id} />
                </div>
              </div>
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-content-muted">
                    <th className="pb-1 pr-4 font-medium">{t("item")}</th>
                    <th className="pb-1 pr-4 font-medium">{t("current")}</th>
                    <th className="pb-1 font-medium">{t("proposed")}</th>
                  </tr>
                </thead>
                <tbody>{renderRows(correction)}</tbody>
              </table>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
