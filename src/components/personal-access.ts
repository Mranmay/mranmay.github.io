const endpoint = "https://mranmay-visitor-countries.snappy-spoon-2762.chatgpt.site/personal/";

export const personalEntryKey = "personal.entry";
export const about = "/#about";

export function requestPersonalPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true, maximumAge: 0, timeout: 20000,
    });
  });
}

// Only an opaque visit ID crosses pages. Consume it once, in the same tab.
export function takePersonalEntry(): string | undefined {
  try {
    let receipt = history.state?.personalEntry;
    if (receipt) {
      const { personalEntry, ...rest } = history.state;
      history.replaceState(rest, "");
    } else {
      const raw = sessionStorage.getItem(personalEntryKey);
      sessionStorage.removeItem(personalEntryKey);
      if (!raw) return;
      receipt = JSON.parse(raw);
    }
    const { token, at } = receipt;
    if (typeof token === "string" && at <= Date.now() && Date.now() - at < 60000) return token;
  } catch { /* Direct links also work without storage. */ }
}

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

export async function savePersonalPosition(token: string, fix: GeolocationPosition) {
  const { latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed } = fix.coords;
  const result = await postPersonal(token, "location", {
    position: { latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speed, timestamp: fix.timestamp },
  });
  if (result !== 204) throw new Error("Personal unavailable");
}
