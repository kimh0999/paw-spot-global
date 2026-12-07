"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import VisitFields from "@/components/places/VisitFields";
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
import { todayInServiceZone, toDateColumn } from "@/lib/dates/service-day";
import { updateVisit } from "@/lib/visits/actions";
import type { VisitEditContext, VisitRowData } from "@/components/dogs/monthly/types";

interface EditVisitDialogProps {
  visit: VisitRowData;
  editContext: VisitEditContext;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 고친 결과 이 줄이 지금 화면(이 반려견·이 달)에서 빠질 때. */
  onRemovedFromView: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

type ErrorCode = "NOT_FOUND" | "INVALID_INPUT" | "INVALID_DATE" | "NO_DOGS" | "DUPLICATE_DATE" | "FAILED";

/**
 * 방문 기록의 날짜·함께 간 반려견 고치기(설계서 §10-A). 장소는 고치지 않는다.
 * 여는 쪽이 `key`를 바꿔 다시 마운트하므로, 열 때마다 현재 값으로 채워진다.
 */
export default function EditVisitDialog({
  visit,
  editContext,
  open,
  onOpenChange,
  onRemovedFromView,
  onCloseAutoFocus,
}: EditVisitDialogProps) {
  const t = useTranslations("dogs.monthly.edit");
  const locale = useLocale();
  const router = useRouter();
  const redirectToLogin = useLoginRedirect();
  const { dogs, currentDog, month, today } = editContext;

  // 지금 내 반려견만 고른 상태로 연다. 지워진 반려견 id는 버린다.
  const [selectedDogIds, setSelectedDogIds] = useState(() =>
    visit.dogIds.filter((id) => dogs.some((dog) => dog.id === id)),
  );
  const [visitedOn, setVisitedOn] = useState(visit.visitedOn);
  // 남기기와 같다: 서버가 준 오늘과 기기 오늘 중 늦은 날(서버가 최종 판단).
  const [maxDay] = useState(() => {
    const clientToday = todayInServiceZone(new Date());
    return clientToday > today ? clientToday : today;
  });
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggleDog(dogId: string) {
    setErrorCode(null);
    setSelectedDogIds((prev) => (prev.includes(dogId) ? prev.filter((id) => id !== dogId) : [...prev, dogId]));
  }

  /** 고친 값이 이 화면에서 빠지게 하는가. 빠지면 토스트로 어디로 갔는지 알린다. */
  function describeSaved(): { message: string; leavesView: boolean } {
    if (!selectedDogIds.includes(currentDog.id)) {
      return { message: t("doneRemovedDog", { name: currentDog.name }), leavesView: true };
    }
    if (visitedOn.slice(0, 7) !== month) {
      const monthLabel = new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", timeZone: "UTC" }).format(
        toDateColumn(visitedOn),
      );
      return { message: t("doneMovedMonth", { month: monthLabel }), leavesView: true };
    }
    return { message: t("done"), leavesView: false };
  }

  function submitEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // E11 — 서버도 같은 검사를 한다. 버튼을 막지 않고 이유를 보여 준다.
    if (selectedDogIds.length === 0) {
      setErrorCode("NO_DOGS");
      return;
    }
    setErrorCode(null);
    startTransition(async () => {
      try {
        const result = await updateVisit({ visitId: visit.id, visitedOn, dogIds: selectedDogIds });
        if (result.status === "updated") {
          const saved = describeSaved();
          toast.success(saved.message);
          if (saved.leavesView) onRemovedFromView();
          onOpenChange(false);
          router.refresh();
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
    <Dialog open={open} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{visit.placeName}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submitEdit} className="space-y-5">
          <VisitFields
            dogs={dogs}
            selectedDogIds={selectedDogIds}
            onToggleDog={toggleDog}
            visitedOn={visitedOn}
            onVisitedOnChange={(value) => {
              setErrorCode(null);
              setVisitedOn(value);
            }}
            maxDay={maxDay}
          />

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
  );
}
