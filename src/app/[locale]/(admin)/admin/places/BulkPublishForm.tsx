"use client";

import { createContext, startTransition, useActionState, useContext, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PUBLISH_CHECKBOX_NAME } from "@/lib/places/bulk-publish";

import { publishPlaces, type PublishPlacesState } from "./actions";

interface SelectionContextValue {
  selected: ReadonlySet<string>;
  toggle: (placeId: string) => void;
}

const SelectionContext = createContext<SelectionContextValue | null>(null);

/**
 * 초안 한 곳의 체크박스. 넓은 화면 표와 좁은 화면 카드가 같은 장소를 두 번 그리므로,
 * 체크 상태를 칸마다 두지 않고 `BulkPublishForm`의 선택 하나를 같이 본다 —
 * 표에서 고른 뒤 화면이 좁아져도 카드에 같은 상태가 보이고, 카드에서 끄면 숨은 표 칸도 꺼진다.
 */
export function DraftCheckbox({ placeId, label }: { placeId: string; label: string }) {
  const selection = useContext(SelectionContext);
  if (!selection) throw new Error("DraftCheckbox는 BulkPublishForm 안에서만 쓴다");
  return (
    <input
      type="checkbox"
      checked={selection.selected.has(placeId)}
      onChange={() => selection.toggle(placeId)}
      className="size-5"
      aria-label={label}
    />
  );
}

/** 목록 전체를 감싸 초안 선택을 모으고 `선택한 N곳 공개`를 보낸다. 선택은 장소 id 하나로 센다. */
export default function BulkPublishForm({ children }: { children: ReactNode }) {
  const t = useTranslations("admin.places.bulkPublish");
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [state, formAction, isPublishing] = useActionState<PublishPlacesState, FormData>(async (prev, formData) => {
    const result = await publishPlaces(prev, formData);
    // 공개된 곳은 목록에서 초안이 아니게 되고, 막힌 곳은 고쳐서 다시 고르게 한다 — 선택을 비운다.
    if (result.status === "done") setSelected(new Set());
    return result;
  }, { status: "idle" });

  // `<form action>`으로 보내면 끝난 뒤 React가 폼 칸을 비워 선택 상태와 화면 체크가 어긋난다.
  // 보낼 값은 DOM이 아니라 선택 상태로 만든다.
  function publishSelected() {
    const formData = new FormData();
    for (const placeId of selected) formData.append(PUBLISH_CHECKBOX_NAME, placeId);
    startTransition(() => formAction(formData));
  }

  function toggle(placeId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(placeId)) next.delete(placeId);
      else next.add(placeId);
      return next;
    });
  }

  return (
    <SelectionContext.Provider value={{ selected, toggle }}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={publishSelected} disabled={selected.size === 0 || isPublishing} className="min-h-11">
            {isPublishing && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {t("submit", { count: selected.size })}
          </Button>
          <p className="text-sm text-content-secondary">{t("help")}</p>
        </div>
        <PublishResult state={state} />
        {children}
      </div>
    </SelectionContext.Provider>
  );
}

function PublishResult({ state }: { state: PublishPlacesState }) {
  const t = useTranslations("admin.places.bulkPublish");
  if (state.status === "idle") return null;
  if (state.status === "forbidden" || state.status === "tooMany") {
    return (
      <p role="alert" className="text-sm text-danger">
        {state.status === "forbidden" ? t("forbidden") : t("tooMany", { max: state.max })}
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
