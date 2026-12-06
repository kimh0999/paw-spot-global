"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { CalendarCheck } from "lucide-react";
import { toast } from "sonner";

import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { saveVisit } from "@/lib/visits/actions";
import { todayInServiceZone } from "@/lib/dates/service-day";

interface VisitRecordDialogProps {
  placeId: string;
  /** 로그인한 사용자의 반려견. 비로그인·미등록이면 빈 배열이다. */
  dogs: { id: string; name: string }[];
  /** 한국 기준 오늘(`YYYY-MM-DD`). 서버가 정한다 — 기기 시계가 틀려도 서버가 받는 날짜와 같다. */
  today: string;
  className?: string;
}

type ErrorCode = "AUTH_REQUIRED" | "NOT_FOUND" | "INVALID_INPUT" | "INVALID_DATE" | "FAILED";

/**
 * `방문 기록 남기기` — 개인 외출 기록. 장소 정보가 맞았는지 **묻지 않는다**(설계서 §3-1).
 * 기록은 본인만 본다. 반려견이 없어도 날짜만으로 저장한다(E3).
 */
export default function VisitRecordDialog({ placeId, dogs, today, className }: VisitRecordDialogProps) {
  const t = useTranslations("places.detail.visit");
  const { status } = useSession();
  const redirectToLogin = useLoginRedirect();
  const dateId = useId();

  const [open, setOpen] = useState(false);
  // 한 마리뿐이면 그 반려견과 간 것으로 먼저 골라 둔다. 여러 마리면 사용자가 고른다.
  const initialDogIds = dogs.length === 1 ? [dogs[0].id] : [];
  const [selectedDogIds, setSelectedDogIds] = useState<string[]>(initialDogIds);
  const [visitedOn, setVisitedOn] = useState(today);
  /** 날짜 칸의 상한. 열 때 정한다 — 페이지를 연 채 자정이 지나도 새 날을 고를 수 있게. */
  const [maxDay, setMaxDay] = useState(today);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [isPending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);

  function handleTriggerClick() {
    // 세션을 읽는 중이면 버튼이 막혀 있다. 저장 중에 다시 열면 앞 요청이 새 폼을 닫아 버린다.
    if (status === "loading" || isPending) return;
    if (status !== "authenticated") {
      redirectToLogin();
      return;
    }
    // 서버가 준 오늘과 기기 오늘 중 늦은 날. 기기 시계가 늦어도 서버 날짜는 고를 수 있고,
    // 페이지를 연 채 자정이 지나면 기기 날짜로 넘어간다(앞선 시계는 서버가 INVALID_DATE로 거절한다).
    const clientToday = todayInServiceZone(new Date());
    const openDay = clientToday > today ? clientToday : today;
    // 열 때마다 처음 상태로 — 지난번 날짜가 남아 있으면 그날 기록의 반려견을 모르고 덮어쓴다.
    setMaxDay(openDay);
    setVisitedOn(openDay);
    setSelectedDogIds(initialDogIds);
    setErrorCode(null);
    setOpen(true);
  }

  function toggleDog(dogId: string) {
    setErrorCode(null);
    setSelectedDogIds((prev) =>
      prev.includes(dogId) ? prev.filter((id) => id !== dogId) : [...prev, dogId],
    );
  }

  function submitVisit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorCode(null);
    startTransition(async () => {
      try {
        const result = await saveVisit({ placeId, visitedOn, dogIds: selectedDogIds });
        if (result.status === "saved") {
          toast.success(t("saved"));
          setOpen(false);
          return;
        }
        if (result.code === "AUTH_REQUIRED") {
          redirectToLogin();
          return;
        }
        setErrorCode(result.code);
      } catch {
        setErrorCode("FAILED");
      }
    });
  }

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        onClick={handleTriggerClick}
        disabled={status === "loading"}
        className={cn("h-12 text-base font-semibold", className)}>
        <CalendarCheck className="size-4" aria-hidden="true" />
        {t("button")}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        {/* 여는 버튼이 DialogTrigger가 아니라 닫힐 때 초점을 직접 돌려준다. */}
        <DialogContent
          className="sm:max-w-md"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("privacy")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={submitVisit} className="space-y-5">
            <fieldset>
              <legend className="text-sm font-semibold text-content">{t("who")}</legend>
              {dogs.length === 0 ? (
                <p className="mt-2 text-sm text-content-secondary">
                  {t("noDogs")}{" "}
                  <Link href="/profile/dogs" className="font-semibold text-primary underline-offset-2 hover:underline">
                    {t("addDog")}
                  </Link>
                </p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {dogs.map((dog) => (
                    <li key={dog.id}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-control px-3 text-sm text-content has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                        <input
                          type="checkbox"
                          checked={selectedDogIds.includes(dog.id)}
                          onChange={() => toggleDog(dog.id)}
                          className="size-4 accent-primary"
                        />
                        {dog.name}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={dateId} className="text-sm font-semibold text-content">
                {t("when")}
              </label>
              <input
                id={dateId}
                type="date"
                required
                value={visitedOn}
                max={maxDay}
                onChange={(event) => {
                  setErrorCode(null);
                  setVisitedOn(event.target.value);
                }}
                className="h-11 rounded-lg border border-border-control bg-surface px-3 text-sm text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {errorCode && (
              <p role="alert" className="text-sm text-danger">
                {t(`errors.${errorCode}`)}
              </p>
            )}

            <DialogFooter>
              <Button type="submit" disabled={isPending} className="h-11 w-full text-base font-semibold">
                {isPending ? t("saving") : t("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
