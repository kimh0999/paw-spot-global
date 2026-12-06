"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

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
import { deleteVisit } from "@/lib/visits/actions";

interface DeleteVisitButtonProps {
  visitId: string;
  placeName: string;
  /** 같은 기록에 함께 연결된 다른 반려견. 있으면 그 화면에서도 사라진다고 알린다(E9). */
  otherDogNames: string[];
}

/** 방문 기록 한 건 삭제 — 확인을 거친다. 지우면 도장은 다음 렌더에서 다시 계산된다. */
export default function DeleteVisitButton({ visitId, placeName, otherDogNames }: DeleteVisitButtonProps) {
  const t = useTranslations("dogs.monthly.delete");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);

  function confirmDelete() {
    startTransition(async () => {
      try {
        const result = await deleteVisit(visitId);
        if (result.status === "deleted") {
          toast.success(t("done"));
          setOpen(false);
          router.refresh();
          return;
        }
        toast.error(t(`errors.${result.code}`));
      } catch {
        toast.error(t("errors.FAILED"));
      }
    });
  }

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={t("buttonLabel", { place: placeName })}
        className="h-11 px-2 text-content-secondary"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        {t("button")}
      </Button>

      <Dialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
        <DialogContent
          className="sm:max-w-sm"
          onCloseAutoFocus={(event) => {
            // 지워지면 버튼도 사라진다. 남아 있을 때만 초점을 돌려준다.
            if (!triggerRef.current?.isConnected) return;
            event.preventDefault();
            triggerRef.current.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>
              {placeName}
              {otherDogNames.length > 0 && (
                <>
                  <br />
                  {t("alsoOthers", { names: otherDogNames.join(", ") })}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isPending} className="h-11 flex-1">
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button type="button" onClick={confirmDelete} disabled={isPending} className="h-11 flex-1 bg-danger hover:bg-danger hover:opacity-90">
              {isPending ? t("deleting") : t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
