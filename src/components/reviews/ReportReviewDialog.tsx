"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { reportReview, type ReportReviewResult } from "@/lib/reviews/actions";
import { REVIEW_REPORT_REASONS, type ReviewReportReasonValue } from "@/lib/reviews/validation";

interface ReportReviewDialogProps {
  visitId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

type ErrorCode = Extract<ReportReviewResult, { status: "error" }>["code"] | "FAILED";

/** 후기 신고(설계서 §3-5). 신고해도 바로 숨겨지지 않는다 — 관리자가 판단한다(F7). */
export default function ReportReviewDialog({ visitId, open, onOpenChange, onCloseAutoFocus }: ReportReviewDialogProps) {
  const t = useTranslations("places.detail.reviews.report");
  const redirectToLogin = useLoginRedirect();
  const [reason, setReason] = useState<ReviewReportReasonValue | null>(null);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [isPending, startTransition] = useTransition();

  function submitReport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason === null) {
      setErrorCode("INVALID_INPUT");
      return;
    }
    setErrorCode(null);
    startTransition(async () => {
      try {
        const result = await reportReview({ visitId, reason });
        if (result.status === "reported") {
          toast.success(t("done"));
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

  // 보내는 중에는 닫지 않는다 — 닫고 다시 연 새 창을 이전 신고이 닫아 버리지 않게.
  function changeOpen(next: boolean) {
    if (!next && isPending) return;
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-sm" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submitReport} className="space-y-4">
          <fieldset>
            <legend className="sr-only">{t("reason")}</legend>
            <ul className="space-y-1">
              {REVIEW_REPORT_REASONS.map((value) => (
                <li key={value}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-content hover:bg-surface-subtle">
                    <input
                      type="radio"
                      name="report-reason"
                      value={value}
                      checked={reason === value}
                      onChange={() => {
                        setErrorCode(null);
                        setReason(value);
                      }}
                      className="size-4 accent-primary"
                    />
                    {t(`reasons.${value}`)}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          {errorCode && (
            <p role="alert" className="text-sm text-danger">
              {t(`errors.${errorCode}`)}
            </p>
          )}

          <DialogFooter className="flex-row gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isPending} className="h-11 flex-1">
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button
              type="submit"
              disabled={isPending}
              className="h-11 flex-1 bg-danger hover:bg-danger hover:opacity-90"
            >
              {isPending ? t("sending") : t("confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
