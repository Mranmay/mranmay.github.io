// Client-only. A check can opt out of writes but never grants access to data.
const key = "ms-site-check";
const flag = new URLSearchParams(location.search).get("sitecheck");
let checking = flag === "1";
try {
  if (checking) sessionStorage.setItem(key, "1");
  if (flag === "0") sessionStorage.removeItem(key);
  checking ||= sessionStorage.getItem(key) === "1";
} catch { /* Keep the explicit URL flag when storage is unavailable. */ }

export const siteCheck = checking ||
  /\b(?:ChatGPT-User|OAI-SearchBot|GPTBot)\b/i.test(navigator.userAgent);

// Preserve the flag for internal links opened in a fresh tab or without storage.
if (checking) {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (link.origin !== location.origin || link.hasAttribute("download") ||
        link.getAttribute("href")?.startsWith("#") || !link.pathname.endsWith("/")) continue;
    const target = new URL(link.href);
    target.searchParams.set("sitecheck", "1");
    link.href = target.href;
  }
}
