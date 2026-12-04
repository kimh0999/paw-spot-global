-- 동네(Neighborhood)를 만들고 사용자가 동네를 고를 수 있게 한다.
--
-- **추가만 하는 비파괴 변경이다.** 기존 컬럼·데이터는 건드리지 않는다.
--   - 새 테이블 1개 (Neighborhood)
--   - User에 nullable 컬럼 1개 + FK (동네가 지워지면 NULL로 돌아간다)
--
-- 적용 순서: **DB 먼저, 애플리케이션 나중.** 옛 코드는 새 테이블·컬럼을 읽지 않는다.

CREATE TABLE "Neighborhood" (
  "id"        TEXT NOT NULL,
  "sido"      TEXT NOT NULL,
  "sigungu"   TEXT NOT NULL,
  "dong"      TEXT NOT NULL,
  "nameEn"    TEXT,
  "center"    geography(Point, 4326) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Neighborhood_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Neighborhood_sido_sigungu_dong_key"
  ON "Neighborhood"("sido", "sigungu", "dong");

ALTER TABLE "User" ADD COLUMN "neighborhoodId" TEXT;

ALTER TABLE "User"
  ADD CONSTRAINT "User_neighborhoodId_fkey"
  FOREIGN KEY ("neighborhoodId") REFERENCES "Neighborhood"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
