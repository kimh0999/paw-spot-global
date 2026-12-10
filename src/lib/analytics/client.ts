/** 브라우저 행동 기록을 보낸다. 기다리지 않고, 실패해도 조용히 넘어간다. */
export function track(event: { name: "page_view"; path: string } | { name: "search"; q: string; count: number } | { name: "directions_click"; placeId: string } | { name: "channel_card_click" }): void {
  try {
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => {});
  } catch {
    // 보내지 못해도 화면에는 영향이 없다.
  }
}
