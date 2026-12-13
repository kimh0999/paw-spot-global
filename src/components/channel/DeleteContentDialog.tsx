"use client";

import { useTransition } from "react";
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
import { useRouter } from "@/i18n/navigation";
import { deleteComment, deletePost } from "@/lib/channel/actions";

interface DeleteContentDialogProps {
  target: { kind: "post" | "comment"; id: string };
  /** 글 상세에서 글을 지우면 피드로 돌아간다(지운 글 주소는 404가 된다). */
  leaveAfterDelete?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}

/** 지우기 확인(설계 §4-5). 화면에서 사라지고 DB에는 지운 시각만 남는다 — 30일 뒤 파기. */
export default function DeleteContentDialog({
  target,
  leaveAfterDelete = false,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: DeleteContentDialogProps) {
  const t = useTranslations("channel");
  const router = useRouter();
  const redirectToLogin = useLoginRedirect();
  const [isPending, startTransition] = useTransition();

  function confirmDelete() {
    startTransition(async () => {
      try {
        const result = target.kind === "post" ? await deletePost(target.id) : await deleteComment(target.id);
        if (result.status === "deleted") {
          toast.success(t("delete.done"));
          onOpenChange(false);
          // replace — 뒤로 가기로 지운 글(404)에 돌아가지 않게.
          if (leaveAfterDelete) router.replace("/channel");
          return;
        }
        if (result.code === "AUTH_REQUIRED") redirectToLogin();
        else toast.error(t(`errors.${result.code}`));
      } catch {
        toast.error(t("errors.FAILED"));
      }
    });
  }

  function changeOpen(next: boolean) {
    if (!next && isPending) return;
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-sm" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t(target.kind === "post" ? "delete.postTitle" : "delete.commentTitle")}</DialogTitle>
          <DialogDescription>{t(target.kind === "post" ? "delete.postBody" : "delete.commentBody")}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-row gap-2">
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isPending} className="h-11 flex-1">
              {t("delete.cancel")}
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={isPending}
            onClick={confirmDelete}
            className="h-11 flex-1 bg-danger hover:bg-danger hover:opacity-90"
          >
            {isPending ? t("delete.working") : t("delete.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
