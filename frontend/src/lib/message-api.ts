import { AuthError } from "./auth-api";
import { request } from "./directory-api";

export interface Reaction { user_id:number; emoji:string }
export type MessageStatus = "sent" | "delivered" | "read";
export interface Reply { id:number; sender_id:number; sender_name:string; body:string; created_at:number }
export interface Attachment { filename:string; content_type:string; size:number }
export interface Message {
  id: number; conversation_id: number; sender_id: number; sender_name: string;
  client_message_id: string; body: string; created_at: number; status: MessageStatus; reactions: Reaction[]; reply_to?: Reply | null; reply_unavailable?: boolean; attachment?: Attachment | null;
}
export interface MessagePage { messages: Message[]; next_before_id: number | null; has_more: boolean }
const BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api").replace(/\/+$/, "");
export const attachmentUrl=(cid:number,mid:number,inline=false)=>`${BASE}/conversations/${cid}/attachments/${mid}${inline?"?inline=true":""}`;
export const MAX_ATTACHMENT=5*1024*1024;
export const messageApi = {
  upload: async (id:number,file:File,caption:string,clientId:string,replyToId:number|null):Promise<Message>=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),45000);
    try{
      const response=await fetch(`${BASE}/conversations/${id}/attachments`,{
        method:"POST",credentials:"include",cache:"no-store",signal:controller.signal,
        headers:{"Content-Type":"application/octet-stream","X-Attachment-Metadata":encodeURIComponent(JSON.stringify({filename:file.name,caption,client_message_id:clientId,reply_to_id:replyToId}))},
        body:file
      });
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw new AuthError(response.status,typeof data?.detail==="string"?data.detail:"Upload could not be completed.");
      return data as Message;
    }catch(e){if(e instanceof AuthError)throw e;throw new AuthError(0,"Upload could not be confirmed. Retry safely.");}
    finally{clearTimeout(timer)}
  },
  react: (mid:number,emoji:string|null) => request<{conversation_id:number;message_id:number;reactions:Reaction[]}>(`/messages/${mid}/reaction`, "PATCH", {emoji}),
  pending: (after: number, signal?: AbortSignal) => request<Message[]>(`/messages/pending?after_id=${after}`, "GET", undefined, signal),
  receipts: (id: number, messageIds: number[], status: "delivered" | "read") =>
    request<{updated_ids:number[]}>(`/conversations/${id}/receipts`, "POST", {message_ids:messageIds,status}),
  history: (id: number, before?: number | null, signal?: AbortSignal) =>
    request<MessagePage>(`/conversations/${id}/messages?limit=50${before ? `&before_id=${before}` : ""}`, "GET", undefined, signal),
  send: (id: number, body: string, clientId: string, replyToId: number | null = null) =>
    request<Message>(`/conversations/${id}/messages`, "POST", {body,client_message_id:clientId,reply_to_id:replyToId}),
};
