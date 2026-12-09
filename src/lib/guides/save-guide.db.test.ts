import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * 안내 글 저장 왕복 — **격리 DB에서만 돈다**(`src/lib/vets/save-clinic.db.test.ts`와 같은 규칙).
 * `TEST_DATABASE_URL`이 없으면 건너뛰고, 로컬 호스트가 아니면 실패시킨다.
 *
 *   npm run test:db
 */

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

if (TEST_DATABASE_URL) {
  if (!LOCAL_HOSTS.has(new URL(TEST_DATABASE_URL).hostname)) {
    throw new Error("TEST_DATABASE_URL이 로컬 호스트가 아니다. 통합 테스트는 격리 DB에서만 돈다.");
  }
  // 제품 코드의 prisma 클라이언트는 import 시점에 DATABASE_URL을 읽는다 — 동적 import 전에 바꾼다.
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

type Mods = typeof import("./save-guide") &
  typeof import("./queries") &
  typeof import("./validation") & { prisma: typeof import("@/lib/db/prisma")["prisma"] };

const suite = TEST_DATABASE_URL ? describe : describe.skip;

suite("DogGuide 저장 왕복 (격리 DB)", () => {
  let m: Mods;
  const NOW = new Date("2026-12-09T03:00:00Z");
  const createdIds: string[] = [];

  /** 폼과 같은 스키마를 통과시킨다. */
  function input(overrides: Record<string, unknown> = {}) {
    return m.dogGuideInputSchema.parse({
      category: "TRANSPORT",
      status: "DRAFT",
      titleKo: "대형견과 KTX",
      bodyKo: "본문",
      titleEn: "",
      bodyEn: "",
      sources: [],
      checkedAt: "",
      showFrom: "",
      showUntil: "",
      sizes: ["LARGE"],
      breedGroups: ["brachycephalic"],
      ageFromMonths: 84,
      ageUnderMonths: null,
      birthdayWindowDays: null,
      regionIds: [],
      months: [7, 6],
      link: "PLACES",
      linkQuery: "size=large&lat=1",
      ...overrides,
    });
  }

  beforeAll(async () => {
    m = {
      prisma: (await import("@/lib/db/prisma")).prisma,
      ...(await import("./save-guide")),
      ...(await import("./queries")),
      ...(await import("./validation")),
    } as Mods;
  });

  afterAll(async () => {
    await m.prisma.dogGuide.deleteMany({ where: { id: { in: createdIds } } });
  });

  it("초안을 저장하고 판정 입력으로 그대로 읽힌다", async () => {
    const id = await m.createDogGuide(input(), NOW);
    createdIds.push(id);
    const row = await m.getGuideForAdmin(id);
    expect(row).not.toBeNull();
    expect(m.toGuideForMatching(row!)).toMatchObject({
      status: "DRAFT",
      checkedAt: null,
      sizes: ["LARGE"],
      breedGroups: ["brachycephalic"],
      ageFromMonths: 84,
      months: [6, 7],
    });
    expect(row!.linkQuery).toBe("size=large");
  });

  it("출처 없이 공개하면 저장하지 않는다", async () => {
    await expect(m.createDogGuide(input({ status: "PUBLISHED", checkedAt: "2026-12-09" }), NOW)).rejects.toMatchObject({
      blockers: ["sources"],
    });
  });

  it("출처와 확인한 날이 있으면 공개로 저장되고 날짜가 밀리지 않는다", async () => {
    const id = await m.createDogGuide(
      input({
        status: "PUBLISHED",
        checkedAt: "2026-12-09",
        showFrom: "2027-02-01",
        showUntil: "2027-02-28",
        sources: [{ label: "코레일", url: "https://www.letskorail.com" }],
      }),
      NOW,
    );
    createdIds.push(id);
    const guide = m.toGuideForMatching((await m.getGuideForAdmin(id))!);
    expect(guide).toMatchObject({ status: "PUBLISHED", checkedAt: "2026-12-09", showFrom: "2027-02-01", showUntil: "2027-02-28" });

    await m.updateDogGuide(id, input({ status: "DRAFT", sizes: [] }), NOW);
    expect(m.toGuideForMatching((await m.getGuideForAdmin(id))!)).toMatchObject({ status: "DRAFT", sizes: [] });
  });

  it("앱 검증을 건너뛰어도 SQL CHECK가 출처 없는 공개를 막는다", async () => {
    await expect(
      m.prisma.dogGuide.create({
        data: { category: "LAW", status: "PUBLISHED", titleKo: "x", bodyKo: "x", checkedAt: new Date("2026-12-09") },
      }),
    ).rejects.toThrow();
  });
});
