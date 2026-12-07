"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";

interface NicknameFieldProps {
  /** 지금 닉네임. 없으면 입력 칸을 바로 보인다. */
  current: string | null;
  value: string;
  onChange: (value: string) => void;
}

/**
 * 후기를 이웃에게 보일 때만 나오는 닉네임 칸(F5·F9). 이미 있으면 `○○(으)로 보여요 · 바꾸기`.
 * 비워 두면 지금 닉네임을 그대로 쓴다.
 */
export default function NicknameField({ current, value, onChange }: NicknameFieldProps) {
  const t = useTranslations("places.detail.reviews.form");
  const inputId = useId();
  const hintId = useId();
  // 공개를 껐다 켜서 다시 마운트돼도 적어 둔 새 닉네임이 가려지지 않게.
  const [isEditing, setIsEditing] = useState(current === null || value !== "");

  if (!isEditing && current !== null) {
    return (
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-content-secondary">
        {t("nicknameCurrent", { nickname: current })}
        <button
          type="button"
          onClick={() => setIsEditing(true)}
          className="inline-flex min-h-11 items-center rounded-md font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("changeNickname")}
        </button>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-content">
        {t("nickname")}
      </label>
      <input
        id={inputId}
        type="text"
        value={value}
        placeholder={current ?? undefined}
        maxLength={12}
        autoComplete="nickname"
        aria-describedby={hintId}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 rounded-lg border border-border-control bg-surface px-3 text-sm text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <p id={hintId} className="text-xs text-content-muted">
        {t("nicknameHint")}
      </p>
    </div>
  );
}
