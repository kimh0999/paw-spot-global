"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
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

interface DeleteVisitDialogProps {
  visitId: string;
  placeName: string;
  /** 같은 기록에 함께 연결된 다른 반려견. 있으면 그 화면에서도 사라진다고 알린다(E9). */
  otherDogNames: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 지워져 이 줄이 목록에서 사라질 때. 닫힌 뒤 초점을 어디로 보낼지 여는 쪽이 정한다. */
  onRemovedFromView: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

/** 방문 기록 한 건 삭제 확인. 여는 버튼은 기록 줄 `⋯` 메뉴에 있다(설계서 §10-A-1). */
export default function DeleteVisitDialog({
  visitId,
  placeName,
  otherDogNames,
  open,
  onOpenChange,
  onRemovedFromView,
  onCloseAutoFocus,
}: DeleteVisitDialogProps) {
  const t = useTranslations("dogs.monthly.delete");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function confirmDelete() {
    startTransition(async () => {
      try {
        const result = await deleteVisit(visitId);
        if (result.status === "deleted") {
          toast.success(t("done"));
          onRemovedFromView();
          onOpenChange(false);
          // 도장은 다음 렌더에서 다시 계산된다.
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
    <Dialog open={open} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-sm" onCloseAutoFocus={onCloseAutoFocus}>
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
  );
}
