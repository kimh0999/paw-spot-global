/** 기록 줄 메뉴가 다루는 한 건. 서버 목록(`DogVisit`)에서 화면에 필요한 것만 추린다. */
export interface VisitRowData {
  id: string;
  placeName: string;
  /** `YYYY-MM-DD` */
  visitedOn: string;
  /** 이 기록에 연결된 반려견 id 전체(이 화면 반려견 포함). */
  dogIds: string[];
  otherDogNames: string[];
}

/** 고치기 대화상자에 필요한, 줄마다 같은 값. 페이지가 한 번 만든다. */
export interface VisitEditContext {
  /** 내 반려견 전체(고를 수 있는 반려견). */
  dogs: { id: string; name: string }[];
  /** 지금 보고 있는 반려견. 고친 기록에서 빠지면 줄이 사라진다고 알린다. */
  currentDog: { id: string; name: string };
  /** 지금 보고 있는 달 `YYYY-MM`. 다른 달로 옮기면 줄이 사라진다고 알린다. */
  month: string;
  /** 한국 기준 오늘(`YYYY-MM-DD`). 서버가 정한다. */
  today: string;
}
