import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { isGeocodingConfigured } from "@/lib/geo/geocode";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { MAX_IMPORT_ROWS } from "@/lib/places/import-sheet/columns";

import ImportClient from "./ImportClient";

interface Props {
  params: Promise<{ locale: string }>;
}

/** 엑셀로 장소 등록 (설계 `docs/02-design/엑셀-장소-일괄-등록.design.md` §5-1). */
export default async function PlaceImportPage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const t = await getTranslations({ locale, namespace: "admin.placeImport" });

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
          <p className="mt-1 text-sm text-content-secondary">{t("description", { max: MAX_IMPORT_ROWS })}</p>
        </div>
        <Link href="/admin/places" className="shrink-0 text-sm text-content-secondary transition-colors hover:text-content">
          ← {t("backToList")}
        </Link>
      </div>
      <ImportClient templateHref={`/${locale}/admin/places/import/template`} geocodingConfigured={isGeocodingConfigured()} />
    </main>
  );
}
