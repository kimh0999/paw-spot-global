import { useLocale, useTranslations } from "next-intl";

import OperatorBadge from "@/components/channel/OperatorBadge";
import type { PostKindValue } from "@/lib/channel/constants";
import { postedAgo } from "@/lib/channel/display";
import { isSupportedLocale } from "@/lib/i18n/locale";

interface PostMetaProps {
  nickname: string;
  isOperator: boolean;
  /** 댓글에는 없다. */
  kind?: PostKindValue;
  createdAt: string;
  edited?: boolean;
  /** 페이지가 정한 지금 시각(ISO) — 같은 화면의 모든 줄이 같은 기준으로 센다. */
  now: string;
}

/** `콩이네 [운영자] · 질문 · 3시간 전 · 고침` */
export default function PostMeta({ nickname, isOperator, kind, createdAt, edited = false, now }: PostMetaProps) {
  const t = useTranslations("channel");
  const rawLocale = useLocale();
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const ago = postedAgo(createdAt, new Date(now), locale);

  function formatTime(): string {
    if (ago.unit === "justNow") return t("time.justNow");
    if (ago.unit === "date") return ago.date;
    return t(`time.${ago.unit}`, { n: ago.n });
  }

  return (
    <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-content-secondary">
      <span className="font-semibold text-content">{nickname}</span>
      {isOperator && <OperatorBadge />}
      {kind && <span aria-hidden="true">·</span>}
      {kind && <span>{t(`kinds.${kind}`)}</span>}
      <span aria-hidden="true">·</span>
      <time dateTime={createdAt}>{formatTime()}</time>
      {edited && (
        <>
          <span aria-hidden="true">·</span>
          <span>{t("edited")}</span>
        </>
      )}
    </p>
  );
}
