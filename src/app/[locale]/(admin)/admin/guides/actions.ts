"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";

import { redirect } from "@/i18n/navigation";
import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import { createDogGuide, GuideSaveBlockedError, updateDogGuide } from "@/lib/guides/save-guide";
import { dogGuideInputSchema, type DogGuideInput } from "@/lib/guides/validation";
import type { DogGuideFormState } from "./form-state";

/**
 * 안내 글 등록·수정 서버 액션. 레이아웃 가드는 액션 호출을 막지 않으므로 여기서도 권한을 확인한다.
 */

function parsePayload(formData: FormData): unknown {
  const raw = formData.get("payload");
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

async function runSave(
  formData: FormData,
  save: (input: DogGuideInput) => Promise<string>,
): Promise<DogGuideFormState> {
  try {
    await requireAdminAction();
  } catch (error) {
    if (error instanceof AdminAuthorizationError) {
      return { status: "error", message: error.message === "AUTH_REQUIRED" ? "authRequired" : "forbidden" };
    }
    throw error;
  }

  const parsed = dogGuideInputSchema.safeParse(parsePayload(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "invalidInput",
      issues: parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
    };
  }

  try {
    const guideId = await save(parsed.data);
    revalidatePath("/[locale]/(admin)/admin/guides", "page");
    revalidatePath("/[locale]/(admin)/admin/guides/[id]/edit", "page");
    revalidatePath("/[locale]/(detail)/guides/[id]", "page");
    return { status: "success", guideId };
  } catch (error) {
    if (error instanceof GuideSaveBlockedError) {
      return { status: "error", message: "saveBlocked", issues: error.blockers };
    }
    console.error("[admin/guides] 저장 실패", error);
    return { status: "error", message: "saveFailed" };
  }
}

export async function createDogGuideAction(
  _prev: DogGuideFormState,
  formData: FormData,
): Promise<DogGuideFormState> {
  const result = await runSave(formData, (input) => createDogGuide(input));
  // 등록 화면에 남으면 다시 눌렀을 때 같은 글이 또 생긴다. 저장한 글의 수정 화면으로 옮긴다.
  // redirect는 던지는 방식이라 try 밖에서 부른다.
  if (result.status === "success") {
    redirect({ href: `/admin/guides/${result.guideId}/edit?saved=1`, locale: await getLocale() });
  }
  return result;
}

export async function updateDogGuideAction(
  _prev: DogGuideFormState,
  formData: FormData,
): Promise<DogGuideFormState> {
  const id = formData.get("id");
  if (typeof id !== "string" || !id) return { status: "error", message: "invalidInput" };
  return runSave(formData, async (input) => {
    await updateDogGuide(id, input);
    return id;
  });
}
