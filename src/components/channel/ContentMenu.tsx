"use client";

import { useRef, useState } from "react";
import { DropdownMenu } from "radix-ui";
import { useTranslations } from "next-intl";
import { EllipsisVertical, Flag, Pencil, Trash2 } from "lucide-react";

import DeleteContentDialog from "@/components/channel/DeleteContentDialog";
import PostDialog from "@/components/channel/PostDialog";
import type { ChannelViewer } from "@/components/channel/types";
import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import ReportReasonDialog from "@/components/report/ReportReasonDialog";
import { reportComment, reportPost } from "@/lib/channel/actions";
import type { FeedPost } from "@/lib/channel/queries";

type MenuTarget =
  | { kind: "post"; post: FeedPost; leaveAfterDelete?: boolean }
  | { kind: "comment"; id: string; nickname: string; isMine: boolean };

interface ContentMenuProps {
  target: MenuTarget;
  viewer: ChannelViewer | null;
  /** 글 고치기 창의 설명줄. */
  description: string;
}

type OpenDialog = "edit" | "delete" | "report" | null;

// 후기 메뉴와 같은 모양.
const menuItemClass =
  "flex h-11 cursor-pointer select-none items-center gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-surface-subtle";

/**
 * 글·댓글 `⋯` 메뉴(설계 §4-5). 남의 것 → 신고. 내 글 → 고치기 · 지우기(숨긴 글은 지우기만). 내 댓글 → 지우기(K2).
 * 로그인하지 않았으면 신고를 누를 때 로그인으로 보낸다.
 */
export default function ContentMenu({ target, viewer, description }: ContentMenuProps) {
  const t = useTranslations("channel");
  const redirectToLogin = useLoginRedirect();
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const [session, setSession] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const id = target.kind === "post" ? target.post.id : target.id;
  const nickname = target.kind === "post" ? target.post.nickname : target.nickname;
  const isMine = target.kind === "post" ? target.post.isMine : target.isMine;
  const canEdit = target.kind === "post" && target.post.isMine && !target.post.hiddenByAdmin;

  function openFresh(dialog: Exclude<OpenDialog, null>) {
    if (!viewer) {
      redirectToLogin();
      return;
    }
    setSession((n) => n + 1);
    setOpenDialog(dialog);
  }

  function closeDialog(open: boolean) {
    if (!open) setOpenDialog(null);
  }

  function returnFocus(event: Event) {
    event.preventDefault();
    if (triggerRef.current?.isConnected) triggerRef.current.focus();
  }

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            ref={triggerRef}
            type="button"
            aria-label={t(target.kind === "post" ? "menu.postLabel" : "menu.commentLabel", { nickname })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-content-muted outline-none transition-colors hover:bg-surface-subtle hover:text-content focus-visible:ring-2 focus-visible:ring-ring"
          >
            <EllipsisVertical size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="z-dropdown min-w-[10rem] rounded-lg border border-border bg-surface p-1 shadow-lg"
          >
            {isMine ? (
              <>
                {canEdit && (
                  <DropdownMenu.Item className={`${menuItemClass} text-content`} onSelect={() => openFresh("edit")}>
                    <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
                    {t("menu.edit")}
                  </DropdownMenu.Item>
                )}
                <DropdownMenu.Item className={`${menuItemClass} text-danger`} onSelect={() => openFresh("delete")}>
                  <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                  {t("menu.delete")}
                </DropdownMenu.Item>
              </>
            ) : (
              <DropdownMenu.Item className={`${menuItemClass} text-danger`} onSelect={() => openFresh("report")}>
                <Flag size={16} strokeWidth={1.5} aria-hidden="true" />
                {t("menu.report")}
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      {viewer && canEdit && target.kind === "post" && (
        <PostDialog
          key={`edit-${session}`}
          open={openDialog === "edit"}
          onOpenChange={closeDialog}
          onCloseAutoFocus={returnFocus}
          description={description}
          viewer={viewer}
          post={target.post}
        />
      )}
      {viewer && isMine && (
        <DeleteContentDialog
          key={`delete-${session}`}
          target={{ kind: target.kind, id }}
          leaveAfterDelete={target.kind === "post" && target.leaveAfterDelete}
          open={openDialog === "delete"}
          onOpenChange={closeDialog}
          onCloseAutoFocus={returnFocus}
        />
      )}
      {!isMine && (
        <ReportReasonDialog
          key={`report-${session}`}
          namespace="channel.report"
          titleKey={target.kind === "post" ? "postTitle" : "commentTitle"}
          onSubmit={(reason) =>
            target.kind === "post" ? reportPost({ targetId: id, reason }) : reportComment({ targetId: id, reason })
          }
          open={openDialog === "report"}
          onOpenChange={closeDialog}
          onCloseAutoFocus={returnFocus}
        />
      )}
    </>
  );
}
