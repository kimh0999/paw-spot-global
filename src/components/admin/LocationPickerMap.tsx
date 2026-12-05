"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { isSupportedLocale } from "@/lib/i18n/locale";
import {
  detachFromMap,
  loadNaverMaps,
  onNaverMapsAuthFailure,
  toLatLngLiteral,
} from "@/lib/maps/naver-maps-loader";
import { SERVICE_AREA_CENTER } from "@/lib/places/service-area";

const DEFAULT_ZOOM = 14;
// TODO(global): expose as a bounds prop when the service expands beyond Korea
const LAT_MIN = 33;
const LAT_MAX = 43;
const LNG_MIN = 124;
const LNG_MAX = 132;

function toValidCoords(
  lat: number | null,
  lng: number | null,
): { lat: number; lng: number } | null {
  if (
    lat === null ||
    lng === null ||
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < LAT_MIN ||
    lat > LAT_MAX ||
    lng < LNG_MIN ||
    lng > LNG_MAX
  ) {
    return null;
  }
  return { lat, lng };
}

type LocationPickerMapProps = {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
  disabled?: boolean;
};

export function LocationPickerMap({
  lat,
  lng,
  onChange,
  disabled,
}: LocationPickerMapProps) {
  const t = useTranslations("admin.places.locationPicker");

  const rawLocale = useLocale();
  const localeRef = useRef(isSupportedLocale(rawLocale) ? rawLocale : "en");

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<naver.maps.Map | null>(null);
  const markerRef = useRef<naver.maps.Marker | null>(null);

  // Keep latest onChange/disabled in refs so the init effect doesn't need them as deps
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const disabledRef = useRef(disabled ?? false);
  disabledRef.current = disabled ?? false;

  // Computed once at mount — stable initial center, never changes after mount.
  // 좌표가 아직 없는 장소는 서비스 지역(대전)에서 시작한다 — 운영자가 검증하는 장소가
  // 그곳에 있으므로, 매번 지도를 옮기게 하지 않는다.
  const initialCenterRef = useRef(toValidCoords(lat, lng) ?? SERVICE_AREA_CENTER);

  // Tracks the last known marker position to prevent form→map→form feedback loops
  const lastPositionRef = useRef<{ lat: number; lng: number }>(
    initialCenterRef.current,
  );

  const [mapState, setMapState] = useState<
    "loading" | "ready" | "error" | "no-key"
  >("loading");

  const apiKey = process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID;

  // Initialize map once — re-runs only if apiKey changes (effectively once)
  useEffect(() => {
    if (!apiKey) {
      setMapState("no-key");
      return;
    }

    let cancelled = false;
    // 인증 거부는 로드가 끝난 뒤 콜백으로 온다. 관리자에게는 불러오기 실패로 알린다.
    let authFailed = false;
    const unsubscribeAuthFailure = onNaverMapsAuthFailure(() => {
      authFailed = true;
      if (!cancelled) setMapState("error");
    });

    loadNaverMaps(apiKey, localeRef.current)
      .then(() => {
        if (cancelled || authFailed || !containerRef.current) return;

        try {
          const center = initialCenterRef.current;

          const map = new naver.maps.Map(containerRef.current, {
            center,
            zoom: DEFAULT_ZOOM,
          });
          mapRef.current = map;

          const marker = new naver.maps.Marker({
            position: center,
            map,
            draggable: !disabledRef.current,
          });
          markerRef.current = marker;
          lastPositionRef.current = center;

          naver.maps.Event.addListener(map, "click", (e: naver.maps.PointerEvent) => {
            if (disabledRef.current) return;
            const next = toLatLngLiteral(e.coord);
            marker.setPosition(next);
            lastPositionRef.current = next;
            onChangeRef.current(next.lat, next.lng);
          });

          // 끌기가 끝났을 때만 폼에 넘긴다 — 끄는 도중의 값은 보내지 않는다.
          // 문서에 마커 dragend가 명시돼 있지 않아 손을 뗀 이벤트(mouseup·touchend)도 함께 받고,
          // 위치가 실제로 바뀐 경우에만 넘긴다.
          const commitDraggedPosition = () => {
            const next = toLatLngLiteral(marker.getPosition());
            const last = lastPositionRef.current;
            const isSamePosition =
              Math.abs(last.lat - next.lat) < 1e-8 && Math.abs(last.lng - next.lng) < 1e-8;
            if (isSamePosition) return;
            lastPositionRef.current = next;
            onChangeRef.current(next.lat, next.lng);
          };
          for (const eventName of ["dragend", "mouseup", "touchend"]) {
            naver.maps.Event.addListener(marker, eventName, commitDraggedPosition);
          }

          setMapState("ready");
        } catch {
          setMapState("error");
        }
      })
      .catch(() => {
        if (!cancelled) setMapState("error");
      });

    return () => {
      cancelled = true;
      unsubscribeAuthFailure();
      detachFromMap(markerRef.current);
      markerRef.current = null;
      mapRef.current = null;
    };
  }, [apiKey]);

  // Sync disabled prop → marker draggable state when it changes at runtime
  useEffect(() => {
    if (mapState !== "ready" || !markerRef.current) return;
    markerRef.current.setDraggable(!(disabled ?? false));
  }, [disabled, mapState]);

  // Sync form → map: move marker when lat/lng props change
  useEffect(() => {
    if (mapState !== "ready" || !markerRef.current) return;

    const validCoords = toValidCoords(lat, lng);
    if (!validCoords) return;

    const last = lastPositionRef.current;

    // Skip if position hasn't meaningfully changed — prevents feedback loops
    if (
      Math.abs(last.lat - validCoords.lat) < 1e-8 &&
      Math.abs(last.lng - validCoords.lng) < 1e-8
    ) {
      return;
    }

    markerRef.current.setPosition(validCoords);
    mapRef.current?.panTo(validCoords);
    lastPositionRef.current = validCoords;
  }, [lat, lng, mapState]);

  if (mapState === "no-key") {
    return (
      <div className="flex h-64 w-full items-center justify-center rounded border bg-surface-subtle p-4">
        <p className="text-center text-sm text-content-secondary">{t("noKey")}</p>
      </div>
    );
  }

  if (mapState === "error") {
    return (
      <div className="flex h-64 w-full items-center justify-center rounded border bg-surface-subtle p-4">
        <p className="text-center text-sm text-content-secondary">{t("loadFailed")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="relative h-64 w-full overflow-hidden rounded border">
        {mapState === "loading" && (
          <div className="absolute inset-0 z-map-control flex items-center justify-center bg-surface-subtle">
            <p className="text-sm text-content-secondary">{t("loading")}</p>
          </div>
        )}
        <div ref={containerRef} className="h-full w-full" />
      </div>
      {mapState === "ready" && (
        <p className="text-xs text-muted-foreground">{t("clickOrDrag")}</p>
      )}
    </div>
  );
}
