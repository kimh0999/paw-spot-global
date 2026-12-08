import { after, type NextRequest } from "next/server";

import {
  ANON_ID_COOKIE,
  ANON_ID_MAX_AGE_SECONDS,
  parseClientEvent,
  shouldSkipRequest,
  validAnonId,
} from "@/lib/analytics/events";
import { analyticsEnabled, writeEvent } from "@/lib/analytics/server";

const MAX_BODY_BYTES = 1024;

/**
 * 브라우저 행동 기록(docs/01-plan/측정-기반.plan.md §4). 허용 모양이 아니어도 늘 204 —
 * 보내는 쪽은 결과를 기다리지 않는다. 익명 id 쿠키가 없으면 여기서 심는다.
 */
export async function POST(request: NextRequest) {
  const noContent = new Response(null, { status: 204 });
  if (!analyticsEnabled() || shouldSkipRequest(request.headers)) return noContent;

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return noContent;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return noContent;
  }
  const event = parseClientEvent(body);
  if (!event) return noContent;

  const existing = validAnonId(request.cookies.get(ANON_ID_COOKIE)?.value);
  const anonId = existing ?? crypto.randomUUID();
  after(() => writeEvent(event, anonId));

  if (!existing) {
    const secure = request.nextUrl.protocol === "https:" ? "; Secure" : "";
    noContent.headers.append(
      "Set-Cookie",
      `${ANON_ID_COOKIE}=${anonId}; Path=/; Max-Age=${ANON_ID_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax${secure}`,
    );
  }
  return noContent;
}
