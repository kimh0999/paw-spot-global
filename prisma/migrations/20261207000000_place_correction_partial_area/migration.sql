-- 장소 정보 수정 제안에서 `실내 일부 구역만 가능`(PARTIAL_AREA)을 받는다.
-- 20261206000000_place_visit의 CHECK가 indoor를 세 값으로만 허용했다. 허용 범위만 넓힌다.
--
-- **제약 교체만 한다.** 테이블·컬럼·데이터는 바꾸지 않는다.
-- 지우고 다시 만드는 사이에 제약이 없는 순간이 있지만, 앱이 아직 이 테이블에 쓰지 않아 들어올 행이 없다.

ALTER TABLE "PlaceCorrection" DROP CONSTRAINT "PlaceCorrection_offered_values";

ALTER TABLE "PlaceCorrection" ADD CONSTRAINT "PlaceCorrection_offered_values" CHECK (
  -- 화면 선택지에 없는 값(확인 필요)만 받지 않는다 (§3-2·§3-4).
  ("indoor" IS NULL OR "indoor" <> 'UNKNOWN')
  AND ("maxDogSize" IS NULL OR "maxDogSize" <> 'UNKNOWN')
  AND ("carrierStrollerPolicy" IS NULL OR "carrierStrollerPolicy" <> 'UNKNOWN')
);
