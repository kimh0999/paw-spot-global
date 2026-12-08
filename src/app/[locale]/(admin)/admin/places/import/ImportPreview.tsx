"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { IMPORT_COLUMNS } from "@/lib/places/import-sheet/columns";
import type { CellProblem } from "@/lib/places/import-sheet/parse";
import type { ImportRowResult, ImportRowStatus } from "@/lib/places/import-sheet/validate";

import { registerImport, type RegisterImportResult } from "./actions";
import RegisterResult from "./RegisterResult";

const HEADER_BY_KEY = new Map(IMPORT_COLUMNS.map((column) => [column.key, column.header]));

const STATUS_BADGE: Record<ImportRowStatus, string> = {
  ready: "bg-success-soft text-success",
  duplicate: "bg-warning-soft text-warning",
  error: "bg-danger-soft text-danger",
};

/** ③ 미리보기 → ④ 등록. 초록 줄은 기본 선택, 노란 줄은 사람이 골라야 들어간다, 빨간 줄은 고를 수 없다. */
export default function ImportPreview({ rows }: { rows: ImportRowResult[] }) {
  const t = useTranslations("admin.placeImport");
  const [selected, setSelected] = useState(
    () => new Set(rows.filter((row) => row.status === "ready").map((row) => row.rowNumber)),
  );
  const [result, setResult] = useState<RegisterImportResult | null>(null);
  const [isRegistering, startRegister] = useTransition();

  const counts = { ready: 0, duplicate: 0, error: 0 };
  for (const row of rows) counts[row.status] += 1;

  function toggle(rowNumber: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(rowNumber)) next.delete(rowNumber);
      else next.add(rowNumber);
      return next;
    });
  }

  function problemText(problem: CellProblem) {
    const message = t(`problem.${problem.code}`, { value: problem.value ?? "" });
    const header = problem.column ? HEADER_BY_KEY.get(problem.column) : null;
    return header ? `${header}: ${message}` : message;
  }

  function register() {
    const payload = rows.flatMap((row) =>
      selected.has(row.rowNumber) && row.status !== "error" && row.location
        ? [{ rowNumber: row.rowNumber, cells: row.cells, location: row.location }]
        : [],
    );
    startRegister(async () => setResult(await registerImport(payload)));
  }

  if (result) return <RegisterResult result={result} problemText={problemText} />;

  function notes(row: ImportRowResult) {
    return (
      <>
        {row.problems.map((problem) => (
          <li key={`${problem.column ?? "row"}:${problem.code}`} className="text-danger">
            {problemText(problem)}
          </li>
        ))}
        {row.sameAsRow !== null && <li className="text-warning">{t("sameAsRow", { row: row.sameAsRow })}</li>}
        {row.duplicates.map((place) => (
          <li key={place.id} className="text-warning">
            {t("existingPlace")}{" "}
            <Link href={`/admin/places/${place.id}/edit`} className="underline underline-offset-2">
              {place.nameKr}
            </Link>
          </li>
        ))}
        {row.geocodeCandidates > 1 && <li className="text-content-secondary">{t("manyCandidates")}</li>}
      </>
    );
  }

  function checkbox(row: ImportRowResult) {
    return (
      <input
        type="checkbox"
        className="size-5"
        aria-label={t("selectRow", { row: row.rowNumber })}
        checked={selected.has(row.rowNumber)}
        disabled={row.status === "error" || isRegistering}
        onChange={() => toggle(row.rowNumber)}
      />
    );
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-surface p-5 shadow-sm" aria-labelledby="import-preview-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="import-preview-title" className="font-semibold text-content">
            {t("step3")}
          </h2>
          <p className="mt-1 text-sm text-content-secondary">
            {t("summary", { ready: counts.ready, duplicate: counts.duplicate, error: counts.error })}
          </p>
        </div>
        <Button onClick={register} disabled={selected.size === 0 || isRegistering} className="min-h-11">
          {isRegistering && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {isRegistering ? t("registering") : t("register", { count: selected.size })}
        </Button>
      </div>
      <p className="text-sm text-content-secondary">{t("draftNote")}</p>

      {/* 넓은 화면: 표 */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-content-secondary">
            <tr>
              <th className="w-10 px-2 py-2">
                <span className="sr-only">{t("col.select")}</span>
              </th>
              <th className="px-2 py-2 font-medium">{t("col.row")}</th>
              <th className="px-2 py-2 font-medium">{t("col.status")}</th>
              <th className="px-2 py-2 font-medium">{t("col.name")}</th>
              <th className="px-2 py-2 font-medium">{t("col.category")}</th>
              <th className="px-2 py-2 font-medium">{t("col.address")}</th>
              <th className="whitespace-nowrap px-2 py-2 font-medium">{t("col.core")}</th>
              <th className="px-2 py-2 font-medium">{t("col.notes")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.rowNumber} className="align-top">
                <td className="px-2 py-3">{checkbox(row)}</td>
                <td className="px-2 py-3 text-content-secondary">{row.rowNumber}</td>
                <td className="px-2 py-3">
                  <Badge className={STATUS_BADGE[row.status]}>{t(`status.${row.status}`)}</Badge>
                </td>
                <td className="px-2 py-3 font-medium text-content">{row.cells.nameKr || "—"}</td>
                <td className="px-2 py-3 text-content-secondary">{row.cells.category || "—"}</td>
                <td className="max-w-xs px-2 py-3 text-content-secondary">
                  <p>{row.cells.address || "—"}</p>
                  {row.geocodedAddress && row.geocodedAddress !== row.cells.address && (
                    <p className="text-xs text-content-muted">{t("foundAddress", { address: row.geocodedAddress })}</p>
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-3 text-content-secondary">{t("coreCount", { count: row.coreConfirmed })}</td>
                <td className="px-2 py-3">
                  <ul className="space-y-1 text-xs">{notes(row)}</ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 좁은 화면: 줄마다 카드 */}
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li key={row.rowNumber} className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-center gap-3">
              {checkbox(row)}
              <Badge className={STATUS_BADGE[row.status]}>{t(`status.${row.status}`)}</Badge>
              <span className="text-xs text-content-muted">{t("rowLabel", { row: row.rowNumber })}</span>
            </div>
            <p className="font-medium text-content">{row.cells.nameKr || "—"}</p>
            <p className="text-sm text-content-secondary">
              {[row.cells.category, row.cells.address].filter(Boolean).join(" · ")}
            </p>
            {row.geocodedAddress && row.geocodedAddress !== row.cells.address && (
              <p className="text-xs text-content-muted">{t("foundAddress", { address: row.geocodedAddress })}</p>
            )}
            <p className="text-xs text-content-secondary">{t("coreCount", { count: row.coreConfirmed })}</p>
            <ul className="space-y-1 text-xs">{notes(row)}</ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
