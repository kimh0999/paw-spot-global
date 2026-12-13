import { Prisma } from "@prisma/client";

/** Prisma 유일 제약 충돌(P2002). */
export function isUniqueViolation(caught: unknown): boolean {
  return caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === "P2002";
}

/** 트랜잭션 안의 닉네임 중복 — 던져서 함께 바꾸던 내용(후기·글)까지 되돌린다. 바깥에서 받아 `NICKNAME_TAKEN`으로 바꾼다. */
export class NicknameTakenError extends Error {}

/**
 * 검증을 마친 닉네임을 트랜잭션 안에서 저장한다. 대소문자 무시 중복이면 `NicknameTakenError`를 던진다.
 * 후기 저장과 동네 이야기 글·댓글 저장이 같이 쓴다.
 */
export async function saveNicknameInTx(
  tx: Prisma.TransactionClient,
  userId: string,
  nickname: string,
): Promise<void> {
  try {
    await tx.user.update({ where: { id: userId }, data: { nickname } });
  } catch (caught) {
    if (isUniqueViolation(caught)) throw new NicknameTakenError();
    throw caught;
  }
}
