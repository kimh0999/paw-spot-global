"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { toast } from "sonner";

import CorrectionValueOptions from "@/components/places/CorrectionValueOptions";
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
import { submitCorrection } from "@/lib/corrections/actions";
import { CORRECTION_ITEMS, type CorrectionItem } from "@/lib/corrections/validation";

interface PlaceCorrectionDialogProps {
  placeId: string;
}

type ErrorCode =
  | "NOT_FOUND"
  | "INVALID_INPUT"
  | "NOTHING_SELECTED"
  | "ALREADY_SUBMITTED"
  | "FAILED";

/** 고른 항목 → 안내받은 값. 값을 아직 고르지 않았으면 null. */
type CorrectionDraft = Partial<Record<CorrectionItem, string | null>>;

/**
 * `장소 정보 수정 제안` — `반려견 동반 안내` 바로 아래 링크(설계서 §3-2).
 * "어떤 정보가 달랐나요?" → 고른 항목만 안내받은 값을 고른다. 방문 기록을 만들지 않는다.
 */
export default function PlaceCorrectionDialog({ placeId }: PlaceCorrectionDialogProps) {
  const t = useTranslations("places.detail.correction");
  const { status } = useSession();
  const redirectToLogin = useLoginRedirect();

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CorrectionDraft>({});
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [isPending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);

  function handleTriggerClick() {
    // 세션을 읽는 중이면 버튼이 막혀 있다. 보내는 중에 다시 열면 앞 요청이 새 폼을 닫아 버린다.
    if (status === "loading" || isPending) return;
    if (status !== "authenticated") {
      redirectToLogin();
      return;
    }
    setDraft({});
    setErrorCode(null);
    setOpen(true);
  }

  function toggleItem(item: CorrectionItem) {
    setErrorCode(null);
    setDraft((prev) => {
      const next = { ...prev };
      if (item in next) delete next[item];
      else next[item] = null;
      return next;
    });
  }

  function submitDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // 후기 창 안에서 열릴 때 제출이 React 트리를 따라 바깥 후기 폼까지 올라가지 않게.
    event.stopPropagation();
    setErrorCode(null);
    const chosen = Object.entries(draft) as [CorrectionItem, string | null][];
    const isIncomplete = chosen.length === 0 || chosen.some(([, value]) => value === null);
    if (isIncomplete) {
      setErrorCode("NOTHING_SELECTED");
      return;
    }

    startTransition(async () => {
      try {
        const result = await submitCorrection({ placeId, ...Object.fromEntries(chosen) });
        if (result.status === "sent") {
          toast.success(t("sent"));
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
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTriggerClick}
        disabled={status === "loading"}
        className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("link")}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        {/* 여는 버튼이 DialogTrigger가 아니라 닫힐 때 초점을 직접 돌려준다. */}
        <DialogContent
          className="max-h-dvh overflow-y-auto sm:max-w-md"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("hint")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={submitDraft} className="space-y-4">
            <fieldset>
              <legend className="text-sm font-semibold text-content">{t("question")}</legend>
              <ul className="mt-2 space-y-3">
                {CORRECTION_ITEMS.map((item) => (
                  <li key={item}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-control px-3 text-sm font-medium text-content has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                      <input
                        type="checkbox"
                        checked={item in draft}
                        onChange={() => toggleItem(item)}
                        className="size-4 accent-primary"
                      />
                      {t(`items.${item}`)}
                    </label>
                    {item in draft && (
                      <CorrectionValueOptions
                        item={item}
                        value={draft[item] ?? null}
                        onChange={(value) => {
                          setErrorCode(null);
                          setDraft((prev) => ({ ...prev, [item]: value }));
                        }}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </fieldset>

            <p className="text-xs text-content-muted">{t("note")}</p>

            {errorCode && (
              <p role="alert" className="text-sm text-danger">
                {t(`errors.${errorCode}`)}
              </p>
            )}

            <DialogFooter>
              <Button type="submit" disabled={isPending} className="h-11 w-full text-base font-semibold">
                {isPending ? t("submitting") : t("submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
