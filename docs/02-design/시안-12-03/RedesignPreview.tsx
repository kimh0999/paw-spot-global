"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

import DetailScreen from "./DetailScreen";
import { PREVIEW_PLACES } from "./fixtures";
import HomeScreen from "./HomeScreen";
import ListMapScreen from "./ListMapScreen";
import MobileScreens from "./MobileScreens";
import PreviewHeader from "./PreviewHeader";
import { SCREEN_TABS, type PreviewScreen } from "./screens";

interface RedesignPreviewProps {
  initialScreen: PreviewScreen;
}

/** 시안 화면 전환 셸. 상단 검은 띠는 시안 조작용이며 실제 디자인이 아니다. */
export default function RedesignPreview({ initialScreen }: RedesignPreviewProps) {
  const [screen, setScreen] = useState<PreviewScreen>(initialScreen);
  const [placeId, setPlaceId] = useState(PREVIEW_PLACES[0].id);
  const place = PREVIEW_PLACES.find((p) => p.id === placeId) ?? PREVIEW_PLACES[0];

  const openDetail = (id: string) => {
    setPlaceId(id);
    setScreen("detail");
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-canvas">
      <div className="flex h-14 items-center gap-2 bg-content px-6 text-canvas">
        <span className="mr-4 text-sm font-bold">디자인 시안 (임시)</span>
        {SCREEN_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setScreen(tab.id)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-semibold",
              screen === tab.id ? "bg-canvas text-content" : "text-canvas/80 hover:text-canvas",
            )}
          >
            {tab.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-canvas/60">가상 데이터 · 사진은 자리 표시용</span>
      </div>

      {screen !== "mobile" && <PreviewHeader />}
      {screen === "home" && <HomeScreen onSelectPlace={openDetail} />}
      {screen === "list" && <ListMapScreen onOpenDetail={openDetail} />}
      {screen === "detail" && <DetailScreen place={place} onBack={() => setScreen("list")} />}
      {screen === "mobile" && <MobileScreens />}
    </div>
  );
}
