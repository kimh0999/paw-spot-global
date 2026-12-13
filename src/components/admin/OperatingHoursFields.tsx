"use client";

import { useState } from "react";

import { DAY_KEYS, type DayKey, type OperatingHours } from "@/lib/places/operating-hours";

const DAY_LABELS: Record<DayKey, string> = {
  mon: "월", tue: "화", wed: "수", thu: "목", fri: "금", sat: "토", sun: "일",
};

type DayDraft = { open: string; close: string };
type HoursDraft = Record<DayKey, DayDraft>;

interface OperatingHoursFieldsProps {
  initialHours?: OperatingHours | null;
  error?: string;
  onChange: () => void;
}

function toDraft(hours: OperatingHours | null | undefined): HoursDraft {
  return Object.fromEntries(
    DAY_KEYS.map((day) => [day, { open: hours?.[day]?.open ?? "", close: hours?.[day]?.close ?? "" }]),
  ) as HoursDraft;
}

function isBlank(day: DayDraft): boolean {
  return day.open === "" && day.close === "";
}

/**
 * 요일별 운영시간 입력 (결정 D-04). 비운 요일은 휴무로 저장되므로,
 * 일부만 채운 상태에서는 휴무로 나갈 요일을 미리 보여 준다.
 */
export function OperatingHoursFields({ initialHours, error, onChange }: OperatingHoursFieldsProps) {
  const [draft, setDraft] = useState<HoursDraft>(() => toDraft(initialHours));

  const blankDays = DAY_KEYS.filter((day) => isBlank(draft[day]));
  const isPartiallyFilled = blankDays.length > 0 && blankDays.length < DAY_KEYS.length;
  const canCopyMonday = !isBlank(draft.mon);

  function updateDay(day: DayKey, field: keyof DayDraft, value: string) {
    setDraft((prev) => ({ ...prev, [day]: { ...prev[day], [field]: value } }));
    onChange();
  }

  function copyMondayToAllDays() {
    setDraft((prev) =>
      Object.fromEntries(DAY_KEYS.map((day) => [day, { ...prev.mon }])) as HoursDraft,
    );
    onChange();
  }

  return (
    <fieldset className="flex flex-col gap-2 rounded border p-3">
      <legend className="px-1 text-sm font-medium">운영시간</legend>
      <p className="text-xs text-muted-foreground">
        비워 두면 그 요일은 휴무로 저장됩니다. 전부 비우면 &quot;미입력&quot;입니다.
        자정을 넘겨 영업하면 종료를 23:59로 두고 아래 메모에 실제 마감을 적으세요.
      </p>
      <div>
        <button
          type="button"
          onClick={copyMondayToAllDays}
          disabled={!canCopyMonday}
          className="rounded border px-2 py-1 text-xs disabled:opacity-50"
        >
          월요일 시간을 모든 요일에 복사
        </button>
      </div>
      {DAY_KEYS.map((day) => (
        <div key={day} className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-sm text-muted-foreground">{DAY_LABELS[day]}</span>
          <input
            name={`hours.${day}.open`}
            type="time"
            value={draft[day].open}
            aria-label={`${DAY_LABELS[day]} 시작`}
            className="rounded border px-2 py-1.5 text-sm"
            onChange={(e) => updateDay(day, "open", e.target.value)}
          />
          <span className="text-sm text-muted-foreground">–</span>
          <input
            name={`hours.${day}.close`}
            type="time"
            value={draft[day].close}
            aria-label={`${DAY_LABELS[day]} 종료`}
            className="rounded border px-2 py-1.5 text-sm"
            onChange={(e) => updateDay(day, "close", e.target.value)}
          />
        </div>
      ))}
      {isPartiallyFilled && (
        <p role="status" className="text-sm text-destructive">
          {blankDays.map((day) => DAY_LABELS[day]).join(", ")}요일은 사용자 화면에
          &quot;휴무&quot;로 표시됩니다. 영업일이면 시간을 채우세요.
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}
