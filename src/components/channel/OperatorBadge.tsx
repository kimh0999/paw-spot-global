import { useTranslations } from "next-intl";

/** 운영자 글 표시(설계 §4-7). 테두리만, 상태 색 아님. 사칭 금지어 때문에 일반 닉네임으로는 흉내 낼 수 없다. */
export default function OperatorBadge() {
  const t = useTranslations("channel");
  return (
    <span className="inline-flex items-center rounded-full border border-border px-2 text-xs text-content-secondary">
      {t("operator")}
    </span>
  );
}
