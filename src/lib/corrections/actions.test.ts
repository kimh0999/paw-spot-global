import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => {
  const db = {
    place: { findFirst: vi.fn() },
    placeVisit: { upsert: vi.fn(), create: vi.fn() },
    placeCondition: { update: vi.fn(), updateMany: vi.fn() },
    placeCorrection: { findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    $executeRaw: vi.fn(),
    // 트랜잭션 안에서도 같은 대체 객체를 쓴다 — 호출 검사가 한 곳에 모인다.
    $transaction: vi.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(db)),
  };
  return { db };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth/current-user", () => {
  class UserAuthorizationError extends Error {
    constructor(public readonly reason: string) {
      super(reason);
    }
  }
  return { UserAuthorizationError, requireUserAction: vi.fn() };
});
vi.mock("@/lib/auth/require-admin", () => {
  class AdminAuthorizationError extends Error {
    constructor(public readonly reason: string) {
      super(reason);
    }
  }
  return { AdminAuthorizationError, requireAdminAction: vi.fn() };
});

import { UserAuthorizationError, requireUserAction } from "@/lib/auth/current-user";
import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import { markCorrectionRechecked, submitCorrection } from "@/lib/corrections/actions";

const USER = { id: "user_1", email: "a@b.c", name: null, image: null, role: "USER" as const };
const input = { placeId: "place_1", indoor: "PARTIAL_AREA" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUserAction).mockResolvedValue(USER);
  vi.mocked(requireAdminAction).mockResolvedValue({ id: "admin_1" } as never);
  db.place.findFirst.mockResolvedValue({ id: "place_1" });
  db.placeCorrection.findFirst.mockResolvedValue(null);
  db.placeCorrection.updateMany.mockResolvedValue({ count: 1 });
});

describe("submitCorrection", () => {
  it("고른 항목만 저장한다", async () => {
    expect(await submitCorrection(input)).toEqual({ status: "sent" });
    expect(db.placeCorrection.create).toHaveBeenCalledWith({
      data: {
        userId: "user_1",
        placeId: "place_1",
        indoor: "PARTIAL_AREA",
        maxDogSize: null,
        carrierStrollerPolicy: null,
      },
    });
  });

  it("수정 제안은 방문 기록을 만들지 않고 장소 조건도 바꾸지 않는다", async () => {
    await submitCorrection(input);
    expect(db.placeVisit.upsert).not.toHaveBeenCalled();
    expect(db.placeVisit.create).not.toHaveBeenCalled();
    expect(db.placeCondition.update).not.toHaveBeenCalled();
    expect(db.placeCondition.updateMany).not.toHaveBeenCalled();
  });

  it("중복 확인과 저장을 같은 사용자·장소 잠금 안에서 한다", async () => {
    await submitCorrection(input);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.$executeRaw).toHaveBeenCalledTimes(1);
    const [, lockKey] = db.$executeRaw.mock.calls[0];
    expect(lockKey).toBe("place-correction:user_1:place_1");
    const lockOrder = db.$executeRaw.mock.invocationCallOrder[0];
    expect(lockOrder).toBeLessThan(db.placeCorrection.findFirst.mock.invocationCallOrder[0]);
    expect(lockOrder).toBeLessThan(db.placeCorrection.create.mock.invocationCallOrder[0]);
  });

  it("24시간 안에 같은 장소에 또 보내면 ALREADY_SUBMITTED", async () => {
    db.placeCorrection.findFirst.mockResolvedValue({ id: "c_prev" });
    expect(await submitCorrection(input)).toEqual({ status: "error", code: "ALREADY_SUBMITTED" });
    expect(db.placeCorrection.create).not.toHaveBeenCalled();
  });

  it("아무것도 고르지 않으면 NOTHING_SELECTED", async () => {
    expect(await submitCorrection({ placeId: "place_1" })).toEqual({
      status: "error",
      code: "NOTHING_SELECTED",
    });
  });

  it("비로그인이면 AUTH_REQUIRED", async () => {
    vi.mocked(requireUserAction).mockRejectedValue(new UserAuthorizationError("AUTH_REQUIRED"));
    expect(await submitCorrection(input)).toEqual({ status: "error", code: "AUTH_REQUIRED" });
  });

  it("공개 장소가 아니면 NOT_FOUND", async () => {
    db.place.findFirst.mockResolvedValue(null);
    expect(await submitCorrection(input)).toEqual({ status: "error", code: "NOT_FOUND" });
  });
});

describe("markCorrectionRechecked", () => {
  it("확인하지 않은 제안만 확인 완료로 표시한다", async () => {
    expect(await markCorrectionRechecked("c1")).toEqual({ status: "done" });
    expect(db.placeCorrection.updateMany).toHaveBeenCalledWith({
      where: { id: "c1", recheckedAt: null },
      data: { recheckedAt: expect.any(Date) },
    });
  });

  it("이미 처리됐으면 NOT_FOUND", async () => {
    db.placeCorrection.updateMany.mockResolvedValue({ count: 0 });
    expect(await markCorrectionRechecked("c1")).toEqual({ status: "error", code: "NOT_FOUND" });
  });

  it("관리자가 아니면 FORBIDDEN", async () => {
    vi.mocked(requireAdminAction).mockRejectedValue(new AdminAuthorizationError("FORBIDDEN"));
    expect(await markCorrectionRechecked("c1")).toEqual({ status: "error", code: "FORBIDDEN" });
    expect(db.placeCorrection.updateMany).not.toHaveBeenCalled();
  });
});
