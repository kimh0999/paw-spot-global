"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapPin, X } from "lucide-react";

import { searchPlacesForPost } from "@/lib/channel/actions";
import type { ChannelPlace } from "@/lib/channel/queries";

interface PlacePickerProps {
  value: ChannelPlace | null;
  onChange: (value: ChannelPlace | null) => void;
}

const SEARCH_DELAY_MS = 300;
const MIN_QUERY_LENGTH = 1;

/** 글에 장소 하나 연결(K4). 공개 장소 이름 검색 — 고르면 `📍 데오 ×`. */
export default function PlacePicker({ value, onChange }: PlacePickerProps) {
  const t = useTranslations("channel.form");
  const locale = useLocale();
  const inputId = useId();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ChannelPlace[] | null>(null);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function changeQuery(next: string) {
    setQuery(next);
    if (timer.current) clearTimeout(timer.current);
    if (next.trim().length < MIN_QUERY_LENGTH) {
      setResults(null);
      return;
    }
    timer.current = setTimeout(() => {
      startTransition(async () => {
        try {
          const result = await searchPlacesForPost(next, locale);
          setResults(result.status === "ok" ? result.places : []);
        } catch {
          setResults([]);
        }
      });
    }, SEARCH_DELAY_MS);
  }

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-content">{t("place")}</span>
        <span className="inline-flex min-h-11 w-fit items-center gap-1 rounded-full border border-border-control bg-surface pl-3 text-sm text-content">
          <MapPin size={16} strokeWidth={1.5} aria-hidden="true" />
          {value.name}
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={t("placeRemove", { place: value.name })}
            className="flex h-11 w-11 items-center justify-center rounded-full text-content-muted outline-none hover:text-content focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-content">
        {t("place")}
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        maxLength={40}
        placeholder={t("placeSearch")}
        aria-controls={listId}
        autoComplete="off"
        onChange={(event) => changeQuery(event.target.value)}
        className="h-11 rounded-lg border border-border-control bg-surface px-3 text-sm text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div id={listId} aria-live="polite">
        {isPending && <p className="text-xs text-content-muted">{t("placeSearching")}</p>}
        {!isPending && results !== null && results.length === 0 && (
          <p className="text-xs text-content-muted">{t("placeNoResults")}</p>
        )}
        {!isPending && results && results.length > 0 && (
          <ul className="mt-1 divide-y divide-border rounded-lg border border-border">
            {results.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(place);
                    setQuery("");
                    setResults(null);
                  }}
                  className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm text-content outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <MapPin size={16} strokeWidth={1.5} aria-hidden="true" />
                  {place.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
