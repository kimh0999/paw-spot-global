import { after, type NextRequest } from "next/server";

import {
  ANON_ID_COOKIE,
  anonIdCookieHeader,
  parseClientEvent,
  shouldSkipRequest,
  validAnonId,
} from "@/lib/analytics/events";
import { analyticsEnabled, writeEvent } from "@/lib/analytics/server";

const MAX_BODY_BYTES = 1024;

/**
 * 브라우저 행동 기록(docs/01-plan/측정-기반.plan.md §4). 허용 모양이 아니어도 늘 204 —
 * 보내는 쪽은 결과를 기다리지 않는다.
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

  // 보통은 proxy가 첫 화면에서 이미 심었다. 없을 때만(쿠키를 막 지운 경우 등) 여기서 심는다.
  if (!existing) {
    noContent.headers.append("Set-Cookie", anonIdCookieHeader(anonId, request.nextUrl.protocol === "https:"));
  }
  return noContent;
}
