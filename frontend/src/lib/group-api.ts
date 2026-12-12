import { request, type Conversation, type PublicUser } from "./directory-api";
export interface GroupMember { user:PublicUser; role:"admin"|"member"; joined_at:number }
export const groupApi={
  create:(name:string,memberIds:number[])=>request<Conversation>("/conversations/groups","POST",{name,member_ids:memberIds}),
  roster:(cid:number,signal?:AbortSignal)=>request<GroupMember[]>(`/conversations/${cid}/members`,"GET",undefined,signal),
  rename:(cid:number,name:string)=>request<Conversation>(`/conversations/${cid}`,"PATCH",{name}),
  add:(cid:number,uid:number)=>request<GroupMember[]>(`/conversations/${cid}/members`,"POST",{user_id:uid}),
  role:(cid:number,uid:number,role:GroupMember["role"])=>request<GroupMember[]>(`/conversations/${cid}/members/${uid}`,"PATCH",{role}),
  remove:(cid:number,uid:number)=>request<void>(`/conversations/${cid}/members/${uid}`,"DELETE"),
};
