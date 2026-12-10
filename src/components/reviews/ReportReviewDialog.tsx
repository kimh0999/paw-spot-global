"use client";

import ReportReasonDialog from "@/components/report/ReportReasonDialog";
import { reportReview } from "@/lib/reviews/actions";

interface ReportReviewDialogProps {
  visitId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/** 후기 신고(설계서 §3-5). 신고해도 바로 숨겨지지 않는다 — 관리자가 판단한다(F7). */
export default function ReportReviewDialog({ visitId, open, onOpenChange, onCloseAutoFocus }: ReportReviewDialogProps) {
  return (
    <ReportReasonDialog
      namespace="places.detail.reviews.report"
      onSubmit={(reason) => reportReview({ visitId, reason })}
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  );
}
