"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MapPin, X } from "lucide-react";

import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import { searchPlacesForPost } from "@/lib/channel/actions";
import { PLACE_SEARCH_MAX_LENGTH } from "@/lib/channel/constants";
import type { ChannelPlace } from "@/lib/channel/queries";

interface PlacePickerProps {
  value: ChannelPlace | null;
  onChange: (value: ChannelPlace | null) => void;
}

const SEARCH_DELAY_MS = 300;
const MIN_QUERY_LENGTH = 1;

/** 검색이 실패한 까닭. 결과 없음과 따로 보인다. */
type SearchError = "AUTH_REQUIRED" | "FAILED";

/** 글에 장소 하나 연결(K4). 공개 장소 이름 검색 — 고르면 `📍 데오 ×`. */
export default function PlacePicker({ value, onChange }: PlacePickerProps) {
  const t = useTranslations("channel.form");
  const locale = useLocale();
  const inputId = useId();
  const listId = useId();
  const [query, setQuery] = useState("");
  const redirectToLogin = useLoginRedirect();
  const [results, setResults] = useState<ChannelPlace[] | null>(null);
  const [searchError, setSearchError] = useState<SearchError | null>(null);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 검색 차례. 입력이 바뀌거나 고르거나 창이 닫히면 올려서, 늦게 온 이전 응답을 버린다.
  const generation = useRef(0);

  useEffect(
    () => () => {
      generation.current += 1;
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function search(text: string) {
    const current = generation.current;
    startTransition(async () => {
      let next: { places: ChannelPlace[] } | { error: SearchError };
      try {
        const result = await searchPlacesForPost(text, locale);
        if (result.status === "ok") next = { places: result.places };
        else next = { error: result.code === "AUTH_REQUIRED" ? "AUTH_REQUIRED" : "FAILED" };
      } catch {
        next = { error: "FAILED" };
      }
      if (current !== generation.current) return;
      setResults("places" in next ? next.places : null);
      setSearchError("error" in next ? next.error : null);
    });
  }

  function changeQuery(next: string) {
    setQuery(next);
    generation.current += 1;
    setSearchError(null);
    if (timer.current) clearTimeout(timer.current);
    if (next.trim().length < MIN_QUERY_LENGTH) {
      setResults(null);
      return;
    }
    timer.current = setTimeout(() => search(next), SEARCH_DELAY_MS);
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
        maxLength={PLACE_SEARCH_MAX_LENGTH}
        placeholder={t("placeSearch")}
        aria-controls={listId}
        autoComplete="off"
        onChange={(event) => changeQuery(event.target.value)}
        className="h-11 rounded-lg border border-border-control bg-surface px-3 text-sm text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div id={listId} aria-live="polite">
        {isPending && <p className="text-xs text-content-muted">{t("placeSearching")}</p>}
        {!isPending && searchError && (
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-danger">
            {t(searchError === "AUTH_REQUIRED" ? "placeSearchLogin" : "placeSearchFailed")}
            <button
              type="button"
              onClick={searchError === "AUTH_REQUIRED" ? redirectToLogin : () => search(query)}
              className="inline-flex min-h-11 items-center font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(searchError === "AUTH_REQUIRED" ? "placeSearchLoginAction" : "placeSearchRetry")}
            </button>
          </p>
        )}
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
                    generation.current += 1;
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
