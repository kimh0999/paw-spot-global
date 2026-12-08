"use client";

import { useActionState, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PUBLISH_CHECKBOX_NAME } from "@/lib/places/bulk-publish";

import { publishPlaces, type PublishPlacesState } from "./actions";

function countCheckedPlaces(form: HTMLFormElement): number {
  const checked = form.querySelectorAll<HTMLInputElement>(`input[name="${PUBLISH_CHECKBOX_NAME}"]:checked`);
  // 표와 카드가 같은 장소를 두 번 그린다 — id로 센다.
  return new Set(Array.from(checked, (input) => input.value)).size;
}

/** 목록 전체를 감싸 초안 체크박스를 모으고 `선택한 N곳 공개`를 보낸다. */
export default function BulkPublishForm({ children }: { children: ReactNode }) {
  const t = useTranslations("admin.places.bulkPublish");
  const [selectedCount, setSelectedCount] = useState(0);
  const [state, formAction, isPublishing] = useActionState<PublishPlacesState, FormData>(async (prev, formData) => {
    const result = await publishPlaces(prev, formData);
    // 액션이 끝나면 React가 폼 칸을 비운다 — 센 값도 같이 비운다.
    setSelectedCount(0);
    return result;
  }, { status: "idle" });

  return (
    <form action={formAction} onChange={(event: FormEvent<HTMLFormElement>) => setSelectedCount(countCheckedPlaces(event.currentTarget))} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={selectedCount === 0 || isPublishing} className="min-h-11">
          {isPublishing && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {t("submit", { count: selectedCount })}
        </Button>
        <p className="text-sm text-content-secondary">{t("help")}</p>
      </div>
      <PublishResult state={state} />
      {children}
    </form>
  );
}

function PublishResult({ state }: { state: PublishPlacesState }) {
  const t = useTranslations("admin.places.bulkPublish");
  if (state.status === "idle") return null;
  if (state.status === "forbidden") {
    return (
      <p role="alert" className="text-sm text-danger">
        {t("forbidden")}
      </p>
    );
  }
  return (
    <div role="status" className="space-y-1 rounded-lg border border-border bg-surface p-3 text-sm">
      <p className="font-medium text-content">{t("published", { count: state.published })}</p>
      {state.blocked.map((place) => (
        <p key={place.id} className="text-danger">
          {place.nameKr}: {place.reasons.map((reason) => t(`reason.${reason}`)).join(", ")}
        </p>
      ))}
    </div>
  );
}
