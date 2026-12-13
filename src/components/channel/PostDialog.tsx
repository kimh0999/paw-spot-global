"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import ChoiceChips from "@/components/channel/ChoiceChips";
import FindCardFields from "@/components/channel/FindCardFields";
import PlacePicker from "@/components/channel/PlacePicker";
import type { ChannelViewer } from "@/components/channel/types";
import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import NicknameField from "@/components/reviews/NicknameField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createPost, updatePost } from "@/lib/channel/actions";
import { MAX_POST_BODY, POST_KINDS, type PostKindValue } from "@/lib/channel/constants";
import type { ChannelPlace, FeedPost } from "@/lib/channel/queries";
import type { FindCard } from "@/lib/channel/validation";

interface PostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  /** 화면 설명줄(지역 이야기 제목). */
  description: string;
  viewer: ChannelViewer;
  /** 고칠 글. 없으면 새 글. */
  post?: FeedPost;
}

const NO_KIND = "" as const;

/**
 * 글쓰기·고치기(설계 §4-3). 열 때마다 새로 마운트한다(부모가 `key`를 바꾼다).
 * 카드 칸은 질문일 때만. 다른 종류로 바꾸면 카드를 비워 보낸다(카드는 질문 글에만 — 서버·DB도 막는다).
 */
export default function PostDialog({ open, onOpenChange, onCloseAutoFocus, description, viewer, post }: PostDialogProps) {
  const t = useTranslations("channel");
  const redirectToLogin = useLoginRedirect();
  const bodyId = useId();
  const counterId = useId();
  const [kind, setKind] = useState<PostKindValue | typeof NO_KIND>(post?.kind ?? NO_KIND);
  const [body, setBody] = useState(post?.body ?? "");
  const [card, setCard] = useState<FindCard>(post?.findCard ?? {});
  const [place, setPlace] = useState<ChannelPlace | null>(post?.place ?? null);
  const [nickname, setNickname] = useState("");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isEditing = post !== undefined;

  function clearError() {
    setErrorCode(null);
  }

  function submitPost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind === NO_KIND) {
      setErrorCode("KIND_REQUIRED");
      return;
    }
    if (body.trim() === "") {
      setErrorCode("BODY_EMPTY");
      return;
    }
    const placeId = place?.id ?? null;
    // 고칠 때 장소를 건드리지 않았으면 보내지 않는다 — 비공개가 돼 화면에 안 보이는 연결을 지우지 않게.
    const placeUnchanged = isEditing && placeId === (post.place?.id ?? null);
    const content = { kind, body, findCard: kind === "QUESTION" ? card : null, placeId: placeUnchanged ? undefined : placeId };
    setErrorCode(null);
    startTransition(async () => {
      try {
        const result = isEditing
          ? await updatePost({ ...content, postId: post.id })
          : await createPost({ ...content, nickname: nickname || undefined });
        if (result.status !== "error") {
          toast.success(t(isEditing ? "form.saved" : "form.posted"));
          onOpenChange(false);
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

  // 보내는 중에는 닫지 않는다 — 닫고 다시 연 새 창을 이전 요청이 닫아 버리지 않게.
  function changeOpen(next: boolean) {
    if (!next && isPending) return;
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-lg" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t(isEditing ? "form.editTitle" : "form.title")}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submitPost} className="space-y-5">
          <ChoiceChips
            legend={t("form.kind")}
            options={POST_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))}
            value={kind}
            onChange={(next) => {
              clearError();
              setKind(next);
            }}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor={bodyId} className="text-sm font-semibold text-content">
              {t("form.body")}
            </label>
            <textarea
              id={bodyId}
              value={body}
              maxLength={MAX_POST_BODY}
              rows={5}
              placeholder={t("form.bodyPlaceholder")}
              aria-describedby={counterId}
              onChange={(event) => {
                clearError();
                setBody(event.target.value);
              }}
              className="resize-y rounded-lg border border-border-control bg-surface px-3 py-2 text-base text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <p id={counterId} className="self-end text-xs text-content-muted">
              {t("form.counter", { count: body.length })}
            </p>
          </div>

          {kind === "QUESTION" && <FindCardFields value={card} onChange={setCard} />}

          <PlacePicker
            value={place}
            onChange={(next) => {
              clearError();
              setPlace(next);
            }}
          />

          {!isEditing && (
            <NicknameField
              current={viewer.nickname}
              value={nickname}
              onChange={(value) => {
                clearError();
                setNickname(value);
              }}
            />
          )}

          {errorCode && (
            <p role="alert" className="text-sm text-danger">
              {t(`errors.${errorCode}`)}
            </p>
          )}

          <DialogFooter>
            <Button type="submit" disabled={isPending} className="h-11 w-full text-base font-semibold">
              {isPending ? t("form.saving") : t(isEditing ? "form.save" : "form.post")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
