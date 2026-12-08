-- 시 단위 지역 — docs/02-design/시-단위-지역.design.md §4-2.
-- **추가만 한다.** Neighborhood·User.neighborhoodId는 그대로 둔다 — 운영 서버(main 코드)가 아직 읽는다.
-- 그것들은 이 변경이 배포된 뒤 다음 마이그레이션에서 지운다(§4-3).

CREATE TABLE "Region" (
  "id"        TEXT NOT NULL,
  "name"      TEXT NOT NULL,
  "nameEn"    TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Region_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Region_name_key" ON "Region"("name");

ALTER TABLE "Place" ADD COLUMN "regionId" TEXT;
CREATE INDEX "Place_regionId_idx" ON "Place"("regionId");
ALTER TABLE "Place" ADD CONSTRAINT "Place_regionId_fkey"
  FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "User" ADD COLUMN "regionId" TEXT;
ALTER TABLE "User" ADD CONSTRAINT "User_regionId_fkey"
  FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;
