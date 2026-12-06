"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { markCorrectionRechecked } from "@/lib/corrections/actions";

interface MarkCorrectionDoneButtonProps {
  correctionId: string;
}

/** 수정 제안을 확인 완료로 표시한다. 장소 조건은 장소 편집에서 따로 고친다. */
export default function MarkCorrectionDoneButton({ correctionId }: MarkCorrectionDoneButtonProps) {
  const t = useTranslations("admin.corrections");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function markDone() {
    startTransition(async () => {
      try {
        const result = await markCorrectionRechecked(correctionId);
        if (result.status === "done") {
          toast.success(t("done"));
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
      <Button type="button" size="sm" onClick={markDone} disabled={isPending}>
        {isPending ? t("marking") : t("markDone")}
      </Button>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
