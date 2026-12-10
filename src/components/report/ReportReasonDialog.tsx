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
import { REVIEW_REPORT_REASONS, type ReviewReportReasonValue } from "@/lib/reviews/validation";

/** 신고 액션의 결과. 오류 코드 문구는 `{namespace}.errors.{code}`에 있어야 한다. */
export type ReportSubmitResult = { status: "reported" } | { status: "error"; code: string };

interface ReportReasonDialogProps {
  /** 문구 이름공간. title·description·reason·reasons.*·cancel·confirm·sending·done·errors.* 를 둔다. */
  namespace: string;
  /** 제목 문구 키. 한 이름공간에 대상별 제목을 둘 때(글·댓글). 기본 `title`. */
  titleKey?: string;
  onSubmit: (reason: ReviewReportReasonValue) => Promise<ReportSubmitResult>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/**
 * 신고 사유를 골라 보내는 창. 이웃 후기와 동네 이야기 글·댓글이 같이 쓴다(사유 타입도 같다).
 * 신고해도 바로 숨겨지지 않는다 — 관리자가 판단한다(후기 F7).
 */
export default function ReportReasonDialog({
  namespace,
  titleKey = "title",
  onSubmit,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: ReportReasonDialogProps) {
  const t = useTranslations(namespace);
  const redirectToLogin = useLoginRedirect();
  const [reason, setReason] = useState<ReviewReportReasonValue | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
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
        const result = await onSubmit(reason);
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
          <DialogTitle>{t(titleKey)}</DialogTitle>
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
