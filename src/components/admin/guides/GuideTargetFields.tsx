"use client";

import type { DogSize } from "@prisma/client";

import { BREED_GROUPS, type BreedGroup } from "@/lib/guides/breed-groups";
import type { GuideTargetValues } from "./dog-guide-form-values";
import { BREED_GROUP_LABELS, DOG_SIZE_LABELS } from "./guide-admin-labels";

interface GuideTargetFieldsProps {
  values: GuideTargetValues;
  regions: { id: string; label: string }[];
  onChange: (patch: Partial<GuideTargetValues>) => void;
}

const SIZES: DogSize[] = ["SMALL", "MEDIUM", "LARGE"];
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const inputClass = "w-28 rounded border border-border-control px-3 py-2 text-sm";

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** 대상 조건(계획 §4). 비운 조건은 "모두"이고, 채운 조건끼리는 모두 맞아야 한다. */
export default function GuideTargetFields({ values, regions, onChange }: GuideTargetFieldsProps) {
  return (
    <section className="flex flex-col gap-4 rounded border p-4">
      <div>
        <h2 className="text-sm font-semibold">대상 조건</h2>
        <p className="text-xs text-content-muted">
          비운 조건은 &ldquo;모두&rdquo;입니다. 채운 조건은 모두 맞아야 보입니다. 견종·생일이 없는 반려견에게는 그 조건이 있는 글이 보이지 않습니다.
        </p>
      </div>

      <CheckboxGroup legend="크기">
        {SIZES.map((size) => (
          <Checkbox
            key={size}
            label={DOG_SIZE_LABELS[size]}
            checked={values.sizes.includes(size)}
            onToggle={() => onChange({ sizes: toggle(values.sizes, size) })}
          />
        ))}
      </CheckboxGroup>

      <CheckboxGroup legend="견종 묶음">
        {(Object.keys(BREED_GROUPS) as BreedGroup[]).map((group) => (
          <Checkbox
            key={group}
            label={BREED_GROUP_LABELS[group]}
            checked={values.breedGroups.includes(group)}
            onToggle={() => onChange({ breedGroups: toggle(values.breedGroups, group) })}
          />
        ))}
      </CheckboxGroup>

      <fieldset className="flex flex-wrap items-end gap-3 text-sm">
        <legend className="mb-1">나이 (개월, [이상, 미만))</legend>
        <label className="flex flex-col gap-1">
          이상
          <input
            type="number"
            min={0}
            className={inputClass}
            value={values.ageFromMonths}
            onChange={(e) => onChange({ ageFromMonths: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          미만
          <input
            type="number"
            min={1}
            className={inputClass}
            value={values.ageUnderMonths}
            onChange={(e) => onChange({ ageUnderMonths: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          생일 전후 (일, 1~60)
          <input
            type="number"
            min={1}
            max={60}
            className={inputClass}
            value={values.birthdayWindowDays}
            onChange={(e) => onChange({ birthdayWindowDays: e.target.value })}
          />
        </label>
      </fieldset>

      <CheckboxGroup legend="지역">
        {regions.map((region) => (
          <Checkbox
            key={region.id}
            label={region.label}
            checked={values.regionIds.includes(region.id)}
            onToggle={() => onChange({ regionIds: toggle(values.regionIds, region.id) })}
          />
        ))}
      </CheckboxGroup>

      <CheckboxGroup legend="월">
        {MONTHS.map((month) => (
          <Checkbox
            key={month}
            label={`${month}월`}
            checked={values.months.includes(month)}
            onToggle={() => onChange({ months: toggle(values.months, month) })}
          />
        ))}
      </CheckboxGroup>
    </section>
  );
}

function CheckboxGroup({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">{children}</div>
    </fieldset>
  );
}

function Checkbox({ label, checked, onToggle }: { label: string; checked: boolean; onToggle: () => void }) {
  return (
    <label className="flex items-center gap-1.5">
      <input type="checkbox" checked={checked} onChange={onToggle} />
      {label}
    </label>
  );
}
