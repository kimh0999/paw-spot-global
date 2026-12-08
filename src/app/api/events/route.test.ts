import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { writeEvent, afterMock } = vi.hoisted(() => ({
  writeEvent: vi.fn(),
  afterMock: vi.fn((task: () => unknown) => task()),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));
vi.mock("@/lib/analytics/server", () => ({
  analyticsEnabled: () => process.env.ANALYTICS_ENABLED === "1",
  writeEvent,
}));

import { POST } from "@/app/api/events/route";

const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
const ANON = "11111111-2222-4333-8444-555555555555";

function request(body: unknown, extraHeaders: Record<string, string> = {}) {
  return new NextRequest("https://pawspot.example/api/events", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "user-agent": BROWSER, "content-type": "application/json", ...extraHeaders },
  });
}

describe("POST /api/events", () => {
  beforeEach(() => {
    vi.stubEnv("ANALYTICS_ENABLED", "1");
    writeEvent.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("꺼져 있으면 적지 않고 쿠키도 심지 않는다", async () => {
    vi.stubEnv("ANALYTICS_ENABLED", "");
    const response = await POST(request({ name: "page_view", path: "/ko" }));
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(writeEvent).not.toHaveBeenCalled();
  });

  it("쿠키가 없으면 익명 id를 만들어 심고 적는다", async () => {
    const response = await POST(request({ name: "page_view", path: "/ko/places" }));
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^ps_aid=[0-9a-f-]{36}; Path=\/; Max-Age=15552000; HttpOnly; SameSite=Lax; Secure$/);
    const anonId = cookie.slice("ps_aid=".length, "ps_aid=".length + 36);
    expect(writeEvent).toHaveBeenCalledWith({ name: "page_view", path: "/places", placeId: null }, anonId);
  });

  it("있는 쿠키는 그대로 쓰고 다시 심지 않는다", async () => {
    const response = await POST(request({ name: "directions_click", placeId: ANON }, { cookie: `ps_aid=${ANON}` }));
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(writeEvent).toHaveBeenCalledWith({ name: "directions_click", placeId: ANON }, ANON);
  });

  it.each([
    ["허용하지 않는 이름", { name: "review_save" }, {}],
    ["JSON이 아님", "not json", {}],
    ["너무 큰 본문", { name: "search", q: "x".repeat(2000), count: 1 }, {}],
    ["추적 거부", { name: "page_view", path: "/ko" }, { dnt: "1" }],
    ["로봇", { name: "page_view", path: "/ko" }, { "user-agent": "Googlebot/2.1" }],
  ])("%s이면 적지 않는다", async (_label, body, extraHeaders) => {
    const response = await POST(request(body, extraHeaders as Record<string, string>));
    expect(response.status).toBe(204);
    expect(writeEvent).not.toHaveBeenCalled();
  });
});
