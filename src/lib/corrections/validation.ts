import { z } from "zod";

/**
 * `장소 정보 수정 제안`에서 고를 수 있는 값. 화면 선택지와 DB CHECK
 * (`PlaceCorrection_offered_values`: 각 항목 `UNKNOWN`만 거부)가 같은 범위를 말한다.
 * 설계서 `docs/02-design/반려견-성장-기록.design.md` §3-2·§3-4.
 */
export const CORRECTION_OPTIONS = {
  indoor: ["ALLOWED", "PARTIAL_AREA", "OUTDOOR_ONLY", "NOT_ALLOWED"],
  maxDogSize: ["SMALL", "MEDIUM", "LARGE"],
  carrierStrollerPolicy: ["NOT_REQUIRED", "REQUIRED_INDOOR", "REQUIRED_ALWAYS"],
} as const;

export type CorrectionItem = keyof typeof CORRECTION_OPTIONS;
export const CORRECTION_ITEMS = Object.keys(CORRECTION_OPTIONS) as CorrectionItem[];

/** 같은 사용자가 같은 장소에 다시 제안할 수 있기까지의 시간. */
export const CORRECTION_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const correctionInputSchema = z.object({
  placeId: z.string().trim().min(1).max(64),
  indoor: z.enum(CORRECTION_OPTIONS.indoor).nullish(),
  maxDogSize: z.enum(CORRECTION_OPTIONS.maxDogSize).nullish(),
  carrierStrollerPolicy: z.enum(CORRECTION_OPTIONS.carrierStrollerPolicy).nullish(),
});

export interface CorrectionInput {
  placeId: string;
  indoor: (typeof CORRECTION_OPTIONS.indoor)[number] | null;
  maxDogSize: (typeof CORRECTION_OPTIONS.maxDogSize)[number] | null;
  carrierStrollerPolicy: (typeof CORRECTION_OPTIONS.carrierStrollerPolicy)[number] | null;
}

export type CorrectionInputError = "INVALID_INPUT" | "NOTHING_SELECTED";

/** 고르지 않은 항목은 null이다. "그대로였다"는 뜻이 아니라 판단하지 않은 것이다. */
export function parseCorrectionInput(
  raw: unknown,
): { ok: true; data: CorrectionInput } | { ok: false; code: CorrectionInputError } {
  const parsed = correctionInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };

  const data: CorrectionInput = {
    placeId: parsed.data.placeId,
    indoor: parsed.data.indoor ?? null,
    maxDogSize: parsed.data.maxDogSize ?? null,
    carrierStrollerPolicy: parsed.data.carrierStrollerPolicy ?? null,
  };
  if (CORRECTION_ITEMS.every((item) => data[item] === null)) {
    return { ok: false, code: "NOTHING_SELECTED" };
  }
  return { ok: true, data };
}
