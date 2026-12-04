import { Globe, MapPin, PawPrint, Search } from "lucide-react";

/** 에어비앤비식 상단: 로고 · 3칸 검색 알약 · 계정. */
export default function PreviewHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-canvas">
      <div className="mx-auto flex h-20 max-w-[1440px] items-center gap-6 px-6 lg:px-10">
        <span className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-primary">
          <PawPrint className="size-7" aria-hidden />
          Paw Spot
        </span>

        <div className="mx-auto hidden items-center rounded-full border border-border bg-canvas shadow-sm md:flex">
          <span className="flex flex-col px-6 py-2">
            <span className="text-xs font-semibold text-content">동네</span>
            <span className="flex items-center gap-1 text-sm text-content-muted">
              <MapPin className="size-3.5" aria-hidden /> 유성구 봉명동
            </span>
          </span>
          <span className="h-8 w-px bg-border" />
          <span className="flex flex-col px-6 py-2">
            <span className="text-xs font-semibold text-content">우리 강아지</span>
            <span className="text-sm text-content-muted">중형견 · 1마리</span>
          </span>
          <span className="h-8 w-px bg-border" />
          <span className="flex flex-col py-2 pl-6 pr-2">
            <span className="text-xs font-semibold text-content">어디로?</span>
            <span className="text-sm text-content-muted">카페, 음식점, 산책로</span>
          </span>
          <span className="m-2 grid size-11 place-items-center rounded-full bg-primary text-primary-foreground">
            <Search className="size-4" aria-hidden />
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <span className="flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-content">
            <Globe className="size-4" aria-hidden /> 한국어
          </span>
          <span className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-content">
            로그인
          </span>
        </div>
      </div>
    </header>
  );
}
