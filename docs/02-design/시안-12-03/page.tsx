import { notFound } from "next/navigation";

import RedesignPreview from "./RedesignPreview";
import { isPreviewScreen } from "./screens";

interface PreviewRedesignPageProps {
  searchParams: Promise<{ screen?: string }>;
}

/**
 * 임시 디자인 시안 페이지 (카카오맵 + 에어비앤비 참고).
 *
 * development에서만 열린다. DB를 읽지 않고 fixture만 쓴다.
 * `?screen=home|list|detail|mobile`로 첫 화면을 고른다.
 * 시안 확정 후 이 폴더를 통째로 삭제한다.
 */
export default async function PreviewRedesignPage({ searchParams }: PreviewRedesignPageProps) {
  if (process.env.NODE_ENV === "production") notFound();
  const { screen } = await searchParams;
  return <RedesignPreview initialScreen={isPreviewScreen(screen) ? screen : "home"} />;
}
