import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { POST_KINDS, type PostKindValue } from "@/lib/channel/constants";
import { cn } from "@/lib/utils";

interface PostKindChipsProps {
  selected: PostKindValue | null;
}

/** 피드 종류 칩(`?kind=`). 바로 적용, 고른 칩은 홈 크기 칩처럼 진하게 채운다. 상태 색 아님. */
export default function PostKindChips({ selected }: PostKindChipsProps) {
  const t = useTranslations("channel");
  const options: (PostKindValue | null)[] = [null, ...POST_KINDS];

  return (
    <nav aria-label={t("kindFilter")}>
      <ul className="flex flex-wrap gap-2">
        {options.map((kind) => {
          const active = kind === selected;
          return (
            <li key={kind ?? "all"}>
              <Link
                href={kind ? { pathname: "/channel", query: { kind } } : "/channel"}
                scroll={false}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-content bg-content text-canvas"
                    : "border-border bg-canvas text-content hover:bg-surface-subtle",
                )}
              >
                {t(kind ? `kinds.${kind}` : "kinds.all")}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
