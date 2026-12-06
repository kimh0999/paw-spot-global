import type { CarrierStrollerPolicy, IndoorPolicy, MaxDogSize } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";

/** 대기열 한 화면에 보이는 최대 건수. 오래된 것부터 처리한다. */
const OPEN_CORRECTION_LIMIT = 100;

export interface OpenCorrection {
  id: string;
  createdAt: Date;
  place: { id: string; nameKr: string; nameEn: string | null };
  /** 지금 장소 조건. 조건 행이 없으면 null. */
  current: {
    indoor: IndoorPolicy;
    maxDogSize: MaxDogSize;
    carrierStrollerPolicy: CarrierStrollerPolicy;
  } | null;
  proposed: {
    indoor: IndoorPolicy | null;
    maxDogSize: MaxDogSize | null;
    carrierStrollerPolicy: CarrierStrollerPolicy | null;
  };
}

/** 관리자 재확인 대기열 = 아직 확인하지 않은(`recheckedAt` NULL) 제안. 보낸 사람은 싣지 않는다. */
export async function listOpenCorrections(): Promise<OpenCorrection[]> {
  const rows = await prisma.placeCorrection.findMany({
    where: { recheckedAt: null },
    orderBy: { createdAt: "asc" },
    take: OPEN_CORRECTION_LIMIT,
    select: {
      id: true,
      createdAt: true,
      indoor: true,
      maxDogSize: true,
      carrierStrollerPolicy: true,
      place: {
        select: {
          id: true,
          nameKr: true,
          nameEn: true,
          condition: { select: { indoor: true, maxDogSize: true, carrierStrollerPolicy: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    place: { id: row.place.id, nameKr: row.place.nameKr, nameEn: row.place.nameEn },
    current: row.place.condition,
    proposed: {
      indoor: row.indoor,
      maxDogSize: row.maxDogSize,
      carrierStrollerPolicy: row.carrierStrollerPolicy,
    },
  }));
}

export function countOpenCorrections(): Promise<number> {
  return prisma.placeCorrection.count({ where: { recheckedAt: null } });
}
