import { request } from "./directory-api";

export interface Reaction { user_id:number; emoji:string }
export type MessageStatus = "sent" | "delivered" | "read";
export interface Reply { id:number; sender_id:number; sender_name:string; body:string; created_at:number }
export interface Message {
  id: number; conversation_id: number; sender_id: number; sender_name: string;
  client_message_id: string; body: string; created_at: number; status: MessageStatus; reactions: Reaction[]; reply_to?: Reply | null; reply_unavailable?: boolean;
}
export interface MessagePage { messages: Message[]; next_before_id: number | null; has_more: boolean }
export const messageApi = {
  react: (mid:number,emoji:string|null) => request<{conversation_id:number;message_id:number;reactions:Reaction[]}>(`/messages/${mid}/reaction`, "PATCH", {emoji}),
  pending: (after: number, signal?: AbortSignal) => request<Message[]>(`/messages/pending?after_id=${after}`, "GET", undefined, signal),
  receipts: (id: number, messageIds: number[], status: "delivered" | "read") =>
    request<{updated_ids:number[]}>(`/conversations/${id}/receipts`, "POST", {message_ids:messageIds,status}),
  history: (id: number, before?: number | null, signal?: AbortSignal) =>
    request<MessagePage>(`/conversations/${id}/messages?limit=50${before ? `&before_id=${before}` : ""}`, "GET", undefined, signal),
  send: (id: number, body: string, clientId: string, replyToId: number | null = null) =>
    request<Message>(`/conversations/${id}/messages`, "POST", {body,client_message_id:clientId,reply_to_id:replyToId}),
};
