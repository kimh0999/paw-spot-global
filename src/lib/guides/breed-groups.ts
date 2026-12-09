/**
 * 안내 대상의 견종 **묶음**. 안내 글은 개별 견종이 아니라 묶음 코드(`DogGuide.breedGroups`)로 대상을 고른다 —
 * 묶음에 견종을 더하면 그 묶음을 쓰는 글이 모두 따라온다.
 *
 * 목록 안 견종 code(`src/lib/dogs/breeds.ts`)만 쓴다. 기타의 직접 입력(`breedCustom`)으로는 판정하지 않는다(계획 §6 V5).
 */
export const BREED_GROUPS = {
  /** 단두종 — 더위·비행기 화물칸에 취약하다. */
  brachycephalic: ["pug", "french_bulldog", "bulldog", "boston_terrier", "pekingese", "shih_tzu"],
} as const satisfies Record<string, readonly string[]>;

export type BreedGroup = keyof typeof BREED_GROUPS;

export function isBreedGroup(value: string): value is BreedGroup {
  return Object.hasOwn(BREED_GROUPS, value);
}

/** 견종 code가 속한 묶음. 없거나 목록 밖이면 빈 배열. */
export function breedGroupsOf(breedCode: string | null): BreedGroup[] {
  if (!breedCode) return [];
  return (Object.keys(BREED_GROUPS) as BreedGroup[]).filter((group) =>
    (BREED_GROUPS[group] as readonly string[]).includes(breedCode),
  );
}
