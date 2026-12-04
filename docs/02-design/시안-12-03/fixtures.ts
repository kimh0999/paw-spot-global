/**
 * 시안 전용 가상 데이터. 실제 매장이 아니며 DB와 무관하다.
 * 사진은 picsum.photos 무작위 이미지(자리 표시용)다.
 */

export type PreviewCategory = "restaurant" | "cafe" | "travel";
export type DogSizeLimit = "small" | "medium" | "large";

export interface PreviewReview {
  author: string;
  dogLabel: string;
  visitedAt: string;
  text: string;
  indoorOk: boolean;
}

export interface PreviewPlace {
  id: string;
  name: string;
  category: PreviewCategory;
  area: string;
  distanceKm: number;
  rating: number;
  reviewCount: number;
  openNow: boolean;
  indoor: boolean;
  carrierRequired: boolean;
  maxSize: DogSizeLimit;
  photos: string[];
  /** 가짜 지도 위 위치(%). */
  pin: { x: number; y: number };
  reviews: PreviewReview[];
}

const photo = (seed: string, w = 800, h = 560) =>
  `https://picsum.photos/seed/${seed}/${w}/${h}`;

export const CATEGORY_LABEL: Record<PreviewCategory, string> = {
  restaurant: "음식점",
  cafe: "카페",
  travel: "여행지",
};

export const SIZE_LABEL: Record<DogSizeLimit, string> = {
  small: "소형견까지",
  medium: "중형견까지",
  large: "대형견 OK",
};

const SAMPLE_REVIEWS: PreviewReview[] = [
  {
    author: "둔산동 보리맘",
    dogLabel: "푸들 · 소형",
    visitedAt: "2주 전",
    text: "실내 자리 바로 안내해 주셨어요. 물그릇도 먼저 챙겨 주셔서 편했어요.",
    indoorOk: true,
  },
  {
    author: "갑천 산책러",
    dogLabel: "보더콜리 · 중형",
    visitedAt: "1달 전",
    text: "주말 점심은 붐벼서 테라스로 앉았어요. 평일엔 실내도 가능하대요.",
    indoorOk: false,
  },
  {
    author: "Daejeon Expat",
    dogLabel: "Shiba · Medium",
    visitedAt: "1달 전",
    text: "Staff were friendly even without much Korean. Leash required inside.",
    indoorOk: true,
  },
];

export const PREVIEW_PLACES: PreviewPlace[] = [
  { id: "p1", name: "숲속 브런치 하우스", category: "restaurant", area: "유성구 봉명동", distanceKm: 0.4, rating: 4.8, reviewCount: 32, openNow: true, indoor: true, carrierRequired: false, maxSize: "large", photos: ["brunch1", "brunch2", "brunch3", "brunch4", "brunch5"].map((s) => photo(s)), pin: { x: 38, y: 42 }, reviews: SAMPLE_REVIEWS },
  { id: "p2", name: "멍멍 테라스 카페", category: "cafe", area: "서구 둔산동", distanceKm: 1.2, rating: 4.6, reviewCount: 18, openNow: true, indoor: true, carrierRequired: false, maxSize: "medium", photos: ["terrace1", "terrace2", "terrace3", "terrace4", "terrace5"].map((s) => photo(s)), pin: { x: 58, y: 30 }, reviews: SAMPLE_REVIEWS },
  { id: "p3", name: "갑천 산책길", category: "travel", area: "유성구 도룡동", distanceKm: 2.1, rating: 4.9, reviewCount: 51, openNow: true, indoor: false, carrierRequired: false, maxSize: "large", photos: ["river1", "river2", "river3", "river4", "river5"].map((s) => photo(s)), pin: { x: 48, y: 62 }, reviews: SAMPLE_REVIEWS },
  { id: "p4", name: "골목 파스타", category: "restaurant", area: "중구 대흥동", distanceKm: 3.4, rating: 4.4, reviewCount: 9, openNow: false, indoor: true, carrierRequired: true, maxSize: "small", photos: ["pasta1", "pasta2", "pasta3", "pasta4", "pasta5"].map((s) => photo(s)), pin: { x: 72, y: 55 }, reviews: SAMPLE_REVIEWS },
  { id: "p5", name: "로스터리 오월", category: "cafe", area: "서구 탄방동", distanceKm: 1.8, rating: 4.7, reviewCount: 24, openNow: true, indoor: true, carrierRequired: false, maxSize: "large", photos: ["roastery1", "roastery2", "roastery3", "roastery4", "roastery5"].map((s) => photo(s)), pin: { x: 25, y: 25 }, reviews: SAMPLE_REVIEWS },
  { id: "p6", name: "한밭 수목원 잔디광장", category: "travel", area: "서구 만년동", distanceKm: 2.6, rating: 4.5, reviewCount: 40, openNow: true, indoor: false, carrierRequired: false, maxSize: "large", photos: ["garden1", "garden2", "garden3", "garden4", "garden5"].map((s) => photo(s)), pin: { x: 62, y: 74 }, reviews: SAMPLE_REVIEWS },
  { id: "p7", name: "화덕 피자 공방", category: "restaurant", area: "유성구 궁동", distanceKm: 0.9, rating: 4.3, reviewCount: 12, openNow: true, indoor: true, carrierRequired: true, maxSize: "medium", photos: ["pizza1", "pizza2", "pizza3", "pizza4", "pizza5"].map((s) => photo(s)), pin: { x: 30, y: 66 }, reviews: SAMPLE_REVIEWS },
  { id: "p8", name: "디저트 정원", category: "cafe", area: "중구 은행동", distanceKm: 4.0, rating: 4.6, reviewCount: 15, openNow: false, indoor: false, carrierRequired: false, maxSize: "medium", photos: ["dessert1", "dessert2", "dessert3", "dessert4", "dessert5"].map((s) => photo(s)), pin: { x: 80, y: 38 }, reviews: SAMPLE_REVIEWS },
];
