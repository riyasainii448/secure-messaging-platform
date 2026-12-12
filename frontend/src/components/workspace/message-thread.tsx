"use client";
import { useEffect, useRef, useState } from "react";
import { RefreshCw, Send, Check, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { AuthError } from "@/lib/auth-api";
import { messageApi, type Message } from "@/lib/message-api";
import type { Conversation } from "@/lib/directory-api";

function merge(a: Message[], b: Message[]) {
  return [...new Map([...a,...b].map(m=>[m.id,m])).values()].sort((x,y)=>x.id-y.id);
}
function time(value: number) {
  return new Date(value).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
}
function day(value: number) {
  return new Date(value).toLocaleDateString([], {month:"short",day:"numeric",year:"numeric"});
}

export function MessageThread({ conversation, ownerId, onChanged }: {
  conversation: Conversation; ownerId:number; onChanged:(message?:Message)=>void;
}) {
  const router=useRouter();
  const [messages,setMessages]=useState<Message[]>([]);
  const [cursor,setCursor]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  const [olderLoading,setOlderLoading]=useState(false);
  const [error,setError]=useState("");
  const [draft,setDraft]=useState("");
  const [attempt,setAttempt]=useState<{id:string;body:string}|null>(null);
  const [sending,setSending]=useState(false);
  const [sendError,setSendError]=useState("");
  const [revision,setRevision]=useState(0);
  const scroll=useRef<HTMLDivElement>(null);
  const composer=useRef<HTMLTextAreaElement>(null);
  const sendLock=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
  function toBottom(){requestAnimationFrame(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight})}

  useEffect(()=>{
    const controller=new AbortController();
    async function run(){
      setLoading(true);setError("");
      try{
        const page=await messageApi.history(conversation.id,null,controller.signal);
        if(controller.signal.aborted)return;
        setMessages(page.messages);setCursor(page.next_before_id);toBottom();
      }catch(failure){
        if(controller.signal.aborted)return;
        if(failure instanceof AuthError&&failure.status===401)router.replace("/login");
        else setError(failure instanceof Error?failure.message:"Could not load messages.");
      }finally{if(!controller.signal.aborted)setLoading(false)}
    }
    const timer=window.setTimeout(()=>void run(),0);
    return()=>{window.clearTimeout(timer);controller.abort()};
  },[conversation.id,revision,router]);

  async function older(){
    if(!cursor||olderLoading)return;
    setOlderLoading(true);setError("");
    const before=scroll.current?.scrollHeight??0;
    try{
      const page=await messageApi.history(conversation.id,cursor);
      if(!mounted.current)return;
      setMessages(current=>merge(current,page.messages));setCursor(page.next_before_id);
      requestAnimationFrame(()=>{if(scroll.current)scroll.current.scrollTop+=scroll.current.scrollHeight-before});
    }catch(failure){
      if(failure instanceof AuthError&&failure.status===401)router.replace("/login");
      else setError(failure instanceof Error?failure.message:"Could not load older messages.");
    }finally{setOlderLoading(false)}
  }
  async function send(){
    if(sendLock.current||loading||olderLoading||(!attempt&&!draft.trim()))return;
    const pending=attempt??{id:crypto.randomUUID(),body:draft};
    if(pending.body.length>4000)return;
    sendLock.current=true;setSending(true);setSendError("");setAttempt(pending);
    try{
      const message=await messageApi.send(conversation.id,pending.body,pending.id);
      onChanged(message);
      if(mounted.current){
        setMessages(current=>merge(current,[message]));setDraft("");setAttempt(null);toBottom();
        requestAnimationFrame(()=>composer.current?.focus());
      }
    }catch(failure){
      if(failure instanceof AuthError&&failure.status===401)router.replace("/login");
      else if(mounted.current)setSendError(failure instanceof Error?failure.message:"Send could not be confirmed.");
    }finally{sendLock.current=false;if(mounted.current)setSending(false)}
  }
  return <>
    <div className="thread-tools"><span>Message history</span><button type="button" className="workspace-small-button" disabled={loading||sending||olderLoading} onClick={()=>{setLoading(true);setRevision(n=>n+1);onChanged()}}><RefreshCw size={16} aria-hidden="true"/>Refresh messages</button></div>
    <div className="message-thread" ref={scroll} aria-label="Message history" role="region">
      {loading&&<p role="status" className="workspace-feedback">Loading messages...</p>}
      {error&&<div className="error-notice" role="alert">{error}<button className="workspace-small-button" type="button" onClick={()=>setRevision(n=>n+1)}>Retry history</button></div>}
      {!loading&&cursor&&<button type="button" className="workspace-small-button load-older" disabled={olderLoading} onClick={older}>{olderLoading?"Loading...":"Load older messages"}</button>}
      {!loading&&!error&&messages.length===0&&<div className="thread-empty">No messages yet. Send a message to start the conversation.</div>}
      {messages.map((message,index)=>{
        const own=message.sender_id===ownerId;
        return <div key={message.id}>{(index===0||day(messages[index-1].created_at)!==day(message.created_at))&&<p className="thread-date">{day(message.created_at)}</p>}
          <div className={`thread-row${own?" own":""}`}><div className="thread-bubble">
          {!own&&conversation.type==="group"&&<strong className="thread-sender">{message.sender_name}</strong>}
          <p>{message.body}</p><div className="thread-meta"><time>{time(message.created_at)}</time>{own&&<span title="Saved to server"><Check size={15} aria-hidden="true"/><span className="sr-only">Sent</span></span>}</div>
          </div></div></div>;
      })}
      {attempt&&<div className="thread-row own"><div className="thread-bubble pending"><p>{attempt.body}</p><div className="thread-meta">{sending?"Sending...":<><AlertCircle size={14} aria-hidden="true"/>Send not confirmed</>}</div></div></div>}
    </div>
    <form className="message-composer" onSubmit={event=>{event.preventDefault();void send()}}>
      {sendError&&<div className="send-error error-notice" role="alert">{sendError} Retry uses the same message identifier.</div>}
      <div className="composer-row"><textarea ref={composer} aria-label="Message" placeholder="Write a message" value={draft}
        maxLength={4000} rows={2} disabled={sending||!!attempt} onChange={e=>setDraft(e.target.value)}
        onKeyDown={event=>{if(event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void send()}}}/>
      <button type="submit" className="composer-send" aria-label={attempt&&!sending?"Retry send":"Send message"} disabled={sending||loading||olderLoading||(!attempt&&!draft.trim())}><Send size={21} aria-hidden="true"/><span>{sending?"Sending":attempt?"Retry":"Send"}</span></button></div>
      <p className="composer-hint">{draft.length>3800?`${draft.length}/4000 characters · `:""}Saved messages persist. Refresh to receive new messages until real-time delivery is implemented.</p>
    </form>
  </>;
}
