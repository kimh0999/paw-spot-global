import type { MyPlaceVisit } from "@/lib/reviews/queries";

/** 보는 사람. 로그인하지 않았으면 null — 쓰기·신고는 로그인으로 보낸다. */
export interface ReviewViewer {
  nickname: string | null;
  dogs: { id: string; name: string }[];
  /** 이 장소의 내 방문 기록. 후기 창을 날짜에 맞춰 채운다. */
  myVisits: MyPlaceVisit[];
  /** 한국 기준 오늘(`YYYY-MM-DD`). 서버가 정한다. */
  today: string;
}

/** 후기 창이 무엇을 고치는가. `new`는 날짜·반려견부터 묻고, `visit`은 그 기록의 후기만 묻는다. */
export type ReviewTarget = { kind: "new" } | { kind: "visit"; visit: MyPlaceVisit };
