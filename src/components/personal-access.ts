const endpoint = "https://mranmay-visitor-countries.snappy-spoon-2762.chatgpt.site/personal/";
export const handoffKey = "personal.entry";
export const about = "/#about";

export async function postPersonal(token: string, action: string, payload: object) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint + action, {
      method: "POST", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ token, ...payload }), signal: controller.signal,
    });
    return response.status;
  } catch {
    return 0;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function startPersonalVisit(cancelled: AbortSignal) {
  const fix = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true, maximumAge: 0, timeout: 20000,
    });
  });
  if (cancelled.aborted) throw new Error("Page left");
  const { latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed } = fix.coords;
  const token = crypto.randomUUID();
  const result = await postPersonal(token, "location", {
    position: { latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed, timestamp: fix.timestamp },
  });
  if (result !== 204) throw new Error("Personal unavailable");
  return token;
}
