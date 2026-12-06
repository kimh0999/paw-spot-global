import { z } from "zod";

import { DOG_SIZES } from "@/lib/constants";
import { isServiceDate, todayInServiceZone } from "@/lib/dates/service-day";
import { EARLIEST_DOG_DATE } from "@/lib/dogs/constants";
import { BREED_CODE_OTHER, isDogBreedCode } from "@/lib/dogs/breeds";

const optionalTrimmed = z
  .string()
  .nullish()
  .transform((value) => {
    const trimmed = value?.trim() ?? "";
    return trimmed === "" ? null : trimmed;
  });

/** 날짜 칸 하나가 받을 수 있는 값인가: 실제 날짜, 1990-01-01 ~ 한국 기준 오늘. */
function isAcceptableDogDate(value: string): boolean {
  return (
    isServiceDate(value) &&
    value >= EARLIEST_DOG_DATE &&
    value <= todayInServiceZone(new Date())
  );
}

/**
 * 견종은 code만 저장한다. `other`일 때만 사용자가 쓴 원문을 breedCustom에 남기고,
 * 그 밖의 code에서는 breedCustom을 null로 정규화해 두 값이 어긋나지 않게 한다.
 */
export const dogInputSchema = z
  .object({
    name: z.string().trim().min(1).max(30),
    size: z.enum(DOG_SIZES),
    breedCode: optionalTrimmed,
    breedCustom: optionalTrimmed,
    /** `YYYY-MM-DD`. 둘 다 선택 — 빈 값은 null. */
    birthDate: optionalTrimmed,
    adoptedAt: optionalTrimmed,
  })
  .superRefine((data, ctx) => {
    for (const field of ["birthDate", "adoptedAt"] as const) {
      const value = data[field];
      if (value !== null && !isAcceptableDogDate(value)) {
        ctx.addIssue({ code: "custom", path: [field], message: "invalid_date" });
      }
    }
    // 문자열 비교로 충분하다 — 같은 `YYYY-MM-DD` 형식이다.
    // 순서는 두 날짜가 모두 받을 수 있는 값일 때만 본다 — 잘못된 생일 때문에 멀쩡한 입양일에 오류가 붙지 않게.
    const { birthDate, adoptedAt } = data;
    const bothAcceptable =
      birthDate !== null &&
      adoptedAt !== null &&
      isAcceptableDogDate(birthDate) &&
      isAcceptableDogDate(adoptedAt);
    if (bothAcceptable && adoptedAt < birthDate) {
      ctx.addIssue({ code: "custom", path: ["adoptedAt"], message: "dates_order" });
    }

    if (data.breedCode !== null && !isDogBreedCode(data.breedCode)) {
      ctx.addIssue({
        code: "custom",
        path: ["breedCode"],
        message: "unknown_breed_code",
      });
      return;
    }

    if (data.breedCode === BREED_CODE_OTHER) {
      const custom = data.breedCustom ?? "";
      if (custom.length < 1 || custom.length > 50) {
        ctx.addIssue({
          code: "custom",
          path: ["breedCustom"],
          message: "breed_custom_required",
        });
      }
    }
  })
  .transform((data) => ({
    name: data.name,
    size: data.size,
    breedCode: data.breedCode,
    breedCustom: data.breedCode === BREED_CODE_OTHER ? data.breedCustom : null,
    birthDate: data.birthDate,
    adoptedAt: data.adoptedAt,
  }));

export type DogInput = z.infer<typeof dogInputSchema>;
