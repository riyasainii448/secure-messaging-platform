"use client";

import { useEffect, useState } from "react";

type Status = "checking" | "ready" | "unavailable";

export default function FoundationStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    let active = true;
    async function check() {
      try {
        const base = new URL(
          process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api",
          window.location.origin,
        );
        const response = await fetch(new URL("/health", base), {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = response.ok ? await response.json() : null;
        if (active) setStatus(data?.status === "ok" && data?.database === "ready" ? "ready" : "unavailable");
      } catch {
        if (active) setStatus("unavailable");
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void check();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return <p role="status">Backend: {status}</p>;
}
