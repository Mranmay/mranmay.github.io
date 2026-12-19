import { siteCheck } from "./site-check";
const endpoint = "https://mranmay-visitor-countries.snappy-spoon-2762.chatgpt.site/personal/";

export const about = siteCheck ? "/?sitecheck=1#about" : "/#about";

export function requestPersonalPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (siteCheck) return reject({ code: 1 });
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true, maximumAge: 0, timeout: 20000,
    });
  });
}

export async function postPersonal(token: string, action: string, payload: object) {
  if (siteCheck) return 403;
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

export async function savePersonalPosition(token: string, fix: GeolocationPosition) {
  const { latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed } = fix.coords;
  const result = await postPersonal(token, "location", {
    position: { latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed, timestamp: fix.timestamp },
  });
  if (result !== 204) throw new Error("Personal unavailable");
}
