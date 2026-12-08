import { beforeEach, describe, expect, it, vi } from "vitest";

// 실제 모듈은 next-auth를 통해 next/server까지 끌고 오므로 auth와 DB는 대체한다.
const { db, tx } = vi.hoisted(() => {
  const tx = {
    placeVisit: { upsert: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    placeVisitDog: { deleteMany: vi.fn(), createMany: vi.fn() },
    $executeRaw: vi.fn(),
  };
  const db = {
    place: { findFirst: vi.fn() },
    dog: { findMany: vi.fn(), count: vi.fn() },
    placeVisit: { deleteMany: vi.fn() },
    placeCorrection: { create: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { db, tx };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/analytics/server", () => ({ recordEvent: vi.fn() }));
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

import { revalidatePath } from "next/cache";

import { recordEvent } from "@/lib/analytics/server";
import { UserAuthorizationError, requireUserAction } from "@/lib/auth/current-user";
import { deleteVisit, saveVisit, updateVisit } from "@/lib/visits/actions";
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

  it("측정: 새 기록일 때만 visit_save를 적는다", async () => {
    tx.placeVisit.findFirst.mockResolvedValueOnce(null);
    await saveVisit(input);
    expect(recordEvent).toHaveBeenCalledWith("visit_save", { placeId: "place_1" });

    vi.mocked(recordEvent).mockClear();
    tx.placeVisit.findFirst.mockResolvedValueOnce({ id: "visit_1" });
    await saveVisit(input);
    expect(recordEvent).not.toHaveBeenCalled();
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

describe("updateVisit", () => {
  const update = { visitId: "visit_1", visitedOn: today, dogIds: ["dog_mine", "dog_mine2"] };

  beforeEach(() => {
    db.dog.count.mockResolvedValue(2);
    tx.placeVisit.updateMany.mockResolvedValue({ count: 1 });
    // 1) 기록 찾기 2) 잠근 뒤 다시 읽기 3) 같은 날 다른 기록 — 없음
    tx.placeVisit.findFirst
      .mockResolvedValueOnce({ placeId: "place_1" })
      .mockResolvedValueOnce({ id: "visit_1" })
      .mockResolvedValueOnce(null);
  });

  it("날짜와 함께 간 반려견을 고친다", async () => {
    expect(await updateVisit(update)).toEqual({ status: "updated" });
    expect(tx.placeVisit.updateMany).toHaveBeenCalledWith({
      where: { id: "visit_1", userId: "user_1" },
      data: { visitedOn: new Date(`${today}T00:00:00.000Z`) },
    });
    expect(tx.placeVisitDog.deleteMany).toHaveBeenCalledWith({ where: { visitId: "visit_1" } });
    expect(tx.placeVisitDog.createMany).toHaveBeenCalledWith({
      data: [
        { visitId: "visit_1", dogId: "dog_mine" },
        { visitId: "visit_1", dogId: "dog_mine2" },
      ],
    });
  });

  it("본인 기록에서만 찾는다 — 남의 기록·없는 id는 NOT_FOUND, 아무것도 바꾸지 않는다", async () => {
    tx.placeVisit.findFirst.mockReset().mockResolvedValueOnce(null);
    expect(await updateVisit(update)).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.placeVisit.findFirst).toHaveBeenCalledWith({
      where: { id: "visit_1", userId: "user_1" },
      select: { placeId: true },
    });
    expect(tx.placeVisit.updateMany).not.toHaveBeenCalled();
    expect(tx.placeVisitDog.deleteMany).not.toHaveBeenCalled();
  });

  it("잠금을 기다리는 사이 지워졌으면 NOT_FOUND", async () => {
    tx.placeVisit.findFirst.mockReset().mockResolvedValueOnce({ placeId: "place_1" }).mockResolvedValueOnce(null);
    expect(await updateVisit(update)).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.placeVisit.updateMany).not.toHaveBeenCalled();
  });

  it("다시 읽은 뒤 바꾸기 직전에 지워졌어도 NOT_FOUND — 반려견 연결은 건드리지 않는다", async () => {
    tx.placeVisit.updateMany.mockResolvedValue({ count: 0 });
    expect(await updateVisit(update)).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.placeVisitDog.deleteMany).not.toHaveBeenCalled();
    expect(tx.placeVisitDog.createMany).not.toHaveBeenCalled();
  });

  it("남의 반려견이 섞이면 거부한다 (E14)", async () => {
    db.dog.count.mockResolvedValue(1);
    expect(await updateVisit(update)).toEqual({ status: "error", code: "INVALID_INPUT" });
    expect(db.dog.count).toHaveBeenCalledWith({
      where: { id: { in: ["dog_mine", "dog_mine2"] }, userId: "user_1" },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("반려견을 모두 빼면 거부한다 (E11)", async () => {
    expect(await updateVisit({ ...update, dogIds: [] })).toEqual({ status: "error", code: "NO_DOGS" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("고친 날짜에 같은 장소 기록이 있으면 합치지 않고 DUPLICATE_DATE (E10)", async () => {
    tx.placeVisit.findFirst
      .mockReset()
      .mockResolvedValueOnce({ placeId: "place_1" })
      .mockResolvedValueOnce({ id: "visit_1" })
      .mockResolvedValueOnce({ id: "visit_2" });
    expect(await updateVisit(update)).toEqual({ status: "error", code: "DUPLICATE_DATE" });
    // 자기 자신은 중복이 아니다.
    expect(tx.placeVisit.findFirst).toHaveBeenLastCalledWith({
      where: {
        userId: "user_1",
        placeId: "place_1",
        visitedOn: new Date(`${today}T00:00:00.000Z`),
        id: { not: "visit_1" },
      },
      select: { id: true },
    });
    expect(tx.placeVisit.updateMany).not.toHaveBeenCalled();
  });

  it("남기기와 같은 잠금을 걸고 나서 바꾼다", async () => {
    await updateVisit(update);
    const lockOrder = tx.$executeRaw.mock.invocationCallOrder[0];
    const lockArgs = tx.$executeRaw.mock.calls[0].slice(1);
    expect(lockArgs).toEqual(["place-visit:user_1:place_1"]);
    expect(lockOrder).toBeLessThan(tx.placeVisit.updateMany.mock.invocationCallOrder[0]);
  });

  it("미래 날짜는 INVALID_DATE", async () => {
    expect(await updateVisit({ ...update, visitedOn: "2999-01-01" })).toEqual({
      status: "error",
      code: "INVALID_DATE",
    });
  });

  it("비로그인이면 고치지 않는다", async () => {
    requireUserActionMock.mockRejectedValue(new UserAuthorizationError("AUTH_REQUIRED"));
    expect(await updateVisit(update)).toEqual({ status: "error", code: "AUTH_REQUIRED" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("수정 제안을 만들지 않는다", async () => {
    await updateVisit(update);
    expect(db.placeCorrection.create).not.toHaveBeenCalled();
  });

  it("날짜는 그대로 두고 반려견만 바꿔도 성공한다 — 자기 자신은 중복이 아니다", async () => {
    // 세 번째 조회(같은 날 **다른** 기록)가 비면 저장된다. 자기 자신은 `id: { not }`로 빠진다.
    db.dog.count.mockResolvedValue(1);
    expect(await updateVisit({ ...update, dogIds: ["dog_mine"] })).toEqual({ status: "updated" });
    expect(tx.placeVisitDog.createMany).toHaveBeenCalledWith({ data: [{ visitId: "visit_1", dogId: "dog_mine" }] });
  });

  it("성공했을 때만 반려견 화면을 다시 그린다", async () => {
    await updateVisit(update);
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(detail)/profile/dogs/[id]", "page");

    vi.mocked(revalidatePath).mockClear();
    tx.placeVisit.findFirst.mockReset().mockResolvedValueOnce(null);
    await updateVisit(update);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
