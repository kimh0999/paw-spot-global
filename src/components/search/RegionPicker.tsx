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
import { usePathname, useRouter } from "@/i18n/navigation";
import { formatUrlCoord } from "@/lib/geo/origin";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { getRegionOptions, setRegion } from "@/lib/regions/actions";
import { REGION_URL_PARAM } from "@/lib/regions/cookie";
import type { RegionOption } from "@/lib/regions/queries";

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; options: RegionOption[] };

type Notice = "saveFailed" | "locationDenied" | null;

interface RegionPickerProps {
  /** 창을 여는 버튼. `asChild`로 감싸므로 버튼 요소 하나여야 한다. */
  children: React.ReactElement;
  /** `내 위치 사용`을 숨긴다 — 동네 이야기는 지역 단위라 현재 위치를 보지 않는다. */
  regionOnly?: boolean;
}

/**
 * 지역 선택 창 (DESIGN.md v3.4 §6 Region Picker). 비로그인도 쓸 수 있다.
 *
 * `내 위치 사용`은 주소에 좌표를 얹고(현재 위치가 지역보다 앞선다), 지역을 고르면
 * 좌표를 걷어 낸다 — 남겨 두면 고른 지역이 화면에 반영되지 않는다.
 * 검색 알약에는 고를 지역이 둘 이상이거나, 지금 기준이 지역이 아닐 때(현재 위치·없음) 나온다 —
 * 후자는 지역 보기로 돌아가거나 `내 위치 사용`을 누를 입구가 이것뿐이다.
 */
export default function RegionPicker({ children, regionOnly = false }: RegionPickerProps) {
  const t = useTranslations("search.region");
  const rawLocale = useLocale();
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "ko";
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<LoadState>({ status: "idle" });
  const [notice, setNotice] = useState<Notice>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next && load.status === "idle") {
      setLoad({ status: "loading" });
      startTransition(async () => {
        const options = await getRegionOptions(locale);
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

  function chooseRegion(id: string) {
    setNotice(null);
    startTransition(async () => {
      const result = await setRegion(id);
      if (!result.ok) {
        setNotice("saveFailed");
        return;
      }
      // 공유 링크의 지역(`?r=`)은 저장된 지역보다 앞서므로 함께 지운다. 남기면 고른 지역이 안 먹는다.
      replaceParams((params) => {
        params.delete("lat");
        params.delete("lng");
        params.delete(REGION_URL_PARAM);
        // 기준 위치가 사라졌으니 거리순도 걷는다(`useUserLocationQuery.clearLocation`과 같다).
        if (params.get("sort") === "distance") params.delete("sort");
        // 동네 이야기 피드 커서 — 이전 지역의 `더 보기` 위치라 새 지역은 첫 묶음부터 본다.
        params.delete("before");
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

  function renderOptions() {
    if (load.status !== "ready") {
      return (
        <p className="flex items-center gap-2 py-4 text-sm text-content-muted">
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t("loading")}
        </p>
      );
    }
    if (options.length === 0) {
      return <p className="py-4 text-sm text-content-muted">{t("empty")}</p>;
    }
    return (
      <ul className="divide-y divide-border">
        {options.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              disabled={isPending}
              onClick={() => chooseRegion(option.id)}
              className="flex min-h-11 w-full items-center px-2 py-2 text-left font-semibold text-content outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
            >
              {option.label}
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

        {!regionOnly && (
          <button
            type="button"
            onClick={applyCurrentLocation}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-border-control text-sm font-semibold text-content outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LocateFixed className="size-4" aria-hidden="true" />
            {t("useCurrentLocation")}
          </button>
        )}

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
