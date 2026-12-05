import { Skeleton } from "@/components/ui/skeleton";

/** 홈 첫 섹션의 카드 수와 같게 둔다 — 2열이면 두 줄, lg 4열이면 한 줄이 찬다. */
const SKELETON_CARD_COUNT = 4;

/**
 * 공개 라우트 공통 대기 화면.
 *
 * 문구를 넣지 않는다 — 짧게 지나가는 화면에 번역문이 깜빡이면 오히려 눈에 걸린다.
 * 목록·상세처럼 기다림이 길고 모양이 다른 화면은 각자 loading.tsx를 둔다.
 * 자리표시는 대신할 요소의 구조·크기·radius를 따른다 (DESIGN.md §7 Initial loading) —
 * 홈의 필터 줄 → 섹션 제목·부제 → 사진 카드(4:3 + 이름·메타·칩 세 줄) 2열 / lg 4열.
 */
export default function PublicLoading() {
  return (
    <div className="mx-auto max-w-[1440px] px-6 pb-16 pt-6 lg:px-10" aria-busy="true">
      <div className="flex gap-6">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-12 w-14 rounded-md" />
        ))}
      </div>
      <div className="mt-5 flex gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-11 w-20 rounded-full" />
        ))}
      </div>

      <Skeleton className="mt-8 h-7 w-64 rounded-sm" />
      <Skeleton className="mt-2 h-4 w-48 rounded-sm" />
      <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
        {Array.from({ length: SKELETON_CARD_COUNT }, (_, i) => (
          <li key={i}>
            <Skeleton className="aspect-[4/3] w-full rounded-card" />
            <Skeleton className="mt-3 h-5 w-3/4 rounded-sm" />
            <Skeleton className="mt-1.5 h-4 w-1/2 rounded-sm" />
            <Skeleton className="mt-2 h-6 w-full rounded-full" />
          </li>
        ))}
      </ul>
    </div>
  );
}
