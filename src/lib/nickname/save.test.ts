import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { NicknameTakenError, isUniqueViolation, saveNicknameInTx } from "@/lib/nickname/save";

function txWith(update: ReturnType<typeof vi.fn>) {
  return { user: { update } } as unknown as Prisma.TransactionClient;
}

const uniqueViolation = new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "test" });

describe("saveNicknameInTx", () => {
  it("저장한다", async () => {
    const update = vi.fn().mockResolvedValue({});
    await saveNicknameInTx(txWith(update), "user_1", "콩이네");
    expect(update).toHaveBeenCalledWith({ where: { id: "user_1" }, data: { nickname: "콩이네" } });
  });

  it("대소문자 무시 중복이면 NicknameTakenError를 던진다(트랜잭션을 되돌리게)", async () => {
    const update = vi.fn().mockRejectedValue(uniqueViolation);
    await expect(saveNicknameInTx(txWith(update), "user_1", "Kong")).rejects.toBeInstanceOf(NicknameTakenError);
  });

  it("다른 오류는 그대로 던진다", async () => {
    const boom = new Error("db down");
    const update = vi.fn().mockRejectedValue(boom);
    await expect(saveNicknameInTx(txWith(update), "user_1", "콩이네")).rejects.toBe(boom);
  });
});

describe("isUniqueViolation", () => {
  it("P2002만 참", () => {
    expect(isUniqueViolation(uniqueViolation)).toBe(true);
    expect(isUniqueViolation(new Error("x"))).toBe(false);
  });
});
