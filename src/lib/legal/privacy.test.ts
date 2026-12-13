import { afterEach, describe, expect, it, vi } from "vitest";

import { DELETED_RETENTION_DAYS } from "@/lib/channel/constants";
import { getPrivacyContact, privacySections } from "@/lib/legal/privacy";

function stubContact(operator: string, email: string, date: string) {
  vi.stubEnv("NEXT_PUBLIC_PRIVACY_OPERATOR", operator);
  vi.stubEnv("NEXT_PUBLIC_PRIVACY_EMAIL", email);
  vi.stubEnv("NEXT_PUBLIC_PRIVACY_EFFECTIVE_DATE", date);
}

describe("getPrivacyContact", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("셋 다 있어야 연다", () => {
    stubContact("홍길동", "privacy@example.com", "2026-12-10");
    expect(getPrivacyContact()).toEqual({ operator: "홍길동", email: "privacy@example.com", effectiveDate: "2026-12-10" });
  });

  it("하나라도 비거나 날짜 모양이 틀리면 닫는다", () => {
    stubContact("홍길동", "", "2026-12-10");
    expect(getPrivacyContact()).toBeNull();
    stubContact("홍길동", "privacy@example.com", "12월 10일");
    expect(getPrivacyContact()).toBeNull();
  });
});

describe("privacySections", () => {
  const contact = { operator: "홍길동", email: "privacy@example.com", effectiveDate: "2026-12-10" };

  it.each(["ko", "en"] as const)("%s: 책임자·연락처를 싣고 두 언어의 절 수가 같다", (locale) => {
    const text = JSON.stringify(privacySections(locale, contact));
    expect(text).toContain("홍길동");
    expect(text).toContain("privacy@example.com");
    expect(privacySections(locale, contact)).toHaveLength(privacySections("ko", contact).length);
  });

  it.each([
    ["ko", `${DELETED_RETENTION_DAYS}일`],
    ["en", `${DELETED_RETENTION_DAYS} days`],
  ] as const)("%s: 지운 동네 이야기 글·댓글의 보관 기간(DELETED_RETENTION_DAYS)을 적는다", (locale, days) => {
    expect(JSON.stringify(privacySections(locale, contact))).toContain(days);
  });
});
