"use client";

import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LoaderCircle, LocateFixed } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePathname, useRouter } from "@/i18n/navigation";
import { formatUrlCoord } from "@/lib/geo/origin";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { getNeighborhoodOptions, setNeighborhood } from "@/lib/neighborhoods/actions";
import { NEIGHBORHOOD_URL_PARAM } from "@/lib/neighborhoods/cookie";
import type { NeighborhoodOption } from "@/lib/neighborhoods/queries";

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; options: NeighborhoodOption[] };

type Notice = "saveFailed" | "locationDenied" | null;

interface NeighborhoodPickerProps {
  /** 창을 여는 버튼. `asChild`로 감싸므로 버튼 요소 하나여야 한다. */
  children: React.ReactElement;
}

/**
 * 동네 선택 창 (DESIGN.md v3.0 §6 Neighborhood Picker). 비로그인도 쓸 수 있다.
 *
 * `내 위치 사용`은 주소에 좌표를 얹고(현재 위치가 동네보다 앞선다), 동네를 고르면
 * 좌표를 걷어 낸다 — 남겨 두면 고른 동네가 화면에 반영되지 않는다.
 */
export default function NeighborhoodPicker({ children }: NeighborhoodPickerProps) {
  const t = useTranslations("search.neighborhood");
  const rawLocale = useLocale();
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "ko";
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<LoadState>({ status: "idle" });
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next && load.status === "idle") {
      setLoad({ status: "loading" });
      startTransition(async () => {
        const options = await getNeighborhoodOptions(locale);
        setLoad({ status: "ready", options });
      });
    }
  }

  function replaceParams(update: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    update(params);
    const queryString = params.toString();
    router.replace(queryString ? `${pathname}?${queryString}` : pathname);
  }

  function chooseNeighborhood(id: string) {
    setNotice(null);
    startTransition(async () => {
      const result = await setNeighborhood(id);
      if (!result.ok) {
        setNotice("saveFailed");
        return;
      }
      // 공유 링크의 동네(`?n=`)는 저장된 동네보다 앞서므로 함께 지운다. 남기면 고른 동네가 안 먹는다.
      replaceParams((params) => {
        params.delete("lat");
        params.delete("lng");
        params.delete(NEIGHBORHOOD_URL_PARAM);
      });
      router.refresh();
      setOpen(false);
    });
  }

  function applyCurrentLocation() {
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        replaceParams((params) => {
          params.set("lat", formatUrlCoord(coords.latitude));
          params.set("lng", formatUrlCoord(coords.longitude));
        });
        setOpen(false);
      },
      () => setNotice("locationDenied"),
    );
  }

  const options = load.status === "ready" ? load.options : [];
  const keyword = query.trim();
  const visible = keyword
    ? options.filter((o) => `${o.sido} ${o.sigungu} ${o.label}`.includes(keyword))
    : options;

  function renderOptions() {
    if (load.status !== "ready") {
      return (
        <p className="flex items-center gap-2 py-4 text-sm text-content-muted">
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t("loading")}
        </p>
      );
    }
    if (visible.length === 0) {
      return <p className="py-4 text-sm text-content-muted">{t(keyword ? "noMatch" : "empty")}</p>;
    }
    return (
      <ul className="divide-y divide-border">
        {visible.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              disabled={isPending}
              onClick={() => chooseNeighborhood(option.id)}
              className="flex min-h-11 w-full items-baseline gap-2 px-2 py-2 text-left outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
            >
              <span className="font-semibold text-content">{option.label}</span>
              <span className="text-xs text-content-muted">
                {option.sido} {option.sigungu}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        <button
          type="button"
          onClick={applyCurrentLocation}
          className="flex h-11 items-center justify-center gap-2 rounded-lg border border-border-control text-sm font-semibold text-content outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LocateFixed className="size-4" aria-hidden="true" />
          {t("useCurrentLocation")}
        </button>

        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
        />

        {notice && (
          <p role="alert" className="text-sm text-danger">
            {t(notice)}
          </p>
        )}

        <div className="max-h-72 overflow-y-auto" aria-busy={isPending}>
          {renderOptions()}
        </div>
      </DialogContent>
    </Dialog>
  );
}
