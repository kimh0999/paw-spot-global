"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { GuideCategory, GuideLink } from "@prisma/client";

import { Link } from "@/i18n/navigation";
import { GUIDE_CATEGORIES, GUIDE_LINKS } from "@/lib/guides/validation";
import { DOG_GUIDE_FORM_INITIAL, type DogGuideFormState } from "@/app/[locale]/(admin)/admin/guides/form-state";
import { toGuidePayload, type DogGuideFormValues } from "./dog-guide-form-values";
import {
  GUIDE_CATEGORY_LABELS,
  GUIDE_FORM_ERROR_MESSAGES,
  GUIDE_LINK_LABELS,
  describeGuideIssue,
} from "./guide-admin-labels";
import GuideSourcesField from "./GuideSourcesField";
import GuideTargetFields from "./GuideTargetFields";

interface DogGuideFormProps {
  initial: DogGuideFormValues;
  regions: { id: string; label: string }[];
  action: (prev: DogGuideFormState, formData: FormData) => Promise<DogGuideFormState>;
  submitLabel: string;
}

const labelClass = "flex flex-col gap-1 text-sm";
const inputClass = "rounded border border-border-control px-3 py-2 text-sm";

/**
 * 안내 글 작성·수정 폼(계획 §4). 공개 조건(출처·확인한 날)은 서버가 판단하고, 막히면 이유를 보인다.
 */
export default function DogGuideForm({ initial, regions, action, submitLabel }: DogGuideFormProps) {
  const [state, formAction] = useActionState(action, DOG_GUIDE_FORM_INITIAL);
  const [values, setValues] = useState(initial);
  // 결과는 그 결과를 낸 값 그대로일 때만 보인다. 저장 뒤 칸을 고치면 "저장했습니다"·지난 오류가 사라진다.
  const [submittedPayload, setSubmittedPayload] = useState<string | null>(null);
  const payload = toGuidePayload(values);
  const isResultCurrent = submittedPayload === payload;

  function patch(next: Partial<DogGuideFormValues>) {
    setValues((prev) => ({ ...prev, ...next }));
  }

  return (
    <form action={formAction} onSubmit={() => setSubmittedPayload(payload)} className="flex flex-col gap-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="payload" value={payload} />

      <section className="flex flex-col gap-3 rounded border p-4">
        <h2 className="text-sm font-semibold">글</h2>
        <label className={labelClass}>
          분류 *
          <select
            className={inputClass}
            value={values.category}
            onChange={(e) => patch({ category: e.target.value as GuideCategory })}
          >
            {GUIDE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {GUIDE_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          제목 (한국어) *
          <input className={inputClass} value={values.titleKo} onChange={(e) => patch({ titleKo: e.target.value })} required />
        </label>
        <label className={labelClass}>
          본문 (한국어) *
          <textarea className={`${inputClass} min-h-40`} value={values.bodyKo} onChange={(e) => patch({ bodyKo: e.target.value })} required />
          <span className="text-xs text-content-muted">
            법 조문은 단정하지 말고, 건강 글은 증상 판단·약 용량을 쓰지 않습니다(계획 §6 V1·V4).
          </span>
        </label>
        <label className={labelClass}>
          제목 (영어, 선택)
          <input className={inputClass} value={values.titleEn} onChange={(e) => patch({ titleEn: e.target.value })} />
        </label>
        <label className={labelClass}>
          본문 (영어, 선택)
          <textarea className={`${inputClass} min-h-24`} value={values.bodyEn} onChange={(e) => patch({ bodyEn: e.target.value })} />
          <span className="text-xs text-content-muted">제목과 본문을 함께 넣거나 둘 다 비웁니다. 비우면 한국어 원문이 보입니다.</span>
        </label>
      </section>

      <section className="flex flex-col gap-3 rounded border p-4">
        <h2 className="text-sm font-semibold">출처와 기간</h2>
        <GuideSourcesField sources={values.sources} onChange={(sources) => patch({ sources })} />
        <label className={labelClass}>
          출처를 확인한 날 (공개하려면 필수)
          <input type="date" className={inputClass} value={values.checkedAt} onChange={(e) => patch({ checkedAt: e.target.value })} />
          <span className="text-xs text-content-muted">180일이 지나면 재확인 필요로 표시되고, 365일이 지나면 이용자에게 숨겨집니다.</span>
        </label>
        <div className="flex flex-wrap gap-3">
          <label className={labelClass}>
            보이기 시작 (선택)
            <input type="date" className={inputClass} value={values.showFrom} onChange={(e) => patch({ showFrom: e.target.value })} />
          </label>
          <label className={labelClass}>
            보이기 끝 (선택, 그날 포함)
            <input type="date" className={inputClass} value={values.showUntil} onChange={(e) => patch({ showUntil: e.target.value })} />
          </label>
        </div>
      </section>

      <GuideTargetFields values={values} regions={regions} onChange={patch} />

      <section className="flex flex-col gap-3 rounded border p-4">
        <h2 className="text-sm font-semibold">관련 이동</h2>
        <label className={labelClass}>
          이동할 곳
          <select className={inputClass} value={values.link} onChange={(e) => patch({ link: e.target.value as GuideLink })}>
            {GUIDE_LINKS.map((link) => (
              <option key={link} value={link}>
                {GUIDE_LINK_LABELS[link]}
              </option>
            ))}
          </select>
        </label>
        {values.link === "PLACES" && (
          <label className={labelClass}>
            장소 목록 조건 (예: size=large)
            <input className={inputClass} value={values.linkQuery} onChange={(e) => patch({ linkQuery: e.target.value })} />
            <span className="text-xs text-content-muted">목록 공유 링크와 같은 키만 남고 나머지는 저장할 때 버려집니다.</span>
          </label>
        )}
      </section>

      <label className={labelClass}>
        상태
        <select className={inputClass} value={values.status} onChange={(e) => patch({ status: e.target.value as DogGuideFormValues["status"] })}>
          <option value="DRAFT">초안</option>
          <option value="PUBLISHED">공개</option>
        </select>
      </label>

      {isResultCurrent && <FormResult state={state} />}
      <SubmitButton label={submitLabel} />
    </form>
  );
}

function FormResult({ state }: { state: DogGuideFormState }) {
  if (state.status === "success") {
    return (
      <p role="status" className="text-sm text-content">
        저장했습니다. <Link href="/admin/guides" className="underline">목록으로</Link>
      </p>
    );
  }
  if (state.status !== "error") return null;
  return (
    <div role="alert" className="rounded border border-destructive p-3 text-sm text-destructive">
      <p>{GUIDE_FORM_ERROR_MESSAGES[state.message] ?? state.message}</p>
      {state.issues && state.issues.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-xs">
          {state.issues.map((issue) => (
            <li key={issue}>{describeGuideIssue(issue)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** `useFormStatus`는 form의 자식에서만 읽힌다. */
function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-11 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60"
    >
      {pending ? "저장 중…" : label}
    </button>
  );
}
