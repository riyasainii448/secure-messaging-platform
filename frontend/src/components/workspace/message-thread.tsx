"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RefreshCw, Send, Check, CheckCheck, AlertCircle, SmilePlus, Reply as ReplyIcon, X, Paperclip, Camera, Plus, Smile } from "lucide-react";
import { useRouter } from "next/navigation";
import { AuthError } from "@/lib/auth-api";
import { messageApi, MAX_ATTACHMENT, type Message, type MessageStatus, type Reaction, type Reply } from "@/lib/message-api";
import type { LiveConnection } from "@/lib/realtime";
import { AttachmentCard, CameraCapture, FilePreview, allowedFiles } from "./attachment-tools";
import type { Conversation } from "@/lib/directory-api";

const EMOJI=["👍","❤️","😂","😮","😢","🙏"];
const rank:Record<MessageStatus,number>={sent:0,delivered:1,read:2};
function strongest(a:MessageStatus,b:MessageStatus){return rank[a]>=rank[b]?a:b}
function merge(a: Message[], b: Message[]) {
  const map=new Map(a.map(m=>[m.id,m]));
  for(const m of b){const old=map.get(m.id);map.set(m.id,old?{...m,status:strongest(old.status,m.status)}:m)}
  return [...map.values()].sort((x,y)=>x.id-y.id);
}
function time(value: number) {
  return new Date(value).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
}
function day(value: number) {
  return new Date(value).toLocaleDateString([], {month:"short",day:"numeric",year:"numeric"});
}

export function MessageThread({ conversation, ownerId, live, onChanged }: {
  conversation: Conversation; ownerId:number; live:LiveConnection; onChanged:(message?:Message)=>void;
}) {
  const router=useRouter();
  const [messages,setMessages]=useState<Message[]>([]);
  const [cursor,setCursor]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  const [olderLoading,setOlderLoading]=useState(false);
  const [error,setError]=useState("");
  const [draft,setDraft]=useState("");
  const [attempt,setAttempt]=useState<{id:string;body:string;replyToId:number|null;file:File|null}|null>(null);
  const [replyTarget,setReplyTarget]=useState<Reply|null>(null);
  const [file,setFile]=useState<File|null>(null);
  const [camera,setCamera]=useState(false);
  const [fileError,setFileError]=useState("");
  const picker=useRef<HTMLInputElement>(null);
  const [sending,setSending]=useState(false);
  const [sendError,setSendError]=useState("");
  const [revision,setRevision]=useState(0);
  const scroll=useRef<HTMLDivElement>(null);
  const stickToBottom=useRef(true);
  const composer=useRef<HTMLTextAreaElement>(null);
  const sendLock=useRef(false);
  const mounted=useRef(true);
  const [reactionMenu,setReactionMenu]=useState<number|null>(null);
  const [reactionError,setReactionError]=useState("");
  const reactionLock=useRef(false);
  const [reactionBusy,setReactionBusy]=useState(false);
  const [typers,setTypers]=useState<Record<number,string>>({});
  const typingTimers=useRef(new Map<number,ReturnType<typeof setTimeout>>());
  const typingStop=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const lastTyping=useRef(0);
  const pendingId=useRef<string|null>(null);
  const receiptStatus=useRef(new Map<number,MessageStatus>());
  const readIds=useRef(new Set<number>());
  const {subscribe,send:emit,state}=live;
  useEffect(()=>{
    const timers=typingTimers.current;
    const unsubscribe=subscribe(event=>{
      if(event.type==="connection.ready"){
        readIds.current.clear();setRevision(n=>n+1);setTypers({});return;
      }
      if(event.type==="message.new"&&event.payload.conversation_id===conversation.id){
        const m=event.payload;
        if(m.sender_id===ownerId&&pendingId.current===m.client_message_id)return;
        setMessages(current=>merge(current,[m]));toBottom();
      }else if(event.type==="reaction.updated"&&event.payload.conversation_id===conversation.id){
        const {message_id,reactions}=event.payload;setMessages(current=>current.map(m=>m.id===message_id?{...m,reactions}:m));
      }else if(event.type==="profile.updated"){
        setRevision(n=>n+1);
      }else if(event.type==="receipt.updated"&&event.payload.conversation_id===conversation.id){
        const {message_id,message_status}=event.payload;
        receiptStatus.current.set(message_id,strongest(receiptStatus.current.get(message_id)??"sent",message_status));
        setMessages(current=>current.map(m=>m.id===message_id?{...m,status:strongest(m.status,message_status)}:m));
      }else if(event.type==="typing.updated"&&event.payload.conversation_id===conversation.id){
        const {user_id,name,typing}=event.payload;
        clearTimeout(timers.get(user_id));
        const remove=()=>setTypers(current=>{const next={...current};delete next[user_id];return next});
        if(typing){setTypers(current=>({...current,[user_id]:name}));timers.set(user_id,setTimeout(remove,5500))}
        else remove();
      }
    });
    return()=>{unsubscribe();timers.forEach(clearTimeout);timers.clear();clearTimeout(typingStop.current);emit("typing.stop",{conversation_id:conversation.id})};
  },[conversation.id,ownerId,subscribe,emit]);
  useEffect(()=>{
    if(loading)return;
    let cancelled=false;
    async function mark(){
      if(document.visibilityState!=="visible"||cancelled)return;
      const ids=messages.filter(m=>m.sender_id!==ownerId&&!readIds.current.has(m.id)).map(m=>m.id);
      for(let i=0;i<ids.length;i+=100){
        const batch=ids.slice(i,i+100);batch.forEach(id=>readIds.current.add(id));
        try{await messageApi.receipts(conversation.id,batch,"read")}
        catch{batch.forEach(id=>readIds.current.delete(id))}
      }
    }
    void mark();document.addEventListener("visibilitychange",mark);
    return()=>{cancelled=true;document.removeEventListener("visibilitychange",mark)};
  },[messages,loading,ownerId,conversation.id]);
  function typing(value:string){
    clearTimeout(typingStop.current);
    if(!value.trim()){emit("typing.stop",{conversation_id:conversation.id});lastTyping.current=0;return}
    if(Date.now()-lastTyping.current>1500){emit("typing.start",{conversation_id:conversation.id});lastTyping.current=Date.now()}
    typingStop.current=setTimeout(()=>{emit("typing.stop",{conversation_id:conversation.id});lastTyping.current=0},2500);
  }
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
  function toBottom(force=false){if(force)stickToBottom.current=true;requestAnimationFrame(()=>{if(scroll.current&&stickToBottom.current)scroll.current.scrollTop=scroll.current.scrollHeight})}
  useLayoutEffect(()=>{
    // Scroll after React commits a new bubble; an earlier animation frame can run
    // before the message exists. Preserve the position when reading older history.
    const el=scroll.current;
    if(el&&stickToBottom.current)el.scrollTop=el.scrollHeight;
  },[messages,attempt,typers,replyTarget]);
  useEffect(()=>{
    const el=scroll.current;if(!el)return;
    const observer=new ResizeObserver(()=>{if(stickToBottom.current)el.scrollTop=el.scrollHeight});
    observer.observe(el);return()=>observer.disconnect();
  },[]);

  useEffect(()=>{
    const controller=new AbortController();
    async function run(){
      setLoading(true);setError("");
      try{
        const page=await messageApi.history(conversation.id,null,controller.signal);
        if(controller.signal.aborted)return;
        setMessages(current=>merge(current,page.messages));setCursor(page.next_before_id);toBottom();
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
  async function react(message:Message,emoji:string){
    if(reactionLock.current)return;
    reactionLock.current=true;setReactionBusy(true);setReactionError("");
    try{
      const own=message.reactions?.find(r=>r.user_id===ownerId)?.emoji;
      const result=await messageApi.react(message.id,own===emoji?null:emoji);
      if(mounted.current){setMessages(current=>current.map(m=>m.id===message.id?{...m,reactions:result.reactions}:m));setReactionMenu(null)}
    }catch(e){if(mounted.current)setReactionError(e instanceof Error?e.message:"Unable to react. Please retry.")}
    finally{reactionLock.current=false;if(mounted.current)setReactionBusy(false)}
  }
  async function send(){
    if(sendLock.current||loading||olderLoading||(!attempt&&!draft.trim()&&!file))return;
    const pending=attempt??{id:crypto.randomUUID(),body:draft,replyToId:replyTarget?.id??null,file};
    if(pending.body.length>(pending.file?500:4000)){setFileError("Attachment captions are limited to 500 characters.");return;}
    pendingId.current=pending.id;typing("");sendLock.current=true;setSending(true);setSendError("");setAttempt(pending);
    try{
      const message=await (pending.file?messageApi.upload(conversation.id,pending.file,pending.body,pending.id,pending.replyToId):messageApi.send(conversation.id,pending.body,pending.id,pending.replyToId));
      onChanged(message);
      if(mounted.current){
        setMessages(current=>merge(current,[{...message,status:strongest(message.status,receiptStatus.current.get(message.id)??"sent")} ]));pendingId.current=null;setDraft("");setAttempt(null);setReplyTarget(null);setFile(null);setFileError("");toBottom(true);
        requestAnimationFrame(()=>composer.current?.focus());
      }
    }catch(failure){
      if(failure instanceof AuthError&&failure.status===401)router.replace("/login");
      else if(mounted.current){
        if(pending.file&&failure instanceof AuthError&&failure.status>=400&&failure.status<500&&failure.status!==429){
          setAttempt(null);pendingId.current=null;setFileError(failure.message);
        }else setSendError(failure instanceof Error?failure.message:"Send could not be confirmed.");
      }
    }finally{sendLock.current=false;if(mounted.current)setSending(false)}
  }
  function chooseFile(selected:File){
    setFileError("");
    if(!selected.size||selected.size>MAX_ATTACHMENT){setFileError("Choose a non-empty file up to 5 MB.");return}
    if(!allowedFiles.split(",").some(ext=>selected.name.toLowerCase().endsWith(ext))){setFileError("Choose an image, PDF, text, CSV or Office document.");return}
    setFile(selected);
  }
  function chooseReply(message:Message){
    if(attempt||sending)return;
    setReactionMenu(null);
    setReplyTarget({id:message.id,sender_id:message.sender_id,sender_name:message.sender_name,body:message.body.slice(0,240),created_at:message.created_at});
    requestAnimationFrame(()=>composer.current?.focus());
  }
  function jumpToQuote(id:number){
    document.getElementById(`message-${id}`)?.scrollIntoView({block:"center",behavior:"auto"});
  }
  return <>
    <div className="thread-tools"><span className="thread-connection"><span className={`connection-dot ${state}`} aria-hidden="true"/> <span className="live-status" role="status">{state==="connected"?"Live":state==="connecting"?"Connecting...":"Reconnecting..."}</span></span><button type="button" className="workspace-small-button thread-refresh" disabled={loading||sending||olderLoading} onClick={()=>{setLoading(true);setRevision(n=>n+1);onChanged()}}><RefreshCw size={16} aria-hidden="true"/><span>Refresh messages</span></button></div>
    <div className="message-thread" ref={scroll} onScroll={()=>{const el=scroll.current;if(el)stickToBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80}} aria-label="Message history" role="region">
      {loading&&<p role="status" className="workspace-feedback">Loading messages...</p>}
      {error&&<div className="error-notice" role="alert">{error}<button className="workspace-small-button" type="button" onClick={()=>setRevision(n=>n+1)}>Retry history</button></div>}
      {!loading&&cursor&&<button type="button" className="workspace-small-button load-older" disabled={olderLoading} onClick={older}>{olderLoading?"Loading...":"Load older messages"}</button>}
      {!loading&&!error&&messages.length===0&&<div className="thread-empty"><span className="thread-empty-symbol" aria-hidden="true"><SmilePlus size={30}/></span><strong>No messages yet.</strong><span>Say hello and start the conversation.</span></div>}
      {reactionError&&<p role="alert" className="error-notice">{reactionError}</p>}
      {messages.map((message,index)=>{
        const own=message.sender_id===ownerId;
        const reactions=message.reactions??[];
        const counts=new Map<string,Reaction[]>();
        for(const r of reactions)counts.set(r.emoji,[...(counts.get(r.emoji)??[]),r]);
        return <div key={message.id} id={`message-${message.id}`}>{(index===0||day(messages[index-1].created_at)!==day(message.created_at))&&<p className="thread-date">{day(message.created_at)}</p>}
          <div className={`thread-row${own?" own":""}`}><div className="thread-bubble">
          {!own&&conversation.type==="group"&&<strong className="thread-sender">{message.sender_name}</strong>}
          {message.reply_to&&<div className="quoted-message" data-testid="message-quote">
            {messages.some(item=>item.id===message.reply_to?.id)?<button type="button" className="quote-jump" aria-label="Go to quoted message" onClick={()=>jumpToQuote(message.reply_to!.id)}><strong>{message.reply_to.sender_id===ownerId?"You":message.reply_to.sender_name}</strong><span>{message.reply_to.body}</span></button>:<><strong>{message.reply_to.sender_id===ownerId?"You":message.reply_to.sender_name}</strong><span>{message.reply_to.body}</span></>}
          </div>}{message.reply_unavailable&&<div className="quoted-message unavailable" data-testid="message-quote">Quoted message unavailable</div>}
          {message.attachment&&<AttachmentCard message={message} onImageLoad={()=>toBottom()}/>}{(!message.attachment||message.body!==`Attachment: ${message.attachment.filename}`)&&<p>{message.body}</p>}<div className="thread-meta"><time>{time(message.created_at)}</time>{own&&<span className={message.status==="read"?"receipt-read":""} title={message.status === "read" ? "Read" : message.status === "delivered" ? "Delivered" : "Sent"} aria-label={message.status === "read" ? "Read" : message.status === "delivered" ? "Delivered" : "Sent"}>{message.status==="sent"?<Check size={15} aria-hidden="true"/>:<CheckCheck size={17} strokeWidth={message.status==="read"?2.8:1.7} aria-hidden="true"/>}</span>}</div>
          {!!counts.size&&<div className="reaction-chips" aria-label="Message reactions">{[...counts].map(([emoji,users])=><button type="button" key={emoji} className="reaction-chip" disabled={reactionBusy} aria-pressed={users.some(r=>r.user_id===ownerId)} aria-label={`${emoji} ${users.length} ${users.length===1?"reaction":"reactions"}`} onClick={()=>void react(message,emoji)}>{emoji} <span>{users.length}</span></button>)}</div>}
          {reactionMenu===message.id&&<div className="reaction-picker" role="group" aria-label="Choose reaction" onKeyDown={e=>{if(e.key==="Escape")setReactionMenu(null)}}>{EMOJI.map(emoji=><button key={emoji} type="button" title={emoji} aria-label={`React ${emoji}`} aria-pressed={reactions.some(r=>r.user_id===ownerId&&r.emoji===emoji)} disabled={reactionBusy} onClick={()=>void react(message,emoji)}>{emoji}</button>)}</div>}
          </div><div className="message-actions"><button type="button" className="reply-toggle" title="Reply" aria-label={`Reply to message ${message.id}`} disabled={!!attempt||sending} onClick={()=>chooseReply(message)}><ReplyIcon size={18} aria-hidden="true"/></button><button type="button" className="reaction-toggle" title="Add reaction" aria-label={`Add reaction to message ${message.id}`} aria-expanded={reactionMenu===message.id} onClick={()=>setReactionMenu(current=>current===message.id?null:message.id)}><SmilePlus size={19} aria-hidden="true"/></button></div></div></div>;
      })}
      {attempt&&<div className="thread-row own"><div className="thread-bubble pending">{replyTarget&&<div className="quoted-message"><strong>{replyTarget.sender_id===ownerId?"You":replyTarget.sender_name}</strong><span>{replyTarget.body}</span></div>}{attempt.file&&<div className="attachment-pending">{attempt.file.name}</div>}<p>{attempt.body}</p><div className="thread-meta">{sending?"Sending...":<><AlertCircle size={14} aria-hidden="true"/>Send not confirmed</>}</div></div></div>}
    </div>
    <div className={`typing-status${Object.values(typers).length?" has-typing":""}`} aria-live="polite">{Object.values(typers).length>0&&<><div className="typing-bubble" data-testid="typing-dots" aria-hidden="true"><i/><i/><i/></div><span>{Object.values(typers).join(", ")} {Object.values(typers).length===1?"is":"are"} typing...</span></>}</div>
    <form className="message-composer" onSubmit={event=>{event.preventDefault();void send()}}>
      {sendError&&<div className="send-error error-notice" role="alert">{sendError} Retry uses the same message identifier.</div>}
      {replyTarget&&<div className="reply-compose" aria-label="Reply preview"><ReplyIcon size={19} aria-hidden="true"/><div><strong>Replying to {replyTarget.sender_id===ownerId?"yourself":replyTarget.sender_name}</strong><p>{replyTarget.body}</p></div><button type="button" className="workspace-icon" aria-label="Cancel reply" disabled={!!attempt||sending} onClick={()=>{setReplyTarget(null);composer.current?.focus()}}><X size={19}/></button></div>}
      {fileError&&<p role="alert" className="error-notice">{fileError}</p>}
      {file&&<div className="attachment-preview" aria-label="Attachment preview"><FilePreview key={file.name+file.lastModified} file={file}/><button type="button" className="workspace-icon" aria-label="Remove attachment" disabled={!!attempt||sending} onClick={()=>setFile(null)}><X size={19}/></button></div>}
      <input ref={picker} type="file" accept={allowedFiles} hidden aria-label="Choose attachment" onChange={e=>{const f=e.target.files?.[0];if(f)chooseFile(f);e.target.value=""}}/>
      <div className="composer-row"><details className="composer-menu" onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.removeAttribute("open")}}><summary className="composer-tool" aria-label="Add attachment"><Plus size={23}/></summary><div className="composer-menu-panel"><button type="button" disabled={!!attempt||sending} aria-label="Attach file" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");picker.current?.click()}}><Paperclip size={21}/> File or photo</button><button type="button" aria-label="Open camera" disabled={!!attempt||sending} onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");setCamera(true)}}><Camera size={21}/> Camera</button><span>Share contact · Coming soon</span><span>Location · Coming soon</span></div></details><textarea ref={composer} aria-label="Message" placeholder="Write a message" value={draft}
        maxLength={file?500:4000} rows={1} disabled={sending||!!attempt} onChange={e=>{setDraft(e.target.value);typing(e.target.value)}}
        onKeyDown={event=>{if(event.key==="Escape"&&replyTarget&&!attempt){setReplyTarget(null);return}if(event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void send()}}}/>
      <details className="composer-menu emoji-menu" onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.removeAttribute("open")}}><summary className="composer-tool" aria-label="Choose emoji"><Smile size={23}/></summary><div className="composer-menu-panel emoji-panel">{[...EMOJI,"😊","🎉","👍","❤️","👋","✨"].filter((v,i,a)=>a.indexOf(v)===i).map(emoji=><button type="button" key={emoji} aria-label={`Insert ${emoji}`} disabled={!!attempt||sending} onClick={e=>{const next=draft+emoji;if(next.length<=(file?500:4000)){setDraft(next);typing(next)}e.currentTarget.closest("details")?.removeAttribute("open");composer.current?.focus()}}>{emoji}</button>)}</div></details>
      <button type="submit" className="composer-send" aria-label={attempt&&!sending?"Retry send":"Send message"} disabled={sending||loading||olderLoading||(!attempt&&!draft.trim()&&!file)}><Send size={21} aria-hidden="true"/><span>{sending?"Sending":attempt?"Retry":"Send"}</span></button></div>
      <p className="composer-hint">{draft.length>3800?`${draft.length}/4000 characters · `:""}{state==="connected"?"Messages update live.":"Sending still works when the connection is available. Reconnecting for live updates."}</p>
    </form>
    {camera&&<CameraCapture onClose={()=>setCamera(false)} onPhoto={f=>{setCamera(false);chooseFile(f)}}/>}
  </>;
}
