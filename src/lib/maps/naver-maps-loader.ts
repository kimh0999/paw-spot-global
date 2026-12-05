/**
 * NAVER Maps JavaScript API v3 로더.
 *
 * 스크립트는 한 페이지에 한 번만 붙인다. 공개 지도와 관리자 위치 지도가 같은 로더를 쓴다.
 * 키는 NCP **Maps** 상품에서 발급한 Client ID를 `ncpKeyId`로 넘긴다(옛 `ncpClientId`는 종료됐다).
 * 지도 글자 언어(`language`)는 스크립트를 붙일 때 정해진다 — 처음 불러온 언어가 새로고침 전까지 유지된다.
 */

const SCRIPT_URL = "https://oapi.map.naver.com/openapi/v3/maps.js";

declare global {
  interface Window {
    /** 인증(키·등록 도메인) 거부 시 SDK가 부르는 전역 콜백. 이름은 SDK가 정한다. */
    navermap_authFailure?: () => void;
  }
}

export type NaverMapsLanguage = "ko" | "en";

let loadPromise: Promise<void> | null = null;
let authFailed = false;
const authFailureListeners = new Set<() => void>();

function isNaverMapsReady(): boolean {
  return typeof naver !== "undefined" && naver.maps != null;
}

/**
 * 스크립트를 불러온다. 네트워크 실패면 거부하고, 다음 호출에서 다시 시도할 수 있게 비운다.
 *
 * 인증 거부는 Promise로 오지 않는다. SDK는 스크립트를 정상으로 내려준 뒤 `naver.maps`를 비우고
 * `navermap_authFailure`를 부른다. 그 신호는 {@link onNaverMapsAuthFailure}로 받는다.
 */
export function loadNaverMaps(keyId: string, language: NaverMapsLanguage): Promise<void> {
  if (authFailed) return Promise.reject(new Error("NAVER Maps authentication failed"));
  if (isNaverMapsReady()) return Promise.resolve();

  loadPromise ??= new Promise<void>((resolve, reject) => {
    window.navermap_authFailure = () => {
      authFailed = true;
      authFailureListeners.forEach((listener) => listener());
    };

    const script = document.createElement("script");
    script.src = `${SCRIPT_URL}?ncpKeyId=${encodeURIComponent(keyId)}&language=${language}`;
    script.async = true;
    script.onload = () => {
      if (isNaverMapsReady()) {
        resolve();
        return;
      }
      reject(new Error("NAVER Maps script loaded without naver.maps"));
    };
    script.onerror = () => {
      loadPromise = null;
      script.remove();
      reject(new Error("NAVER Maps script failed to load"));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

/** 인증 거부를 구독한다. 이미 거부된 뒤라면 바로 부른다. 돌려준 함수로 구독을 끊는다. */
export function onNaverMapsAuthFailure(listener: () => void): () => void {
  if (authFailed) {
    listener();
    return () => {};
  }
  authFailureListeners.add(listener);
  return () => {
    authFailureListeners.delete(listener);
  };
}

/**
 * 오버레이(마커)를 지도에서 뗀다.
 *
 * 인증이 거부되면 SDK가 `naver.maps`를 비우고, 그 뒤 마커 메서드는 안에서 TypeError를 낸다.
 * React 정리 단계에서 그 오류가 나면 페이지 전체가 오류 화면으로 바뀐다(2026-12-05 무효 키로 확인).
 * 이때 지도는 어차피 화면에서 내려가므로 떼지 않고 넘어간다.
 */
export function detachFromMap(overlay: { setMap(map: null): void } | null | undefined): void {
  if (!overlay || !isNaverMapsReady()) return;
  overlay.setMap(null);
}

/** SDK 좌표(`Point`·`LatLng` 모두 x=경도, y=위도)를 평범한 객체로. */
export function toLatLngLiteral(coord: naver.maps.Coord): { lat: number; lng: number } {
  return { lat: coord.y, lng: coord.x };
}
