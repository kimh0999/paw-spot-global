"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import PlaceCorrectionDialog from "@/components/places/PlaceCorrectionDialog";
import VisitFields from "@/components/places/VisitFields";
import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import NicknameField from "@/components/reviews/NicknameField";
import ReviewTagPicker from "@/components/reviews/ReviewTagPicker";
import type { ReviewTarget, ReviewViewer } from "@/components/reviews/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { todayInServiceZone } from "@/lib/dates/service-day";
import { saveReview, type SaveReviewResult } from "@/lib/reviews/actions";
import type { MyPlaceVisit } from "@/lib/reviews/queries";
import { MAX_REVIEW_NOTE, type ReviewTag } from "@/lib/reviews/validation";

interface ReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  placeId: string;
  placeName: string;
  target: ReviewTarget;
  viewer: ReviewViewer;
}

type ErrorCode = Extract<SaveReviewResult, { status: "error" }>["code"] | "FAILED";

interface ReviewDraft {
  tags: ReviewTag[];
  note: string;
  publish: boolean;
}

/** 그 날 기록에 이미 후기가 있으면 그 내용으로, 없으면 빈 후기(공개 켬)로 채운다. */
function draftFrom(visit: MyPlaceVisit | undefined): ReviewDraft {
  const hasReview = visit !== undefined && (visit.tags.length > 0 || visit.note !== null);
  if (!hasReview) return { tags: [], note: "", publish: true };
  return { tags: visit.tags, note: visit.note ?? "", publish: visit.published };
}

/** 서버가 준 오늘과 기기 오늘 중 늦은 날 — 방문 기록 남기기와 같은 규칙. */
function openDay(serverToday: string): string {
  const clientToday = todayInServiceZone(new Date());
  return clientToday > serverToday ? clientToday : serverToday;
}

/**
 * 후기 남기기·고치기(설계서 §3-2). 열 때마다 새로 마운트한다(부모가 `key`를 바꾼다).
 * `new`는 방문 기록과 같은 날짜·반려견 칸을 먼저 묻고, 같은 날 기록이 있으면 그 기록에 붙인다.
 */
export default function ReviewDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  placeId,
  placeName,
  target,
  viewer,
}: ReviewDialogProps) {
  const t = useTranslations("places.detail.reviews");
  const redirectToLogin = useLoginRedirect();
  const noteId = useId();
  const counterId = useId();

  const [maxDay] = useState(() => openDay(viewer.today));
  const [visitedOn, setVisitedOn] = useState(maxDay);
  const sameDayVisit = viewer.myVisits.find((visit) => visit.visitedOn === visitedOn);
  // 한 마리뿐이면 그 반려견과 간 것으로 먼저 골라 둔다(방문 기록 남기기와 같다).
  const [dogIds, setDogIds] = useState<string[]>(
    () => sameDayVisit?.dogIds ?? (viewer.dogs.length === 1 ? [viewer.dogs[0].id] : []),
  );
  const [draft, setDraft] = useState<ReviewDraft>(() =>
    draftFrom(target.kind === "visit" ? target.visit : sameDayVisit),
  );
  const [nickname, setNickname] = useState("");
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [isPending, startTransition] = useTransition();

  const editedVisit = target.kind === "visit" ? target.visit : sameDayVisit;
  const isHidden = editedVisit?.hidden ?? false;
  const hasExistingReview =
    editedVisit !== undefined && (editedVisit.tags.length > 0 || editedVisit.note !== null);
  // 이번 달 화면은 후기 없는 기록으로도 연다 — 제목은 후기가 실제로 있는지로 정한다.
  const isEditing = hasExistingReview;

  function changeDate(value: string) {
    setErrorCode(null);
    setVisitedOn(value);
    // 날짜를 바꾸면 그 날 기록 기준으로 다시 채운다 — 다른 날 후기를 모르고 덮어쓰지 않게.
    const visit = viewer.myVisits.find((item) => item.visitedOn === value);
    setDraft(draftFrom(visit));
    if (visit) setDogIds(visit.dogIds);
  }

  function toggleDog(dogId: string) {
    setErrorCode(null);
    setDogIds((prev) => (prev.includes(dogId) ? prev.filter((id) => id !== dogId) : [...prev, dogId]));
  }

  function updateDraft(patch: Partial<ReviewDraft>) {
    setErrorCode(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.tags.length === 0 && draft.note.trim() === "") {
      setErrorCode("EMPTY_REVIEW");
      return;
    }
    const content = { ...draft, nickname: draft.publish ? nickname : undefined };
    const payload =
      target.kind === "visit"
        ? { target: "visit" as const, visitId: target.visit.id, ...content }
        : { target: "new" as const, placeId, visitedOn, dogIds, ...content };
    setErrorCode(null);
    startTransition(async () => {
      try {
        const result = await saveReview(payload);
        if (result.status === "saved") {
          toast.success(t(result.published ? "form.savedPublic" : "form.savedPrivate"));
          onOpenChange(false);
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

  // 저장 중에는 닫지 않는다 — 닫고 다시 연 새 창을 이전 저장이 닫아 버리지 않게.
  function changeOpen(next: boolean) {
    if (!next && isPending) return;
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t(isEditing ? "form.editTitle" : "form.title")}</DialogTitle>
          <DialogDescription>{placeName}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submitReview} className="space-y-5">
          {isHidden && (
            <p className="rounded-lg bg-surface-subtle px-3 py-2 text-sm text-content-secondary">
              {t("form.hiddenNotice")}
            </p>
          )}

          {target.kind === "new" && (
            <VisitFields
              dogs={viewer.dogs}
              selectedDogIds={dogIds}
              onToggleDog={toggleDog}
              visitedOn={visitedOn}
              onVisitedOnChange={changeDate}
              maxDay={maxDay}
            />
          )}

          <ReviewTagPicker selected={draft.tags} onChange={(tags) => updateDraft({ tags })} />

          <div className="flex flex-col gap-1.5">
            <label htmlFor={noteId} className="text-sm font-semibold text-content">
              {t("form.note")}
            </label>
            <textarea
              id={noteId}
              value={draft.note}
              maxLength={MAX_REVIEW_NOTE}
              rows={3}
              placeholder={t("form.notePlaceholder")}
              aria-describedby={counterId}
              onChange={(event) => updateDraft({ note: event.target.value })}
              className="resize-none rounded-lg border border-border-control bg-surface px-3 py-2 text-sm text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <p id={counterId} className="self-end text-xs text-content-muted">
              {t("form.counter", { count: draft.note.length })}
            </p>
          </div>

          <label className="flex min-h-11 cursor-pointer items-start gap-2 text-sm text-content">
            <input
              type="checkbox"
              checked={draft.publish}
              onChange={(event) => updateDraft({ publish: event.target.checked })}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              <span className="font-semibold">{t("form.publish")}</span>
              <span className="block text-xs text-content-muted">{t("form.publishHint")}</span>
            </span>
          </label>

          {draft.publish && (
            <NicknameField
              current={viewer.nickname}
              value={nickname}
              onChange={(value) => {
                setErrorCode(null);
                setNickname(value);
              }}
            />
          )}

          <p className="flex flex-wrap items-center gap-x-1 text-sm text-content-secondary">
            {t("form.correction")}
            <PlaceCorrectionDialog placeId={placeId} />
          </p>

          {errorCode && (
            <p role="alert" className="text-sm text-danger">
              {t(`errors.${errorCode}`)}
            </p>
          )}

          <DialogFooter>
            <Button type="submit" disabled={isPending} className="h-11 w-full text-base font-semibold">
              {isPending ? t("form.saving") : t("form.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
