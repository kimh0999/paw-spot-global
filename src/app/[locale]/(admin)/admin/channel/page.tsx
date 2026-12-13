import { getTranslations } from "next-intl/server";

import ChannelModerationButtons from "@/components/admin/ChannelModerationButtons";
import PurgeDeletedContentButton from "@/components/admin/PurgeDeletedContentButton";
import { Link } from "@/i18n/navigation";
import { CHANNEL_ENABLED, DELETED_RETENTION_DAYS } from "@/lib/channel/constants";
import {
  countPurgeable,
  listHiddenContent,
  listReportedContent,
  type HiddenContent,
  type ReportedContent,
} from "@/lib/channel/queries";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { REVIEW_REPORT_REASONS } from "@/lib/reviews/validation";

interface Props {
  params: Promise<{ locale: string }>;
}

/**
 * 관리자: 동네 이야기 신고·숨김·파기(설계 §4-8). 스위치와 상관없이 열린다(이용자에게 안 보임).
 * 관리자에게도 작성자 이메일·지운 글 본문을 보이지 않는다.
 */
export default async function ChannelModerationPage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const [t, tReport, reported, hidden, purgeable] = await Promise.all([
    getTranslations({ locale, namespace: "admin.channel" }),
    getTranslations({ locale, namespace: "channel.report" }),
    listReportedContent(),
    listHiddenContent(),
    countPurgeable(new Date()),
  ]);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Seoul" });

  function renderRow(row: ReportedContent | HiddenContent, kind: "reported" | "hidden") {
    const reasons =
      "reasonCounts" in row
        ? REVIEW_REPORT_REASONS.filter((reason) => row.reasonCounts[reason]).map(
            (reason) => `${tReport(`reasons.${reason}`)} ${row.reasonCounts[reason]}`,
          )
        : [];
    const reportTotal =
      "reasonCounts" in row ? Object.values(row.reasonCounts).reduce((sum, count) => sum + (count ?? 0), 0) : 0;
    return (
      <li key={`${row.kind}:${row.id}`} className="rounded-card border border-border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-sm text-content-secondary">
              {t(row.kind === "post" ? "kindPost" : "kindComment")} · {row.nickname || t("noNickname")}
            </p>
            <p className="whitespace-pre-line break-words text-sm text-content">{row.excerpt}</p>
            {"firstReportedAt" in row && (
              <p className="text-xs text-content-muted">
                {t("reports", { count: reportTotal })} ({reasons.join(", ")}) · {t("firstReported")}{" "}
                {dateFormat.format(row.firstReportedAt)}
              </p>
            )}
            {/* 스위치가 꺼져 있거나 글이 숨겨져 있으면 글 주소가 404라 링크를 두지 않는다. */}
            {CHANNEL_ENABLED && row.postVisible && (
              <Link href={`/channel/${row.postId}`} className="text-xs font-semibold text-primary hover:underline">
                {t("openPost")}
              </Link>
            )}
          </div>
          <ChannelModerationButtons target={{ kind: row.kind, id: row.id }} kind={kind} />
        </div>
      </li>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
        <p className="mt-1 text-sm text-content-secondary">{t("description")}</p>
        {!CHANNEL_ENABLED && <p className="mt-2 text-sm font-semibold text-content">{t("switchOff")}</p>}
      </div>

      <section aria-labelledby="reported-content" className="space-y-3">
        <h2 id="reported-content" className="text-lg font-bold text-content">
          {t("reported")} ({reported.length})
        </h2>
        {reported.length === 0 ? (
          <p className="rounded-card border border-border p-8 text-center text-sm text-content-muted">
            {t("emptyReported")}
          </p>
        ) : (
          <ul className="space-y-4">{reported.map((row) => renderRow(row, "reported"))}</ul>
        )}
      </section>

      <section aria-labelledby="hidden-content" className="space-y-3">
        <h2 id="hidden-content" className="text-lg font-bold text-content">
          {t("hidden")} ({hidden.length})
        </h2>
        {hidden.length === 0 ? (
          <p className="rounded-card border border-border p-8 text-center text-sm text-content-muted">
            {t("emptyHidden")}
          </p>
        ) : (
          <ul className="space-y-4">{hidden.map((row) => renderRow(row, "hidden"))}</ul>
        )}
      </section>

      <section aria-labelledby="purge-content" className="space-y-3 rounded-card border border-border p-5">
        <h2 id="purge-content" className="text-lg font-bold text-content">
          {t("purge.title")}
        </h2>
        <p className="text-sm text-content-secondary">{t("purge.description", { days: DELETED_RETENTION_DAYS })}</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-content">
            {purgeable.posts + purgeable.comments > 0
              ? t("purge.count", { posts: purgeable.posts, comments: purgeable.comments })
              : t("purge.none")}
          </p>
          <PurgeDeletedContentButton posts={purgeable.posts} comments={purgeable.comments} />
        </div>
      </section>
    </main>
  );
}
