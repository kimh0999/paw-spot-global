/**
 * `actions.ts`는 `"use server"` 파일이라 async 함수 외의 값을 export할 수 없다.
 * 폼 상태 타입과 초기값은 여기 둔다 (병원 폼과 같은 규칙).
 */
export type DogGuideFormState =
  | { status: "idle" }
  | { status: "success"; guideId: string }
  | { status: "error"; message: string; issues?: string[] };

export const DOG_GUIDE_FORM_INITIAL: DogGuideFormState = { status: "idle" };
