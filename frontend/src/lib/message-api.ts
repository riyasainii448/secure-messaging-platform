import { request } from "./directory-api";

export interface Message {
  id: number; conversation_id: number; sender_id: number; sender_name: string;
  client_message_id: string; body: string; created_at: number;
}
export interface MessagePage { messages: Message[]; next_before_id: number | null; has_more: boolean }
export const messageApi = {
  history: (id: number, before?: number | null, signal?: AbortSignal) =>
    request<MessagePage>(`/conversations/${id}/messages?limit=50${before ? `&before_id=${before}` : ""}`, "GET", undefined, signal),
  send: (id: number, body: string, clientId: string) =>
    request<Message>(`/conversations/${id}/messages`, "POST", {body,client_message_id:clientId}),
};
