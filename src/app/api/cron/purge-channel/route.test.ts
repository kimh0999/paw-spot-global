import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { purge } = vi.hoisted(() => ({ purge: vi.fn() }));
vi.mock("@/lib/channel/purge", () => ({ purgeExpiredChannelContent: purge }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { NextRequest } from "next/server";

import { GET } from "@/app/api/cron/purge-channel/route";

function request(authorization?: string) {
  return new NextRequest("http://localhost/api/cron/purge-channel", {
    headers: authorization ? { authorization } : {},
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  purge.mockResolvedValue({ posts: 1, comments: 3 });
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/purge-channel", () => {
  it("CRON_SECRET이 맞으면 파기하고 수를 돌려준다", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret-value-long");
    const response = await GET(request("Bearer s3cret-value-long"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ posts: 1, comments: 3 });
    expect(purge).toHaveBeenCalledWith(expect.any(Date));
  });

  it("비밀값이 다르거나 없으면 401이고 파기하지 않는다", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret-value-long");
    expect((await GET(request("Bearer wrong"))).status).toBe(401);
    expect((await GET(request())).status).toBe(401);
    expect(purge).not.toHaveBeenCalled();
  });

  it("서버에 CRON_SECRET이 비어 있으면 누구도 부를 수 없다", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(request("Bearer "))).status).toBe(401);
    expect((await GET(request("Bearer undefined"))).status).toBe(401);
    expect(purge).not.toHaveBeenCalled();
  });
});
