import DogGuideForm from "@/components/admin/guides/DogGuideForm";
import { EMPTY_GUIDE_FORM } from "@/components/admin/guides/dog-guide-form-values";
import { listRegions } from "@/lib/regions/queries";
import { createDogGuideAction } from "../actions";

export default async function NewDogGuidePage() {
  const regions = await listRegions("ko");
  return (
    <main className="mx-auto max-w-[720px] px-4 py-8 sm:px-6">
      <h1 className="mb-6 text-xl font-bold text-content">안내 글 쓰기</h1>
      <DogGuideForm initial={EMPTY_GUIDE_FORM} regions={regions} action={createDogGuideAction} submitLabel="저장" />
    </main>
  );
}
