"use client";

import { useRef, useState } from "react";
import { DropdownMenu } from "radix-ui";
import { useTranslations } from "next-intl";
import { EllipsisVertical, Pencil, Trash2 } from "lucide-react";

import DeleteVisitDialog from "@/components/dogs/monthly/DeleteVisitDialog";
import EditVisitDialog from "@/components/dogs/monthly/EditVisitDialog";
import { VISITS_HEADING_ID } from "@/components/dogs/monthly/ids";
import type { VisitEditContext, VisitRowData } from "@/components/dogs/monthly/types";

interface VisitRowMenuProps {
  visit: VisitRowData;
  editContext: VisitEditContext;
}

type OpenDialog = "edit" | "delete" | null;

// DogCard 메뉴와 같은 모양(E12).
const menuItemClass =
  "flex h-11 cursor-pointer select-none items-center gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-surface-subtle";

/**
 * 기록 줄 `⋯` 메뉴 — 고치기·삭제(설계서 §10-A-1).
 * 대화상자가 닫히면 메뉴 버튼으로 초점을 돌려준다. 줄이 사라지면(삭제·다른 달·이 반려견 뺌) 목록 제목으로 보낸다.
 */
export default function VisitRowMenu({ visit, editContext }: VisitRowMenuProps) {
  const t = useTranslations("dogs.monthly.menu");
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  // 열 때마다 고치기 대화상자를 새로 마운트해 현재 값으로 채운다.
  const [editSession, setEditSession] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const leavesViewRef = useRef(false);

  function openEdit() {
    leavesViewRef.current = false;
    setEditSession((n) => n + 1);
    setOpenDialog("edit");
  }

  function openDelete() {
    leavesViewRef.current = false;
    setOpenDialog("delete");
  }

  function setDialogOpen(open: boolean) {
    if (!open) setOpenDialog(null);
  }

  function markRemovedFromView() {
    leavesViewRef.current = true;
  }

  function returnFocus(event: Event) {
    event.preventDefault();
    if (!leavesViewRef.current && triggerRef.current?.isConnected) {
      triggerRef.current.focus();
      return;
    }
    document.getElementById(VISITS_HEADING_ID)?.focus();
  }

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            ref={triggerRef}
            type="button"
            aria-label={t("label", { place: visit.placeName })}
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
            <DropdownMenu.Item className={`${menuItemClass} text-content`} onSelect={openEdit}>
              <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
              {t("edit")}
            </DropdownMenu.Item>
            <DropdownMenu.Item className={`${menuItemClass} text-danger`} onSelect={openDelete}>
              <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
              {t("delete")}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <EditVisitDialog
        key={editSession}
        visit={visit}
        editContext={editContext}
        open={openDialog === "edit"}
        onOpenChange={setDialogOpen}
        onRemovedFromView={markRemovedFromView}
        onCloseAutoFocus={returnFocus}
      />
      <DeleteVisitDialog
        visitId={visit.id}
        placeName={visit.placeName}
        otherDogNames={visit.otherDogNames}
        open={openDialog === "delete"}
        onOpenChange={setDialogOpen}
        onRemovedFromView={markRemovedFromView}
        onCloseAutoFocus={returnFocus}
      />
    </>
  );
}
