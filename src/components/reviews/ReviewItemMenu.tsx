"use client";

import { useRef, useState, useTransition } from "react";
import { DropdownMenu } from "radix-ui";
import { useTranslations } from "next-intl";
import { EllipsisVertical, EyeOff, Flag, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import ReportReviewDialog from "@/components/reviews/ReportReviewDialog";
import ReviewDialog from "@/components/reviews/ReviewDialog";
import type { ReviewViewer } from "@/components/reviews/types";
import { clearReview, saveReview } from "@/lib/reviews/actions";
import type { PublicReview } from "@/lib/reviews/queries";

interface ReviewItemMenuProps {
  review: PublicReview;
  placeId: string;
  placeName: string;
  viewer: ReviewViewer | null;
}

type OpenDialog = "edit" | "report" | null;

// 방문 기록 줄 메뉴와 같은 모양.
const menuItemClass =
  "flex h-11 cursor-pointer select-none items-center gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-surface-subtle";

/**
 * 후기 `⋯` 메뉴. 남의 후기 → 신고. 내 후기 → 고치기 · 나만 보기로 돌리기 · 후기 지우기(방문 기록은 남는다).
 * 로그인하지 않았으면 신고를 누를 때 로그인으로 보낸다.
 */
export default function ReviewItemMenu({ review, placeId, placeName, viewer }: ReviewItemMenuProps) {
  const t = useTranslations("places.detail.reviews");
  const redirectToLogin = useLoginRedirect();
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const [session, setSession] = useState(0);
  const [isPending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);

  const myVisit = review.isMine ? viewer?.myVisits.find((visit) => visit.id === review.id) : undefined;

  function openFresh(dialog: Exclude<OpenDialog, null>) {
    if (!viewer) {
      redirectToLogin();
      return;
    }
    setSession((n) => n + 1);
    setOpenDialog(dialog);
  }

  function runMine(action: () => Promise<{ status: string; code?: string }>, doneKey: string) {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.status === "error") {
          if (result.code === "AUTH_REQUIRED") redirectToLogin();
          else toast.error(t(`errors.${result.code === "NOT_FOUND" ? "NOT_FOUND" : "FAILED"}`));
          return;
        }
        toast.success(t(doneKey));
      } catch {
        toast.error(t("errors.FAILED"));
      }
    });
  }

  function makePrivate() {
    runMine(
      () =>
        saveReview({
          target: "visit",
          visitId: review.id,
          tags: review.tags,
          note: review.note ?? "",
          publish: false,
        }),
      "form.madePrivate",
    );
  }

  function deleteReview() {
    runMine(() => clearReview(review.id), "form.cleared");
  }

  function returnFocus(event: Event) {
    event.preventDefault();
    if (triggerRef.current?.isConnected) triggerRef.current.focus();
  }

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            ref={triggerRef}
            type="button"
            disabled={isPending}
            aria-label={t("menu.label", { nickname: review.nickname })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-content-muted outline-none transition-colors hover:bg-surface-subtle hover:text-content focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <EllipsisVertical size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="z-dropdown min-w-[10rem] rounded-lg border border-border bg-surface p-1 shadow-lg"
          >
            {review.isMine ? (
              <>
                {myVisit && (
                  <DropdownMenu.Item className={`${menuItemClass} text-content`} onSelect={() => openFresh("edit")}>
                    <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
                    {t("menu.edit")}
                  </DropdownMenu.Item>
                )}
                <DropdownMenu.Item className={`${menuItemClass} text-content`} onSelect={makePrivate}>
                  <EyeOff size={16} strokeWidth={1.5} aria-hidden="true" />
                  {t("menu.makePrivate")}
                </DropdownMenu.Item>
                <DropdownMenu.Item className={`${menuItemClass} text-danger`} onSelect={deleteReview}>
                  <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                  {t("menu.delete")}
                </DropdownMenu.Item>
              </>
            ) : (
              <DropdownMenu.Item className={`${menuItemClass} text-danger`} onSelect={() => openFresh("report")}>
                <Flag size={16} strokeWidth={1.5} aria-hidden="true" />
                {t("menu.report")}
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      {viewer && myVisit && (
        <ReviewDialog
          key={`edit-${session}`}
          open={openDialog === "edit"}
          onOpenChange={(open) => !open && setOpenDialog(null)}
          onCloseAutoFocus={returnFocus}
          placeId={placeId}
          placeName={placeName}
          target={{ kind: "visit", visit: myVisit }}
          viewer={viewer}
        />
      )}
      {!review.isMine && (
        <ReportReviewDialog
          key={`report-${session}`}
          visitId={review.id}
          open={openDialog === "report"}
          onOpenChange={(open) => !open && setOpenDialog(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
    </>
  );
}
