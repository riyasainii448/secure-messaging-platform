"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { LogOut, MessageSquare } from "lucide-react";
import { authApi } from "@/lib/auth-api";
import { AuthFrame, ErrorNotice } from "@/components/auth/auth-frame";
import { Avatar } from "@/components/auth/fields";
import { useSession } from "@/components/auth/use-session";

export default function ChatsPage() {
  const router = useRouter();
  const { state, retry } = useSession("protected");
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    if (busy.current) return;
    busy.current = true; setPending(true); setError("");
    let succeeded = false;
    try { await authApi.logout(); succeeded = true; router.replace("/login"); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Sign-out could not be confirmed. Please retry."); }
    finally { if (!succeeded) { busy.current = false; setPending(false); } }
  }
  return <AuthFrame>
    {state.kind === "authenticated" ? <>
      <div className="intro"><span className="eyebrow">YOUR WORKSPACE</span><h1>Chats</h1><p>Welcome to the demonstration.</p></div>
      <div className="profile-preview"><Avatar name={state.profile.display_name} path={state.profile.avatar_url} size={56} /><div><strong>{state.profile.display_name}</strong><p className="muted">{state.profile.username ? `@${state.profile.username}` : "Phone account"}</p></div></div>
      <div className="workspace-empty"><MessageSquare size={34} aria-hidden="true" /><h2>Messaging is being built</h2><p>You&apos;re signed in. Conversation and message features are not available yet.</p></div>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <button type="button" className="secondary-button" onClick={logout} disabled={pending}><LogOut size={18} aria-hidden="true" />{pending ? "Signing out…" : "Sign out"}</button>
    </> : state.kind === "error" ? <><h1>Connection unavailable</h1><ErrorNotice>{state.message}</ErrorNotice><button className="primary-button" onClick={retry}>Retry</button></> : <><h1>Getting things ready</h1><p role="status">Checking your session…</p></>}
  </AuthFrame>;
}
