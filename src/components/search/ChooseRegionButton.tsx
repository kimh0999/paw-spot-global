"use client";

import RegionPicker from "@/components/search/RegionPicker";

/**
 * 본문 문장 안의 `지역 고르기` 버튼. 서버 컴포넌트에서 쓴다 —
 * 서버에서 만든 요소를 `asChild` 트리거로 넘기면 서버 HTML에 그려지지 않아, 버튼을 여기서 만든다.
 */
interface ChooseRegionButtonProps {
  children: React.ReactNode;
  /** `내 위치 사용` 없이 지역만 고른다(동네 이야기). */
  regionOnly?: boolean;
}

export default function ChooseRegionButton({ children, regionOnly = false }: ChooseRegionButtonProps) {
  return (
    <RegionPicker regionOnly={regionOnly}>
      <button
        type="button"
        className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {children}
      </button>
    </RegionPicker>
  );
}
