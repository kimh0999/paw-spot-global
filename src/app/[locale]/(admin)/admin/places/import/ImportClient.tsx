"use client";

import { useActionState, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Download, LoaderCircle, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MAX_IMPORT_FILE_BYTES } from "@/lib/places/import-sheet/columns";

import { previewImport, type PreviewImportState } from "./actions";
import ImportPreview from "./ImportPreview";

interface ImportClientProps {
  /** 양식 내려받기 주소(route handler). locale을 포함한다. */
  templateHref: string;
  /** 서버에 주소 변환 키가 있는가. 없으면 위도·경도 칸이 필요하다고 미리 알린다. */
  geocodingConfigured: boolean;
}

const STEP_CLASS = "rounded-xl border border-border bg-surface p-5 shadow-sm";

/** ① 양식 내려받기 → ② 올리기 → ③ 미리보기(`ImportPreview`)·④ 등록. */
export default function ImportClient({ templateHref, geocodingConfigured }: ImportClientProps) {
  const t = useTranslations("admin.placeImport");
  const [state, formAction, isPreviewing] = useActionState<PreviewImportState, FormData>(previewImport, {
    status: "idle",
  });
  // 너무 큰 파일은 보내면 서버 액션 한도에서 막혀 안내를 못 보인다 — 보내기 전에 여기서 막는다.
  const [isTooLarge, setIsTooLarge] = useState(false);

  function blockOversizedFile(event: FormEvent<HTMLFormElement>) {
    const file = new FormData(event.currentTarget).get("file");
    const tooLarge = file instanceof File && file.size > MAX_IMPORT_FILE_BYTES;
    setIsTooLarge(tooLarge);
    if (tooLarge) event.preventDefault();
  }

  return (
    <div className="space-y-6">
      <section className={STEP_CLASS}>
        <h2 className="font-semibold text-content">{t("step1")}</h2>
        <p className="mt-1 text-sm text-content-secondary">{t("step1Help")}</p>
        <Button variant="outline" asChild className="mt-3 min-h-11">
          {/* 파일 응답이라 클라이언트 이동이 아니라 일반 링크로 받는다. */}
          <a href={templateHref} download>
            <Download className="size-4" aria-hidden="true" />
            {t("downloadTemplate")}
          </a>
        </Button>
      </section>

      <section className={STEP_CLASS}>
        <h2 className="font-semibold text-content">{t("step2")}</h2>
        {!geocodingConfigured && (
          <p role="note" className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-content">
            {t("geocodingMissing")}
          </p>
        )}
        <form action={formAction} onSubmit={blockOversizedFile} className="mt-3 flex flex-wrap items-center gap-3">
          <label htmlFor="import-file" className="sr-only">
            {t("fileLabel")}
          </label>
          <input
            id="import-file"
            name="file"
            type="file"
            required
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="min-h-11 max-w-full text-sm text-content file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-border-control file:bg-surface file:px-4 file:text-sm file:font-medium"
          />
          <Button type="submit" disabled={isPreviewing} className="min-h-11">
            {isPreviewing ? (
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Upload className="size-4" aria-hidden="true" />
            )}
            {isPreviewing ? t("uploading") : t("upload")}
          </Button>
        </form>
        {isTooLarge && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t("fileError.tooLarge")}
          </p>
        )}
        {!isTooLarge && state.status === "fileError" && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t(`fileError.${state.error}`)}
          </p>
        )}
      </section>

      {state.status === "preview" && (
        // 새 파일을 올리면 고른 줄·등록 결과를 처음부터 다시 잡는다.
        <ImportPreview key={state.rows.map((row) => `${row.rowNumber}:${row.status}`).join(",")} rows={state.rows} />
      )}
    </div>
  );
}
