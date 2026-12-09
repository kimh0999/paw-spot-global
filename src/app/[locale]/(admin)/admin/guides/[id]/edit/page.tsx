import { notFound } from "next/navigation";

import DogGuideForm from "@/components/admin/guides/DogGuideForm";
import { guideRowToFormValues } from "@/components/admin/guides/dog-guide-form-values";
import { todayInServiceZone } from "@/lib/dates/service-day";
import { isGuideVisible, matchGuide } from "@/lib/guides/matching";
import { getDogsForGuidePreview, getGuideForAdmin, toGuideForMatching } from "@/lib/guides/queries";
import { listRegions } from "@/lib/regions/queries";
import { updateDogGuideAction } from "../../actions";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}

export default async function EditDogGuidePage({ params, searchParams }: Props) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const row = await getGuideForAdmin(id);
  if (!row) notFound();

  const [regions, dogs] = await Promise.all([listRegions("ko"), getDogsForGuidePreview()]);
  const today = todayInServiceZone(new Date());
  const guide = toGuideForMatching(row);
  const matchedCount = dogs.filter((dog) => matchGuide(guide, dog, dog.regionId, today) !== null).length;
  const visible = isGuideVisible(guide, today);

  return (
    <main className="mx-auto max-w-[720px] px-4 py-8 sm:px-6">
      <h1 className="mb-6 text-xl font-bold text-content">안내 글 수정</h1>
      {saved === "1" && (
        <p role="status" className="mb-4 text-sm text-content">
          저장했습니다.
        </p>
      )}

      {/* 저장된 값 기준이다. 폼에서 고친 조건은 저장한 뒤에 반영된다. */}
      <section className="mb-6 rounded border p-4">
        <h2 className="text-sm font-semibold">이 글을 보는 반려견 (저장된 조건, 오늘 {today} 기준)</h2>
        <p className="mt-2 text-sm text-content-secondary">
          등록된 반려견 {dogs.length}마리 중 {matchedCount}마리에게 맞습니다.
          {visible ? " 지금 이용자에게 보입니다." : " 지금은 이용자에게 보이지 않습니다(초안·확인 365일 초과·보이는 기간 밖)."}
        </p>
      </section>

      <DogGuideForm initial={guideRowToFormValues(row)} regions={regions} action={updateDogGuideAction} submitLabel="저장" />
    </main>
  );
}
