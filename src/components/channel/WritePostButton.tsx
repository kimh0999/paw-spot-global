"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { PenLine } from "lucide-react";

import PostDialog from "@/components/channel/PostDialog";
import type { ChannelViewer } from "@/components/channel/types";
import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import { Button } from "@/components/ui/button";

interface WritePostButtonProps {
  viewer: ChannelViewer | null;
  description: string;
}

/** 피드의 `글쓰기` — 이 화면의 채움 버튼 하나(DESIGN §3.5). 비로그인은 보던 화면으로 돌아오는 로그인. */
export default function WritePostButton({ viewer, description }: WritePostButtonProps) {
  const t = useTranslations("channel");
  const redirectToLogin = useLoginRedirect();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function openDialog() {
    if (!viewer) {
      redirectToLogin();
      return;
    }
    setSession((n) => n + 1);
    setOpen(true);
  }

  return (
    <>
      <Button ref={triggerRef} type="button" onClick={openDialog} className="h-11 gap-1.5 px-4 text-sm font-semibold">
        <PenLine size={16} strokeWidth={1.75} aria-hidden="true" />
        {t("write")}
      </Button>
      {viewer && (
        <PostDialog
          key={session}
          open={open}
          onOpenChange={setOpen}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
          description={description}
          viewer={viewer}
        />
      )}
    </>
  );
}
