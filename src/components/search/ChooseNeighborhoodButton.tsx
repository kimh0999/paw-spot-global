"use client";

import NeighborhoodPicker from "@/components/search/NeighborhoodPicker";

/**
 * 본문 문장 안의 `동네 고르기` 버튼. 서버 컴포넌트에서 쓴다 —
 * 서버에서 만든 요소를 `asChild` 트리거로 넘기면 서버 HTML에 그려지지 않아, 버튼을 여기서 만든다.
 */
export default function ChooseNeighborhoodButton({ children }: { children: React.ReactNode }) {
  return (
    <NeighborhoodPicker>
      <button
        type="button"
        className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {children}
      </button>
    </NeighborhoodPicker>
  );
}
