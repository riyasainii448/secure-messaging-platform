const configured = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api").replace(/\/+$/, "");
const loopback = (host: string) => host === "localhost" || host === "127.0.0.1";

// Keep cookies on the same hostname for local browsers, without rewriting deployed URLs.
export function apiBase() {
  if (typeof window === "undefined" || !/^https?:\/\//.test(configured)) return configured;
  const url = new URL(configured);
  if (loopback(url.hostname) && loopback(window.location.hostname)) {
    url.hostname = window.location.hostname;
  }
  return url.toString().replace(/\/+$/, "");
}
