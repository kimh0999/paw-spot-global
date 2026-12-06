import { beforeEach, describe, expect, it, vi } from "vitest";

// 실제 모듈은 next-auth를 통해 next/server까지 끌고 오므로 auth와 DB는 대체한다.
const { db, tx } = vi.hoisted(() => {
  const tx = {
    placeVisit: { upsert: vi.fn() },
    placeVisitDog: { deleteMany: vi.fn(), createMany: vi.fn() },
    $executeRaw: vi.fn(),
  };
  const db = {
    place: { findFirst: vi.fn() },
    dog: { findMany: vi.fn() },
    placeVisit: { deleteMany: vi.fn() },
    placeCorrection: { create: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { db, tx };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth/current-user", () => {
  class UserAuthorizationError extends Error {
    constructor(public readonly reason: string) {
      super(reason);
      this.name = "UserAuthorizationError";
    }
  }
  return { UserAuthorizationError, requireUserAction: vi.fn() };
});

import { UserAuthorizationError, requireUserAction } from "@/lib/auth/current-user";
import { deleteVisit, saveVisit } from "@/lib/visits/actions";
import { todayInServiceZone } from "@/lib/dates/service-day";

const requireUserActionMock = vi.mocked(requireUserAction);
const USER = { id: "user_1", email: "a@b.c", name: null, image: null, role: "USER" as const };
const today = todayInServiceZone(new Date());
const input = { placeId: "place_1", visitedOn: today, dogIds: ["dog_mine", "dog_other"] };

beforeEach(() => {
  vi.clearAllMocks();
  requireUserActionMock.mockResolvedValue(USER);
  db.place.findFirst.mockResolvedValue({ id: "place_1" });
  db.dog.findMany.mockResolvedValue([{ id: "dog_mine" }]);
  tx.placeVisit.upsert.mockResolvedValue({ id: "visit_1" });
});

describe("saveVisit", () => {
  it("비로그인이면 저장하지 않는다", async () => {
    requireUserActionMock.mockRejectedValue(new UserAuthorizationError("AUTH_REQUIRED"));
    expect(await saveVisit(input)).toEqual({ status: "error", code: "AUTH_REQUIRED" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("공개 장소가 아니면 NOT_FOUND", async () => {
    db.place.findFirst.mockResolvedValue(null);
    expect(await saveVisit(input)).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(db.place.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "place_1", visibility: "VISIBLE", verifications: { some: {} } },
      }),
    );
  });

  it("내 반려견만 연결한다 — 남의 반려견 id는 빠진다", async () => {
    expect(await saveVisit(input)).toEqual({ status: "saved" });
    expect(db.dog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["dog_mine", "dog_other"] }, userId: "user_1" } }),
    );
    expect(tx.placeVisitDog.createMany).toHaveBeenCalledWith({
      data: [{ visitId: "visit_1", dogId: "dog_mine" }],
    });
  });

  it("같은 날 다시 저장하면 같은 행을 쓰고 반려견 연결을 바꾼다", async () => {
    await saveVisit(input);
    expect(tx.placeVisit.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_placeId_visitedOn: {
            userId: "user_1",
            placeId: "place_1",
            visitedOn: new Date(`${today}T00:00:00.000Z`),
          },
        },
      }),
    );
    expect(tx.placeVisitDog.deleteMany).toHaveBeenCalledWith({ where: { visitId: "visit_1" } });
  });

  it("같은 사용자·장소 잠금을 걸고 나서 저장한다 — 겹친 요청이 충돌로 실패하지 않게", async () => {
    await saveVisit(input);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw.mock.calls[0][1]).toBe("place-visit:user_1:place_1");
    expect(tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.placeVisit.upsert.mock.invocationCallOrder[0],
    );
  });

  it("반려견 없이도 저장한다 (E3)", async () => {
    expect(await saveVisit({ ...input, dogIds: [] })).toEqual({ status: "saved" });
    expect(db.dog.findMany).not.toHaveBeenCalled();
    expect(tx.placeVisitDog.createMany).not.toHaveBeenCalled();
  });

  it("방문 기록은 수정 제안을 만들지 않는다", async () => {
    await saveVisit(input);
    expect(db.placeCorrection.create).not.toHaveBeenCalled();
  });
});

describe("deleteVisit", () => {
  it("본인 기록만 지운다", async () => {
    db.placeVisit.deleteMany.mockResolvedValue({ count: 1 });
    expect(await deleteVisit("visit_1")).toEqual({ status: "deleted" });
    expect(db.placeVisit.deleteMany).toHaveBeenCalledWith({ where: { id: "visit_1", userId: "user_1" } });
  });

  it("남의 기록·없는 id는 NOT_FOUND", async () => {
    db.placeVisit.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteVisit("visit_x")).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(await deleteVisit("")).toEqual({ status: "error", code: "NOT_FOUND" });
  });

  it("비로그인이면 지우지 않는다", async () => {
    requireUserActionMock.mockRejectedValue(new UserAuthorizationError("AUTH_REQUIRED"));
    expect(await deleteVisit("visit_1")).toEqual({ status: "error", code: "AUTH_REQUIRED" });
    expect(db.placeVisit.deleteMany).not.toHaveBeenCalled();
  });
});
