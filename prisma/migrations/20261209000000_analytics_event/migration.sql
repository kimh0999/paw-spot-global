-- 측정 기반 — docs/01-plan/측정-기반.plan.md §3. **추가만 한다.**
-- 계정과 잇지 않는다(사용자 외래 키 없음). placeId에도 외래 키를 걸지 않는다.

CREATE TABLE "AnalyticsEvent" (
  "id"        BIGSERIAL NOT NULL,
  "name"      VARCHAR(32) NOT NULL,
  "anonId"    UUID,
  "loggedIn"  BOOLEAN NOT NULL DEFAULT false,
  "path"      VARCHAR(100),
  "placeId"   TEXT,
  "props"     JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AnalyticsEvent_createdAt_idx" ON "AnalyticsEvent"("createdAt");
CREATE INDEX "AnalyticsEvent_name_createdAt_idx" ON "AnalyticsEvent"("name", "createdAt");
CREATE INDEX "AnalyticsEvent_anonId_createdAt_idx" ON "AnalyticsEvent"("anonId", "createdAt");

-- Supabase 공개 API로 읽히지 않게. 앱은 Prisma(테이블 소유자)로만 쓴다.
ALTER TABLE "AnalyticsEvent" ENABLE ROW LEVEL SECURITY;
