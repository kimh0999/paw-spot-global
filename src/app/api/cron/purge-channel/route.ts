import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";

import { purgeExpiredChannelContent } from "@/lib/channel/purge";
import { SUPPORTED_LOCALES } from "@/lib/constants";

/**
 * 지운 동네 이야기 글·댓글의 매일 자동 파기(C7b, `vercel.json` crons).
 * Vercel Cron은 `Authorization: Bearer ${CRON_SECRET}`을 보낸다. 비밀값이 없거나 다르면 아무것도 하지 않는다.
 * 스위치(CHANNEL_ENABLED)와 상관없이 돈다 — 꺼져 있어도 지운 글이 남아 있으면 기한을 지켜야 한다.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }

  const purged = await purgeExpiredChannelContent(new Date());
  for (const locale of SUPPORTED_LOCALES) revalidatePath(`/${locale}/admin/channel`);
  return Response.json(purged);
}
