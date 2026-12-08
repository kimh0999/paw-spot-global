import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("next-intl/middleware", () => ({ default: () => () => NextResponse.next() }));

import proxy from "@/proxy";

const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
const ANON = "11111111-2222-4333-8444-555555555555";

function setCookieFor(headers: Record<string, string>) {
  const response = proxy(new NextRequest("https://pawspot.example/ko/places", { headers }));
  return response.headers.get("set-cookie");
}

describe("proxy — 익명 id 쿠키", () => {
  beforeEach(() => vi.stubEnv("ANALYTICS_ENABLED", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("첫 화면 응답에서 심는다 — 기록 요청들이 같은 id를 쓰게", () => {
    expect(setCookieFor({ "user-agent": BROWSER })).toMatch(
      /^ps_aid=[0-9a-f-]{36}; Path=\/; Max-Age=15552000; HttpOnly; SameSite=Lax; Secure$/,
    );
  });

  it("이미 있으면 다시 심지 않는다", () => {
    expect(setCookieFor({ "user-agent": BROWSER, cookie: `ps_aid=${ANON}` })).toBeNull();
  });

  it("꺼져 있거나 로봇·추적 거부면 심지 않는다", () => {
    expect(setCookieFor({ "user-agent": "Googlebot/2.1" })).toBeNull();
    expect(setCookieFor({ "user-agent": BROWSER, "sec-gpc": "1" })).toBeNull();
    vi.stubEnv("ANALYTICS_ENABLED", "");
    expect(setCookieFor({ "user-agent": BROWSER })).toBeNull();
  });
});
