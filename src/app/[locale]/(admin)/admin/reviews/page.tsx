import { getTranslations } from "next-intl/server";

import ReviewModerationButtons from "@/components/admin/ReviewModerationButtons";
import { displayPlaceName, isSupportedLocale } from "@/lib/i18n/locale";
import { listHiddenReviews, listReportedReviews, type AdminReview } from "@/lib/reviews/queries";
import { REVIEW_REPORT_REASONS } from "@/lib/reviews/validation";

interface Props {
  params: Promise<{ locale: string }>;
}

/**
 * 관리자: 신고된 이웃 후기와 숨긴 후기(설계서 §3-6). 신고만으로는 숨기지 않는다 — 여기서 판단한다(F7).
 * 관리자에게도 작성자 이메일을 보이지 않는다.
 */
export default async function ReviewModerationPage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const [t, tReviews, reported, hidden] = await Promise.all([
    getTranslations({ locale, namespace: "admin.reviews" }),
    getTranslations({ locale, namespace: "places.detail.reviews" }),
    listReportedReviews(),
    listHiddenReviews(),
  ]);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Seoul" });

  function renderReview(review: AdminReview, kind: "reported" | "hidden") {
    const reasonCounts = REVIEW_REPORT_REASONS.filter((reason) => review.openReports[reason]).map(
      (reason) => `${tReviews(`report.reasons.${reason}`)} ${review.openReports[reason]}`,
    );
    const reportTotal = Object.values(review.openReports).reduce((sum, count) => sum + (count ?? 0), 0);
    return (
      <li key={review.id} className="rounded-card border border-border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="font-semibold text-content">{displayPlaceName(review.place, locale).primary}</p>
            <p className="text-sm text-content-secondary">
              {review.nickname ?? t("noNickname")} · {review.visitedMonth}
            </p>
            {kind === "reported" && (
              <p className="text-xs text-content-muted">
                {t("reports", { count: reportTotal })} ({reasonCounts.join(", ")})
                {review.firstReportedAt && ` · ${t("firstReported")} ${dateFormat.format(review.firstReportedAt)}`}
              </p>
            )}
          </div>
          <ReviewModerationButtons visitId={review.id} kind={kind} />
        </div>
        {review.tags.length > 0 && (
          <p className="mt-3 text-sm text-content">{review.tags.map((tag) => tReviews(`tags.${tag}`)).join(" · ")}</p>
        )}
        {review.note && <p className="mt-2 whitespace-pre-line break-words text-sm text-content">{review.note}</p>}
      </li>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
        <p className="mt-1 text-sm text-content-secondary">{t("description")}</p>
      </div>

      <section aria-labelledby="reported-reviews" className="space-y-3">
        <h2 id="reported-reviews" className="text-lg font-bold text-content">
          {t("reported")} ({reported.length})
        </h2>
        {reported.length === 0 ? (
          <p className="rounded-card border border-border p-8 text-center text-sm text-content-muted">
            {t("emptyReported")}
          </p>
        ) : (
          <ul className="space-y-4">{reported.map((review) => renderReview(review, "reported"))}</ul>
        )}
      </section>

      <section aria-labelledby="hidden-reviews" className="space-y-3">
        <h2 id="hidden-reviews" className="text-lg font-bold text-content">
          {t("hidden")} ({hidden.length})
        </h2>
        {hidden.length === 0 ? (
          <p className="rounded-card border border-border p-8 text-center text-sm text-content-muted">
            {t("emptyHidden")}
          </p>
        ) : (
          <ul className="space-y-4">{hidden.map((review) => renderReview(review, "hidden"))}</ul>
        )}
      </section>
    </main>
  );
}
