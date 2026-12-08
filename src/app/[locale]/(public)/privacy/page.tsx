import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import Header from "@/components/Header";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { getPrivacyContact, privacySections } from "@/lib/legal/privacy";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const t = await getTranslations({ locale, namespace: "privacy" });
  return { title: t("title") };
}

/** 개인정보 처리방침. 책임자·연락처·시행일이 설정되기 전에는 열지 않는다(`getPrivacyContact`). */
export default async function PrivacyPage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const contact = getPrivacyContact();
  if (!contact) notFound();

  const t = await getTranslations({ locale, namespace: "privacy" });
  const sections = privacySections(locale, contact);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
        <p className="mt-2 text-sm text-content-secondary">{t("intro")}</p>
        <p className="mt-1 text-sm text-content-muted">{t("effectiveDate", { date: contact.effectiveDate })}</p>

        <div className="mt-8 space-y-8">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-lg font-bold text-content">{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="mt-2 text-sm leading-relaxed text-content-secondary">
                  {paragraph}
                </p>
              ))}
              {section.items && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-content-secondary">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
