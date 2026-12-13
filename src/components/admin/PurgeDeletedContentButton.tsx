"use client";

import { useState, useTransition } from "react";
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
import { purgeDeletedContent } from "@/lib/channel/actions";

interface PurgeDeletedContentButtonProps {
  posts: number;
  comments: number;
}

/**
 * 지운 지 30일이 지난 글·댓글을 실제로 지운다(C7b). 되돌릴 수 없으므로 확인 창을 거친다.
 * 개인정보처리방침의 보존 기간을 지키는 경로다 — 켜기 전 확인표 항목.
 * `comments`에는 파기하는 글에 딸려 함께 지워지는 댓글도 들어 있다(`countPurgeable`).
 */
export default function PurgeDeletedContentButton({ posts, comments }: PurgeDeletedContentButtonProps) {
  const t = useTranslations("admin.channel");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const hasPurgeable = posts + comments > 0;

  function confirmPurge() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await purgeDeletedContent();
        if (result.status === "purged") {
          toast.success(t("purge.done", { posts: result.posts, comments: result.comments }));
          setOpen(false);
          return;
        }
        setError(t(`errors.${result.code}`));
      } catch {
        setError(t("errors.FAILED"));
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        disabled={!hasPurgeable}
        onClick={() => setOpen(true)}
        className="h-11 bg-danger px-4 hover:bg-danger hover:opacity-90"
      >
        {t("purge.button")}
      </Button>
      <Dialog open={open} onOpenChange={(next) => (isPending ? undefined : setOpen(next))}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("purge.confirmTitle")}</DialogTitle>
            <DialogDescription>{t("purge.confirmBody", { posts, comments })}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <DialogFooter className="flex-row gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isPending} className="h-11 flex-1">
                {t("purge.cancel")}
              </Button>
            </DialogClose>
            <Button
              type="button"
              disabled={isPending}
              onClick={confirmPurge}
              className="h-11 flex-1 bg-danger hover:bg-danger hover:opacity-90"
            >
              {isPending ? t("working") : t("purge.button")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
