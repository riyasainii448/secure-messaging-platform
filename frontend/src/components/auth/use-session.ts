"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthError, authApi, type Profile } from "@/lib/auth-api";

type SessionState = { kind: "loading" } | { kind: "anonymous" } | { kind: "authenticated"; profile: Profile } | { kind: "error"; message: string };

export function useSession(redirect: "entry" | "guest" | "protected") {
  const router = useRouter();
  const [state, setState] = useState<SessionState>({ kind: "loading" });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const check = async () => {
      try {
        const profile = await authApi.me(controller.signal);
        if (!active) return;
        if (redirect === "entry" || redirect === "guest") {
          router.replace("/chats");
        } else setState({ kind: "authenticated", profile });
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        if (error instanceof AuthError && error.status === 401) {
          if (redirect === "entry" || redirect === "protected") router.replace("/login");
          else setState({ kind: "anonymous" });
        } else {
          setState({ kind: "error", message: error instanceof Error ? error.message : "Could not restore session." });
        }
      }
    };
    void check();
    return () => { active = false; controller.abort(); };
  }, [router, redirect, version]);
  return { state, retry: () => { setState({ kind: "loading" }); setVersion((v) => v + 1); } };
}
