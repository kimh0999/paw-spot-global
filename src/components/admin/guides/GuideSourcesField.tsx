"use client";

import { GUIDE_SOURCES_MAX, type GuideSource } from "@/lib/guides/validation";

interface GuideSourcesFieldProps {
  sources: GuideSource[];
  onChange: (sources: GuideSource[]) => void;
}

const inputClass = "rounded border border-border-control px-3 py-2 text-sm";

/** 출처 목록(이름 + 링크). 공식 출처를 먼저 적는다(계획 §4). */
export default function GuideSourcesField({ sources, onChange }: GuideSourcesFieldProps) {
  function update(index: number, patch: Partial<GuideSource>) {
    onChange(sources.map((source, i) => (i === index ? { ...source, ...patch } : source)));
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm">출처 (공개하려면 1개 이상)</legend>
      {sources.map((source, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <input
            aria-label={`출처 ${index + 1} 이름`}
            placeholder="예: 코레일 여객운송약관"
            className={`${inputClass} min-w-0 flex-1`}
            value={source.label}
            onChange={(e) => update(index, { label: e.target.value })}
          />
          <input
            aria-label={`출처 ${index + 1} 링크`}
            placeholder="https://"
            className={`${inputClass} min-w-0 flex-[2]`}
            value={source.url}
            onChange={(e) => update(index, { url: e.target.value })}
          />
          <button
            type="button"
            className="rounded-md border border-border-control px-3 py-1.5 text-sm"
            onClick={() => onChange(sources.filter((_, i) => i !== index))}
          >
            삭제
          </button>
        </div>
      ))}
      {sources.length < GUIDE_SOURCES_MAX && (
        <button
          type="button"
          className="self-start rounded-md border border-border-control px-3 py-1.5 text-sm"
          onClick={() => onChange([...sources, { label: "", url: "" }])}
        >
          출처 추가
        </button>
      )}
    </fieldset>
  );
}
