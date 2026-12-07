"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  dismissReviewReports,
  hideReview,
  unhideReview,
  type ModerateReviewResult,
} from "@/lib/reviews/actions";

interface ReviewModerationButtonsProps {
  visitId: string;
  /** `reported` = 숨기기 · 문제 없음, `hidden` = 다시 보이기. */
  kind: "reported" | "hidden";
}

type Action = "hide" | "dismiss" | "unhide";

const ACTIONS: Record<Action, { run: (visitId: string) => Promise<ModerateReviewResult>; done: string }> = {
  hide: { run: hideReview, done: "hiddenDone" },
  dismiss: { run: dismissReviewReports, done: "dismissDone" },
  unhide: { run: unhideReview, done: "unhideDone" },
};

/** 관리자 후기 화면의 행 버튼. 표 안 행 버튼이라 40px 예외(DESIGN §6 Admin). */
export default function ReviewModerationButtons({ visitId, kind }: ReviewModerationButtonsProps) {
  const t = useTranslations("admin.reviews");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: Action) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await ACTIONS[action].run(visitId);
        if (result.status === "done") {
          toast.success(t(ACTIONS[action].done));
          return;
        }
        setError(t(`errors.${result.code}`));
      } catch {
        setError(t("errors.FAILED"));
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {kind === "reported" ? (
          <>
            <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => run("dismiss")}>
              {t("dismiss")}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => run("hide")}
              className="bg-danger hover:bg-danger hover:opacity-90"
            >
              {isPending ? t("working") : t("hide")}
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="outline" disabled={isPending} onClick={() => run("unhide")}>
            {isPending ? t("working") : t("unhide")}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
