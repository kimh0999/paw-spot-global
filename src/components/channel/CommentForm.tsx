"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { ChannelViewer } from "@/components/channel/types";
import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import NicknameField from "@/components/reviews/NicknameField";
import { Button } from "@/components/ui/button";
import { createComment } from "@/lib/channel/actions";
import { MAX_COMMENT_BODY } from "@/lib/channel/constants";

interface CommentFormProps {
  postId: string;
  viewer: ChannelViewer | null;
}

/** 댓글 입력(설계 §4-2). 비로그인은 `로그인하고 댓글 달기`. 닉네임이 없으면 같이 정한다. */
export default function CommentForm({ postId, viewer }: CommentFormProps) {
  const t = useTranslations("channel");
  const redirectToLogin = useLoginRedirect();
  const bodyId = useId();
  const counterId = useId();
  const [body, setBody] = useState("");
  const [nickname, setNickname] = useState("");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!viewer) {
    return (
      <Button type="button" variant="outline" onClick={redirectToLogin} className="h-11 w-full">
        {t("comments.loginToComment")}
      </Button>
    );
  }

  function submitComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (body.trim() === "") {
      setErrorCode("BODY_EMPTY");
      return;
    }
    setErrorCode(null);
    startTransition(async () => {
      try {
        const result = await createComment({ postId, body, nickname: nickname || undefined });
        if (result.status === "created") {
          toast.success(t("comments.posted"));
          setBody("");
          setNickname("");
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
    <form onSubmit={submitComment} className="space-y-3">
      {/* 보내는 중에는 입력을 잠근다 — 그사이 고친 내용이 성공 후 비우기에 날아가지 않게. */}
      <fieldset disabled={isPending} className="min-w-0 space-y-3">
        <label htmlFor={bodyId} className="sr-only">
          {t("comments.label")}
        </label>
        <textarea
          id={bodyId}
          value={body}
          maxLength={MAX_COMMENT_BODY}
          rows={3}
          placeholder={t("comments.placeholder")}
          aria-describedby={counterId}
          onChange={(event) => {
            setErrorCode(null);
            setBody(event.target.value);
          }}
          className="w-full resize-y rounded-lg border border-border-control bg-surface px-3 py-2 text-base text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p id={counterId} className="text-right text-xs text-content-muted">
          {t("comments.counter", { count: body.length })}
        </p>
        {viewer.nickname === null && (
          <NicknameField
            current={null}
            value={nickname}
            onChange={(value) => {
              setErrorCode(null);
              setNickname(value);
            }}
          />
        )}
      </fieldset>
      {errorCode && (
        <p role="alert" className="text-sm text-danger">
          {t(`errors.${errorCode}`)}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" variant="outline" disabled={isPending} className="h-11 px-5">
          {isPending ? t("comments.submitting") : t("comments.submit")}
        </Button>
      </div>
    </form>
  );
}
