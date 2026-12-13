import { AuthError } from "./auth-api";

export interface PublicUser {
  id: number;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  last_seen_at: number | null;
}
export interface Contact { user: PublicUser; created_at: number }
export interface MessagePreview { id: number; sender_id: number; body: string; created_at: number }
export interface Conversation {
  id: number; type: "direct" | "group"; name: string | null; avatar_url: string | null;
  updated_at: number; member_count: number; joined_at: number; direct_peer: PublicUser | null;
  last_message: MessagePreview | null; unread_count: number; is_self?: boolean;
}
const BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api").replace(/\/+$/, "");

export async function request<T>(path: string, method = "GET", body?: object, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  const timer = setTimeout(cancel, 12000);
  try {
    const response = await fetch(`${BASE}${path}`, {
      method, credentials: "include", cache: "no-store", signal: controller.signal,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new AuthError(response.status,
      response.status >= 500 ? "The server is unavailable. Please retry." :
      typeof data?.detail === "string" ? data.detail : "This request could not be completed.");
    if (data === null) throw new AuthError(0, "Unexpected server response.");
    return data as T;
  } catch (error) {
    if (signal?.aborted || error instanceof AuthError) throw error;
    throw new AuthError(0, "Could not reach the server. Please retry.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
const query = (q: string) => q.trim() ? "?q=" + encodeURIComponent(q.trim()) : "";
export const directoryApi = {
  conversations: (q = "", signal?: AbortSignal) => request<Conversation[]>("/conversations" + query(q), "GET", undefined, signal),
  conversation: (id: number, signal?: AbortSignal) => request<Conversation>(`/conversations/${id}`, "GET", undefined, signal),
  contacts: (q = "", signal?: AbortSignal) => request<Contact[]>("/contacts" + query(q), "GET", undefined, signal),
  search: (q: string, signal?: AbortSignal) => request<PublicUser[]>("/users/search" + query(q), "GET", undefined, signal),
  add: (id: number) => request<Contact>("/contacts", "POST", { user_id: id }),
  remove: (id: number) => request<void>(`/contacts/${id}`, "DELETE"),
  self: () => request<Conversation>("/conversations/self", "POST"),
  direct: (id: number) => request<Conversation>("/conversations/direct", "POST", { contact_user_id: id }),
};
