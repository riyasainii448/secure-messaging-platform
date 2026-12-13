"use client";
import { apiBase } from "./api-base";
import { request } from "./directory-api";
import { useEffect, useRef, useState, useCallback } from "react";
import { messageApi, type Message, type MessageStatus, type Reaction } from "./message-api";

export type LiveEvent =
  | {type:"connection.ready";payload:{online_user_ids:number[]}}
  | {type:"presence.snapshot";payload:{online_user_ids:number[]}}
  | {type:"message.new";payload:Message}
  | {type:"receipt.updated";payload:{conversation_id:number;message_id:number;recipient_id:number;status:MessageStatus;message_status:MessageStatus}}
  | {type:"typing.updated";payload:{conversation_id:number;user_id:number;name:string;typing:boolean}}
  | {type:"reaction.updated";payload:{conversation_id:number;message_id:number;reactions:Reaction[]}}
  | {type:"profile.updated";payload:{user_id:number}}
  | {type:"group.updated";payload:{conversation_id:number;active:boolean}}
  | {type:"presence.updated";payload:{user_id:number;online:boolean;last_seen_at:number|null}};
export type LiveConnection = ReturnType<typeof useRealtime>;

function endpoint(){
  const base=process.env.NEXT_PUBLIC_WS_ORIGIN || apiBase();
  const url=new URL(base,window.location.origin);
  url.protocol=url.protocol==="https:"?"wss:":"ws:";
  url.pathname=url.pathname.replace(/\/$/, "").replace(/\/api$/, "")+"/ws";
  return url.toString();
}

export function useRealtime(ownerId:number, onEvent:(event:LiveEvent)=>void){
  const socket=useRef<WebSocket|null>(null);
  const listeners=useRef(new Set<(event:LiveEvent)=>void>());
  const latest=useRef(onEvent);
  useEffect(()=>{latest.current=onEvent},[onEvent]);
  const [state,setState]=useState<"connecting"|"connected"|"offline">("connecting");
  const [online,setOnline]=useState<Set<number>>(new Set());
  const subscribe=useCallback((listener:(event:LiveEvent)=>void)=>{
    listeners.current.add(listener);return()=>{listeners.current.delete(listener)};
  },[]);
  const send=useCallback((type:string,payload:object={})=>{
    if(socket.current?.readyState===WebSocket.OPEN){socket.current.send(JSON.stringify({type,payload}));return true}
    return false;
  },[]);
  useEffect(()=>{
    let stopped=false, timer:ReturnType<typeof setTimeout>, retries=0;
    let ws:WebSocket|null=null;
    let recovery:AbortController|undefined;
    async function recover(signal:AbortSignal){
      let cursor=0;
      try{
        while(!signal.aborted){
          const rows=await messageApi.pending(cursor,signal);
          if(!rows.length||signal.aborted)return;
          const groups=new Map<number,number[]>();
          for(const message of rows){
            listeners.current.forEach(listener=>listener({type:"message.new",payload:message}));
            const ids=groups.get(message.conversation_id)??[];ids.push(message.id);groups.set(message.conversation_id,ids);
          }
          for(const [cid,ids] of groups){if(signal.aborted)return;await messageApi.receipts(cid,ids,"delivered")}
          cursor=rows[rows.length-1].id;
          if(rows.length<100)return;
        }
      }catch{/* Retry on the next reconnect or when the conversation is opened. */}
    }
    function retry(){
      if(stopped)return;
      recovery?.abort();socket.current=null;setState("offline");setOnline(new Set());
      timer=setTimeout(connect,Math.min(10000,500*2**Math.min(retries++,5)));
    }
    async function connect(){
      if(stopped)return;
      setState("connecting");
      try {
        const ticket=process.env.NEXT_PUBLIC_WS_ORIGIN
          ? await request<{ticket:string}>("/realtime/ticket","POST",{}) : null;
        if(stopped)return;
        ws=ticket ? new WebSocket(endpoint(),["pingnal.v1","ticket."+ticket.ticket]) : new WebSocket(endpoint());
        socket.current=ws;
      }catch{retry();return}
      ws.onmessage=event=>{
        if(stopped)return;
        let item:LiveEvent;
        try{item=JSON.parse(event.data)}catch{return}
        if(item.type==="connection.ready"){
          retries=0;setState("connected");setOnline(new Set(item.payload.online_user_ids));
          recovery?.abort();recovery=new AbortController();void recover(recovery.signal);
        }else if(item.type==="presence.snapshot"){
          setOnline(new Set(item.payload.online_user_ids));
        }else if(item.type==="presence.updated"){
          setOnline(current=>{const next=new Set(current);if(item.payload.online)next.add(item.payload.user_id);else next.delete(item.payload.user_id);return next});
        }
        latest.current(item);
        listeners.current.forEach(listener=>listener(item));
      };
      ws.onclose=retry;
      ws.onerror=()=>ws?.close();
    }
    timer=setTimeout(connect,0);
    return()=>{stopped=true;recovery?.abort();clearTimeout(timer);ws?.close();socket.current=null};
  },[ownerId]);
  return {state,online,subscribe,send};
}
