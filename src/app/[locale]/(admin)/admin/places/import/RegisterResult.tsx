"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CellProblem } from "@/lib/places/import-sheet/parse";

import type { RegisterImportResult } from "./actions";

interface RegisterResultProps {
  result: RegisterImportResult;
  problemText: (problem: CellProblem) => string;
}

/** ④ 등록 결과: 등록된 곳 편집 링크 + 실패한 줄과 이유. */
export default function RegisterResult({ result, problemText }: RegisterResultProps) {
  const t = useTranslations("admin.placeImport");

  if (result.status === "forbidden") {
    return (
      <p role="alert" className="text-sm text-danger">
        {t("fileError.forbidden")}
      </p>
    );
  }

  return (
    <section role="status" className="space-y-4 rounded-xl border border-border bg-surface p-5 shadow-sm">
      <h2 className="font-semibold text-content">
        {t("resultTitle", { created: result.created.length, failed: result.failed.length })}
      </h2>
      {result.created.length > 0 && (
        <ul className="space-y-1 text-sm">
          {result.created.map((place) => (
            <li key={place.id}>
              <Link href={`/admin/places/${place.id}/edit`} className="text-content underline underline-offset-2">
                {place.nameKr}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {result.failed.length > 0 && (
        <ul className="space-y-1 text-sm text-danger">
          {result.failed.map((row) => (
            <li key={row.rowNumber}>
              {t("rowLabel", { row: row.rowNumber })} {row.nameKr}: {row.problems.map(problemText).join(", ")}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-content-secondary">{t("publishHint")}</p>
      <Button asChild className="min-h-11">
        <Link href="/admin/places">{t("backToList")}</Link>
      </Button>
    </section>
  );
}
