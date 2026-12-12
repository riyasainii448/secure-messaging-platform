"use client";
import { AuthFrame, ErrorNotice } from "@/components/auth/auth-frame";
import { useSession } from "@/components/auth/use-session";
import { ConversationWorkspace } from "@/components/workspace/conversation-workspace";

export default function ChatsPage() {
  const { state, retry } = useSession("protected");
  if (state.kind === "authenticated") return <ConversationWorkspace profile={state.profile} />;
  return <AuthFrame>{state.kind === "error" ? <><h1>Connection unavailable</h1><ErrorNotice>{state.message}</ErrorNotice><button className="primary-button" onClick={retry}>Retry</button></> : <><h1>Getting things ready</h1><p role="status">Checking your session.</p></>}</AuthFrame>;
}
