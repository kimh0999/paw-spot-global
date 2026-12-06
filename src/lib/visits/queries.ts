import type { Category } from "@prisma/client";

import { fromDateColumn } from "@/lib/dates/service-day";
import { prisma } from "@/lib/db/prisma";
import type { MonthlyVisit } from "@/lib/dogs/monthly";
import { publicImageFields, type ImageAttributionDisplay } from "@/lib/places/image-attribution";
import { imageAttributionSelect, isPublicPlace } from "@/lib/places/queries";

export interface DogVisit extends MonthlyVisit {
  category: Category;
  place: {
    id: string;
    nameKr: string;
    nameEn: string | null;
    /** 공개 장소일 때만 상세 링크와 사진을 보인다. */
    isPublic: boolean;
    thumbnailUrl: string | null;
    imageAttribution: ImageAttributionDisplay | null;
  };
  /** 이 기록에 함께 연결된 **다른** 반려견 이름. 삭제 안내에 쓴다(설계서 §9-5). */
  otherDogNames: string[];
}

/**
 * 한 반려견의 방문 기록 전체(본인 기록만). 도장은 전체 기록에서 정해야 하므로 달로 자르지 않는다.
 * 반려견 한 마리의 개인 기록이라 수가 작다. 반려견 소유 확인은 부르는 쪽이 먼저 한다.
 */
export async function listDogVisits(userId: string, dogId: string): Promise<DogVisit[]> {
  const rows = await prisma.placeVisit.findMany({
    where: { userId, dogs: { some: { dogId } } },
    orderBy: [{ visitedOn: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      visitedOn: true,
      createdAt: true,
      place: {
        select: {
          id: true,
          nameKr: true,
          nameEn: true,
          category: true,
          visibility: true,
          thumbnailUrl: true,
          imageAttribution: { select: imageAttributionSelect },
          verifications: { select: { id: true }, take: 1 },
        },
      },
      dogs: {
        where: { dogId: { not: dogId } },
        select: { dog: { select: { name: true } } },
      },
    },
  });

  return rows.map((row) => {
    const isPublic = isPublicPlace(row.place);
    const image = isPublic
      ? publicImageFields(row.place.thumbnailUrl, row.place.imageAttribution)
      : { thumbnailUrl: null, imageAttribution: null };
    return {
      id: row.id,
      visitedOn: fromDateColumn(row.visitedOn),
      createdAt: row.createdAt,
      category: row.place.category,
      place: {
        id: row.place.id,
        nameKr: row.place.nameKr,
        nameEn: row.place.nameEn,
        isPublic,
        ...image,
      },
      otherDogNames: row.dogs.map((link) => link.dog.name),
    };
  });
}
