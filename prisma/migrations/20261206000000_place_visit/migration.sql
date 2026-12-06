-- 방문 기록(PlaceVisit)과 장소 정보 수정 제안(PlaceCorrection)을 만든다.
-- 두 테이블은 서로 참조하지 않는다 — 방문이 제안을, 제안이 방문을 만들지 않는다.
--
-- **추가만 하는 비파괴 변경이다.** 기존 컬럼·데이터는 건드리지 않는다.
--   - 새 테이블 3개 (PlaceVisit, PlaceVisitDog, PlaceCorrection)
--   - Dog에 nullable DATE 컬럼 2개 (birthDate, adoptedAt)
--
-- 적용 순서: **DB 먼저, 애플리케이션 나중.** 옛 코드는 새 테이블·컬럼을 읽지 않는다.

CREATE TABLE "PlaceVisit" (
  "id"        TEXT NOT NULL,
  "userId"    TEXT NOT NULL,
  "placeId"   TEXT NOT NULL,
  "visitedOn" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PlaceVisit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlaceVisit_userId_placeId_visitedOn_key"
  ON "PlaceVisit"("userId", "placeId", "visitedOn");
CREATE INDEX "PlaceVisit_userId_visitedOn_idx" ON "PlaceVisit"("userId", "visitedOn");

ALTER TABLE "PlaceVisit"
  ADD CONSTRAINT "PlaceVisit_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaceVisit"
  ADD CONSTRAINT "PlaceVisit_placeId_fkey"
  FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PlaceVisitDog" (
  "visitId" TEXT NOT NULL,
  "dogId"   TEXT NOT NULL,

  CONSTRAINT "PlaceVisitDog_pkey" PRIMARY KEY ("visitId", "dogId")
);

CREATE INDEX "PlaceVisitDog_dogId_idx" ON "PlaceVisitDog"("dogId");

ALTER TABLE "PlaceVisitDog"
  ADD CONSTRAINT "PlaceVisitDog_visitId_fkey"
  FOREIGN KEY ("visitId") REFERENCES "PlaceVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaceVisitDog"
  ADD CONSTRAINT "PlaceVisitDog_dogId_fkey"
  FOREIGN KEY ("dogId") REFERENCES "Dog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PlaceCorrection" (
  "id"                    TEXT NOT NULL,
  "userId"                TEXT NOT NULL,
  "placeId"               TEXT NOT NULL,
  "indoor"                "IndoorPolicy",
  "maxDogSize"            "MaxDogSize",
  "carrierStrollerPolicy" "CarrierStrollerPolicy",
  "recheckedAt"           TIMESTAMP(3),
  "createdAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PlaceCorrection_pkey" PRIMARY KEY ("id"),
  -- 고른 항목이 하나는 있어야 한다. 빈 제안은 대기열에 뜰 이유가 없다.
  CONSTRAINT "PlaceCorrection_has_value" CHECK (
    "indoor" IS NOT NULL OR "maxDogSize" IS NOT NULL OR "carrierStrollerPolicy" IS NOT NULL
  ),
  -- 화면 선택지에 없는 값(확인 필요·일부 구역)은 받지 않는다 (§3-2).
  CONSTRAINT "PlaceCorrection_offered_values" CHECK (
    ("indoor" IS NULL OR "indoor" IN ('ALLOWED', 'OUTDOOR_ONLY', 'NOT_ALLOWED'))
    AND ("maxDogSize" IS NULL OR "maxDogSize" <> 'UNKNOWN')
    AND ("carrierStrollerPolicy" IS NULL OR "carrierStrollerPolicy" <> 'UNKNOWN')
  )
);

CREATE INDEX "PlaceCorrection_placeId_idx" ON "PlaceCorrection"("placeId");
CREATE INDEX "PlaceCorrection_recheckedAt_idx" ON "PlaceCorrection"("recheckedAt");

ALTER TABLE "PlaceCorrection"
  ADD CONSTRAINT "PlaceCorrection_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaceCorrection"
  ADD CONSTRAINT "PlaceCorrection_placeId_fkey"
  FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Dog" ADD COLUMN "birthDate" DATE;
ALTER TABLE "Dog" ADD COLUMN "adoptedAt" DATE;
