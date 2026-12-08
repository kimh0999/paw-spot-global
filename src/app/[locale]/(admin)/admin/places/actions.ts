"use server";

import { revalidatePath } from "next/cache";

import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import { SUPPORTED_LOCALES } from "@/lib/constants";
import { prisma } from "@/lib/db/prisma";
import { PUBLISH_CHECKBOX_NAME, publishBlockReasons, type PublishBlockReason } from "@/lib/places/bulk-publish";
import { imageAttributionSelect } from "@/lib/places/queries";

/** 한 번에 공개할 수 있는 수. 엑셀 한 파일(50곳)보다 넉넉하게. */
const MAX_PUBLISH_IDS = 100;

export type PublishPlacesState =
  | { status: "idle" }
  | { status: "forbidden" }
  | { status: "tooMany"; max: number }
  | { status: "done"; published: number; blocked: { id: string; nameKr: string; reasons: PublishBlockReason[] }[] };

/** 고른 초안을 공개한다. 장소마다 공개 조건을 보고, 막힌 곳은 이유와 함께 초안으로 남긴다. */
export async function publishPlaces(_prev: PublishPlacesState, formData: FormData): Promise<PublishPlacesState> {
  try {
    await requireAdminAction();
  } catch (error) {
    if (error instanceof AdminAuthorizationError) return { status: "forbidden" };
    throw error;
  }

  // 넓은 화면 표와 좁은 화면 카드가 같은 이름의 칸을 가진다 — 겹친 id는 하나로 본다.
  const ids = [...new Set(formData.getAll(PUBLISH_CHECKBOX_NAME).filter((value): value is string => typeof value === "string"))];
  // 넘친 만큼 조용히 빠지지 않게 요청 전체를 돌려보낸다.
  if (ids.length > MAX_PUBLISH_IDS) return { status: "tooMany", max: MAX_PUBLISH_IDS };
  const places = await prisma.place.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      nameKr: true,
      visibility: true,
      regionId: true,
      thumbnailUrl: true,
      imageAttribution: { select: imageAttributionSelect },
      _count: { select: { verifications: true } },
    },
  });

  const publishable: string[] = [];
  const blocked: { id: string; nameKr: string; reasons: PublishBlockReason[] }[] = [];
  for (const place of places) {
    const reasons = publishBlockReasons({
      visibility: String(place.visibility),
      regionId: place.regionId,
      verificationCount: place._count.verifications,
      thumbnailUrl: place.thumbnailUrl,
      imageAttribution: place.imageAttribution ? { ...place.imageAttribution, licenseType: String(place.imageAttribution.licenseType) } : null,
    });
    if (reasons.length === 0) publishable.push(place.id);
    else blocked.push({ id: place.id, nameKr: place.nameKr, reasons });
  }

  // 검사와 쓰기 사이에 다른 관리자가 숨겼을 수 있다 — 아직 초안인 곳만 바꾼다.
  const { count } =
    publishable.length > 0
      ? await prisma.place.updateMany({
          where: { id: { in: publishable }, visibility: "DRAFT" },
          data: { visibility: "VISIBLE" },
        })
      : { count: 0 };

  if (count > 0) {
    for (const locale of SUPPORTED_LOCALES) {
      revalidatePath(`/${locale}`);
      revalidatePath(`/${locale}/admin/places`);
      revalidatePath(`/${locale}/places`);
      for (const id of publishable) revalidatePath(`/${locale}/places/${id}`);
    }
  }
  return { status: "done", published: count, blocked };
}
