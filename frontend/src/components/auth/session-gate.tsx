"use client";
import type { ReactNode } from "react";
import { AuthFrame, ErrorNotice } from "./auth-frame";
import { useSession } from "./use-session";

export function SessionGate({ children, entry = false }: { children?: ReactNode; entry?: boolean }) {
  const { state, retry } = useSession(entry ? "entry" : "guest");
  // Public forms must not depend on a successful session lookup.
  // The protected chats route still verifies the cookie before revealing data.
  if (!entry || state.kind === "anonymous") return <>{children}</>;
  return (
    <AuthFrame>
      {state.kind === "error" ? <>
        <h1>Connection unavailable</h1><ErrorNotice>{state.message}</ErrorNotice>
        <button type="button" className="primary-button" onClick={retry}>Retry</button>
      </> : <><h1>Getting things ready</h1><p role="status" className="muted">Checking your session…</p></>}
    </AuthFrame>
  );
}
