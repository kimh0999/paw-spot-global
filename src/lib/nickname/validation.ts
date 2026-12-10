/**
 * 이웃에게 보이는 닉네임(`User.nickname`) 검증. 이웃 후기와 동네 이야기(채널)가 같은 규칙을 쓴다.
 * 모양은 DB CHECK(`User_nickname_shape`), 대소문자 무시 유일은 함수 인덱스(`User_nickname_lower_key`)가 함께 막는다.
 */

const NICKNAME_PATTERN = /^[가-힣A-Za-z0-9_]{2,12}$/;
/** 운영자 사칭만 막는다(후기 설계 R4). 나머지는 신고로 처리한다. `_`를 빼고 소문자로 비교한다. */
const RESERVED_NICKNAME_WORDS = ["관리자", "운영자", "admin", "pawspot"];

export type NicknameError = "NICKNAME_INVALID" | "NICKNAME_RESERVED";

export function parseNickname(
  raw: string,
): { ok: true; nickname: string } | { ok: false; code: NicknameError } {
  const nickname = raw.normalize("NFC").trim();
  if (!NICKNAME_PATTERN.test(nickname)) return { ok: false, code: "NICKNAME_INVALID" };
  const folded = nickname.toLowerCase().replaceAll("_", "");
  if (RESERVED_NICKNAME_WORDS.some((word) => folded.includes(word))) {
    return { ok: false, code: "NICKNAME_RESERVED" };
  }
  return { ok: true, nickname };
}
