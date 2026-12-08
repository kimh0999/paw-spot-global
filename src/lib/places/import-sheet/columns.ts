/**
 * 엑셀 장소 등록 양식의 칸 (설계 `docs/02-design/엑셀-장소-일괄-등록.design.md` §2).
 *
 * **양식 만들기(`template.ts`)와 읽기(`parse.ts`)가 이 표 하나를 쓴다.** 칸·선택지를 여기서만 바꾸면
 * 내려받는 양식과 서버가 받아들이는 값이 어긋나지 않는다.
 * 시트는 운영자가 한국어로 채운다 — 열 이름·선택지는 한국어이고, 저장값(enum)으로 바꾸는 것은 서버다.
 */

export interface ImportOption {
  label: string;
  value: string;
}

export const IMPORT_COLUMN_KEYS = [
  "nameKr",
  "nameEn",
  "category",
  "address",
  "region",
  "lat",
  "lng",
  "phone",
  "website",
  "instagram",
  "hoursWeekday",
  "hoursWeekend",
  "closedDays",
  "hoursNote",
  "parking",
  "indoor",
  "maxDogSize",
  "carrier",
  "leash",
  "muzzle",
  "cautions",
  "verificationMethod",
  "verifiedAt",
  "verificationNote",
  "sourceUrl",
] as const;

export type ImportColumnKey = (typeof IMPORT_COLUMN_KEYS)[number];

export interface ImportColumn {
  key: ImportColumnKey;
  /** 시트의 열 이름. 필수 칸은 양식에서 뒤에 `*`가 붙는다(읽을 때는 떼고 비교한다). */
  header: string;
  required: boolean;
  /** 드롭다운 선택지. 없으면 자유 입력. */
  options?: readonly ImportOption[];
  /** 열 이름에 붙는 설명(엑셀 메모). */
  hint?: string;
  /** 양식 예시 줄의 값. */
  example?: string;
  width: number;
}

const UNKNOWN_LABEL = "확인 필요";

export const IMPORT_COLUMNS: readonly ImportColumn[] = [
  { key: "nameKr", header: "이름", required: true, width: 22, example: "예시 카페(지우고 쓰세요)", hint: "간판·지도에 나오는 한국어 이름" },
  { key: "nameEn", header: "영어 이름", required: false, width: 16, hint: "공식 영문 이름이 있을 때만. 소리 나는 대로 만들지 않는다" },
  {
    key: "category", header: "분류", required: true, width: 11, example: "카페",
    options: [
      { label: "음식점", value: "RESTAURANT" },
      { label: "카페", value: "CAFE" },
      { label: "산책·여행", value: "TRAVEL" },
    ],
  },
  { key: "address", header: "주소", required: true, width: 34, example: "대전광역시 유성구 대학로 99", hint: "도로명 주소 전체. 이 주소로 지도 좌표를 찾는다" },
  // 선택지는 DB의 지역 목록으로 채운다(`withRegionOptions`).
  { key: "region", header: "지역", required: true, width: 9, example: "대전", hint: "공개하려면 꼭 필요" },
  { key: "lat", header: "위도", required: false, width: 10, hint: "주소로 위치를 못 찾을 때만. 위도·경도를 둘 다 적으면 주소 변환을 건너뛴다" },
  { key: "lng", header: "경도", required: false, width: 10, hint: "예: 127.3565" },
  { key: "phone", header: "전화", required: false, width: 14, example: "042-000-0000" },
  { key: "website", header: "홈페이지", required: false, width: 20, hint: "http(s):// 로 시작하는 주소" },
  { key: "instagram", header: "인스타그램", required: false, width: 14, hint: "아이디만(@는 있어도 된다)" },
  { key: "hoursWeekday", header: "평일 영업시간", required: false, width: 14, example: "11:00-21:00", hint: "월~금. 10:00-21:00 형식. 요일마다 다르면 비워 두고 등록 후 편집에서" },
  { key: "hoursWeekend", header: "주말 영업시간", required: false, width: 14, example: "10:00-22:00", hint: "토·일. 10:00-21:00 형식. 평일·주말은 둘 다 적거나 둘 다 비운다 — 한쪽이 휴무면 휴무일 칸에 적는다" },
  { key: "closedDays", header: "휴무일", required: false, width: 10, example: "월", hint: "예: 월 / 월,화. 그 요일은 휴무로 저장한다" },
  { key: "hoursNote", header: "운영 메모", required: false, width: 20, hint: "브레이크타임, 라스트오더 등" },
  {
    key: "parking", header: "주차", required: false, width: 10, example: "가능",
    options: [
      { label: "가능", value: "AVAILABLE" },
      { label: "불가", value: "UNAVAILABLE" },
      { label: UNKNOWN_LABEL, value: "UNKNOWN" },
    ],
  },
  {
    key: "indoor", header: "실내 동반", required: true, width: 13, example: "실내 가능", hint: "핵심 조건 1",
    options: [
      { label: "실내 가능", value: "ALLOWED" },
      { label: "일부 구역만", value: "PARTIAL_AREA" },
      { label: "야외만", value: "OUTDOOR_ONLY" },
      { label: "실내 불가", value: "NOT_ALLOWED" },
      { label: UNKNOWN_LABEL, value: "UNKNOWN" },
    ],
  },
  {
    key: "maxDogSize", header: "크기 제한", required: true, width: 12, example: "중형견까지", hint: "핵심 조건 2 — 들어갈 수 있는 가장 큰 크기",
    options: [
      { label: "소형견까지", value: "SMALL" },
      { label: "중형견까지", value: "MEDIUM" },
      { label: "대형견까지", value: "LARGE" },
      { label: UNKNOWN_LABEL, value: "UNKNOWN" },
    ],
  },
  {
    key: "carrier", header: "이동장·유모차", required: true, width: 14, example: "필요 없음", hint: "핵심 조건 3",
    options: [
      { label: "필요 없음", value: "NOT_REQUIRED" },
      { label: "실내에서만 필요", value: "REQUIRED_INDOOR" },
      { label: "항상 필요", value: "REQUIRED_ALWAYS" },
      { label: UNKNOWN_LABEL, value: "UNKNOWN" },
    ],
  },
  {
    key: "leash", header: "목줄", required: false, width: 11, example: "필수",
    options: [
      { label: "필수", value: "REQUIRED" },
      { label: "일부 구역만", value: "PARTIAL_AREA" },
      { label: "필요 없음", value: "NOT_REQUIRED" },
      { label: UNKNOWN_LABEL, value: "UNKNOWN" },
    ],
  },
  {
    key: "muzzle", header: "입마개", required: false, width: 11,
    options: [
      { label: "필수", value: "REQUIRED" },
      { label: "조건부", value: "CONDITIONAL" },
      { label: "필요 없음", value: "NOT_REQUIRED" },
      { label: UNKNOWN_LABEL, value: "UNKNOWN" },
    ],
  },
  { key: "cautions", header: "주의사항", required: false, width: 24, example: "의자 위 금지", hint: "매너벨트, 마리 수 제한 등" },
  {
    key: "verificationMethod", header: "확인 방법", required: true, width: 17, example: "전화 문의",
    options: [
      { label: "전화 문의", value: "PHONE" },
      { label: "SNS / 인스타 DM", value: "DM" },
      { label: "홈페이지 / 공지 확인", value: "WEBSITE" },
      { label: "현장 방문", value: "ON_SITE" },
    ],
  },
  { key: "verifiedAt", header: "확인일", required: true, width: 12, example: "2026-12-08", hint: "실제로 물어보거나 본 날(YYYY-MM-DD). 목록을 조회한 날이 아니다" },
  { key: "verificationNote", header: "확인 메모", required: false, width: 20, example: "사장님 통화" },
  { key: "sourceUrl", header: "출처 링크", required: false, width: 20, hint: "공지·게시물 주소" },
];

/** 예시 줄인지 — 지우지 않고 올려도 등록되지 않게 이름으로 알아본다. */
export const EXAMPLE_NAME = IMPORT_COLUMNS[0].example;

/** 한 번에 받는 데이터 줄 수(계획 X5). 주소 변환 호출 수도 이만큼이다. */
export const MAX_IMPORT_ROWS = 50;

/**
 * 올릴 수 있는 파일 크기. 서버 액션 본문 기본 한도(1MB) 안쪽이다 — 넘으면 액션에 닿기 전에
 * 막혀 안내 문구를 못 보이므로, 화면이 보내기 전에 같은 값으로 먼저 본다. 50줄 양식은 수십 KB다.
 */
export const MAX_IMPORT_FILE_BYTES = 900 * 1024;

/** 지역 칸의 선택지는 DB에 있는 지역 이름이다. */
export function withRegionOptions(regionNames: readonly string[]): readonly ImportColumn[] {
  return IMPORT_COLUMNS.map((column) =>
    column.key === "region"
      ? { ...column, options: regionNames.map((name) => ({ label: name, value: name })) }
      : column,
  );
}

export function headerText(column: ImportColumn): string {
  return column.required ? `${column.header}*` : column.header;
}
