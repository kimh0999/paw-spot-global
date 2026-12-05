export const SCREEN_TABS = [
  { id: "home", label: "홈" },
  { id: "list", label: "목록 + 지도" },
  { id: "detail", label: "상세" },
  { id: "mobile", label: "모바일" },
] as const;

export type PreviewScreen = (typeof SCREEN_TABS)[number]["id"];

export function isPreviewScreen(value: string | undefined): value is PreviewScreen {
  return SCREEN_TABS.some((tab) => tab.id === value);
}
