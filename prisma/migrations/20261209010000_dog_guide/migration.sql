-- 반려견 맞춤 안내 — docs/01-plan/반려견-맞춤-안내.plan.md §10. **추가만 한다.**
-- 기존 테이블은 건드리지 않는다. 대상 조건의 빈 배열·NULL은 "모두"다.

CREATE TYPE "GuideCategory" AS ENUM ('LAW', 'TRANSPORT', 'LIFE_STAGE', 'SEASON', 'REGION');
CREATE TYPE "GuideStatus" AS ENUM ('DRAFT', 'PUBLISHED');
CREATE TYPE "GuideLink" AS ENUM ('NONE', 'PLACES', 'VETS');

CREATE TABLE "DogGuide" (
  "id"                 TEXT NOT NULL,
  "category"           "GuideCategory" NOT NULL,
  "status"             "GuideStatus" NOT NULL DEFAULT 'DRAFT',
  "titleKo"            TEXT NOT NULL,
  "bodyKo"             TEXT NOT NULL,
  "titleEn"            TEXT,
  "bodyEn"             TEXT,
  "sources"            JSONB NOT NULL DEFAULT '[]',
  "checkedAt"          DATE,
  "showFrom"           DATE,
  "showUntil"          DATE,
  "sizes"              "DogSize"[] NOT NULL DEFAULT ARRAY[]::"DogSize"[],
  "breedGroups"        TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "ageFromMonths"      INTEGER,
  "ageUnderMonths"     INTEGER,
  "birthdayWindowDays" INTEGER,
  "regionIds"          TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "months"             INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "link"               "GuideLink" NOT NULL DEFAULT 'NONE',
  "linkQuery"          TEXT,
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"          TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DogGuide_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DogGuide_sources_is_array" CHECK (jsonb_typeof("sources") = 'array'),
  -- 관리자 화면 실수로 출처 없는 글이 공개되지 않게 DB에서도 막는다(V1).
  CONSTRAINT "DogGuide_published_needs_source"
    CHECK ("status" = 'DRAFT' OR ("checkedAt" IS NOT NULL AND jsonb_array_length("sources") > 0)),
  CONSTRAINT "DogGuide_age_range"
    CHECK (("ageFromMonths" IS NULL OR "ageFromMonths" >= 0)
       AND ("ageUnderMonths" IS NULL OR "ageUnderMonths" > 0)
       AND ("ageFromMonths" IS NULL OR "ageUnderMonths" IS NULL OR "ageFromMonths" < "ageUnderMonths")),
  CONSTRAINT "DogGuide_birthday_window" CHECK ("birthdayWindowDays" IS NULL OR "birthdayWindowDays" BETWEEN 1 AND 60),
  CONSTRAINT "DogGuide_months_valid" CHECK ("months" <@ ARRAY[1,2,3,4,5,6,7,8,9,10,11,12]),
  CONSTRAINT "DogGuide_show_range" CHECK ("showFrom" IS NULL OR "showUntil" IS NULL OR "showFrom" <= "showUntil")
);

-- 글이 수십 개라 인덱스를 두지 않는다. 공개 글을 다 읽어 앱에서 거른다(§10).

-- Supabase 공개 API로 읽히지 않게. 앱은 Prisma(테이블 소유자)로만 쓴다.
ALTER TABLE "DogGuide" ENABLE ROW LEVEL SECURITY;
