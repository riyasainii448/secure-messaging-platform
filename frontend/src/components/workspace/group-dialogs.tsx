"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/auth/fields";
import { directoryApi, type Conversation, type PublicUser } from "@/lib/directory-api";
import { groupApi, type GroupMember } from "@/lib/group-api";
import { X, UsersRound } from "lucide-react";

export function Modal({title,onClose,busy,children,closeLabel="Close group dialog"}:{title:string;onClose:()=>void;busy:boolean;children:ReactNode;closeLabel?:string}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close()},[]);
  return <dialog ref={ref} className="group-dialog" aria-labelledby="group-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>
    <header><h2 id="group-dialog-title">{title}</h2><button className="workspace-icon" type="button" aria-label={closeLabel} disabled={busy} onClick={onClose}><X size={22}/></button></header>
    <div className="group-dialog-body">{children}</div>
  </dialog>;
}
function errorText(error:unknown){return error instanceof Error?error.message:"Something went wrong. Please retry."}

function PeoplePicker({excluded,selected,onToggle,busy}:{excluded:number[];selected:PublicUser[];onToggle:(user:PublicUser)=>void;busy:boolean}){
  const [query,setQuery]=useState("");
  const [people,setPeople]=useState<PublicUser[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      setLoading(true);setError("");
      try{
        const rows=query.trim()?await directoryApi.search(query,controller.signal):(await directoryApi.contacts("",controller.signal)).map(x=>x.user);
        if(!controller.signal.aborted)setPeople(rows);
      }catch(e){if(!controller.signal.aborted)setError(errorText(e))}
      finally{if(!controller.signal.aborted)setLoading(false)}
    },query.trim()?180:0);
    return()=>{clearTimeout(timer);controller.abort()};
  },[query,retry]);
  const visible=people.filter(p=>!excluded.includes(p.id));
  return <div className="group-picker">
    <label>Find people<input type="search" placeholder="Search name, username or phone" value={query} onChange={e=>setQuery(e.target.value)} disabled={busy}/></label>
    {!!selected.length&&<div className="group-chips">{selected.map(p=><button key={p.id} type="button" className="workspace-small-button" onClick={()=>onToggle(p)} disabled={busy} aria-label={`Deselect ${p.display_name}`}>{p.display_name} <X size={14}/></button>)}</div>}
    {loading?<p role="status">Loading people...</p>:error?<p role="alert">{error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:visible.length?<ul aria-label="People to select">{visible.map(p=><li key={p.id}><label className="group-person"><Avatar name={p.display_name} path={p.avatar_url} size={36}/><span className="conversation-copy"><strong>{p.display_name}</strong><small>{p.username?`@${p.username}`:"User"}</small></span><input type="checkbox" aria-label={`Select ${p.display_name}`} checked={selected.some(x=>x.id===p.id)} disabled={busy} onChange={()=>onToggle(p)}/></label></li>)}</ul>:<p>No matching people. Search for other registered users.</p>}
  </div>;
}

export function CreateGroup({onClose,onCreated}:{onClose:()=>void;onCreated:(c:Conversation)=>void}){
  const [name,setName]=useState("");const [selected,setSelected]=useState<PublicUser[]>([]);
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");const lock=useRef(false);
  async function create(){
    if(lock.current||!name.trim()||!selected.length)return;
    lock.current=true;setBusy(true);setError("");
    try{onCreated(await groupApi.create(name,selected.map(p=>p.id)))}catch(e){setError(errorText(e))}finally{lock.current=false;setBusy(false)}
  }
  return <Modal title="New group" onClose={onClose} busy={busy}>
    <form onSubmit={e=>{e.preventDefault();void create()}}>
      <div className="detail-profile"><span className="group-hero-avatar"><UsersRound size={32}/></span><h3>Bring people together</h3><p>Name your group and choose who to invite.</p></div>
      <label>Group name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)} placeholder="Name your group" disabled={busy} required/></label>
      <p className="group-note">Choose at least one person. You will be the administrator.</p>
      <PeoplePicker excluded={[]} selected={selected} onToggle={p=>setSelected(current=>current.some(x=>x.id===p.id)?current.filter(x=>x.id!==p.id):current.length<49?[...current,p]:current)} busy={busy}/>
      {error&&<p role="alert" className="error-notice">{error}</p>}
      <button className="workspace-small-button group-primary" disabled={busy||!name.trim()||!selected.length} type="submit">{busy?"Creating...":`Create group (${selected.length+1} members)`}</button>
    </form>
  </Modal>;
}

export function GroupDetails({conversation,ownerId,version,onClose,onChanged,onLeft}:{conversation:Conversation;ownerId:number;version:number;onClose:()=>void;onChanged:(c?:Conversation)=>void;onLeft:()=>void}){
  const [roster,setRoster]=useState<GroupMember[]>([]);const [name,setName]=useState(conversation.name??"");
  const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);const [selected,setSelected]=useState<PublicUser[]>([]);
  const [showAdd,setShowAdd]=useState(false);const [confirm,setConfirm]=useState<{id:number;name:string}|null>(null);const lock=useRef(false);
  const cid=conversation.id;
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(async()=>{setLoading(true);setError("");try{const rows=await groupApi.roster(cid,controller.signal);if(!controller.signal.aborted)setRoster(rows)}catch(e){if(!controller.signal.aborted)setError(errorText(e))}finally{if(!controller.signal.aborted)setLoading(false)}},0);
    return()=>{clearTimeout(timer);controller.abort()};
  },[cid,version,retry]);
  const own=roster.find(m=>m.user.id===ownerId);const admin=own?.role==="admin";
  async function act(operation:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError("");try{await operation()}catch(e){setError(errorText(e))}finally{lock.current=false;setBusy(false)}}
  function remove(){if(!confirm)return;void act(async()=>{await groupApi.remove(cid,confirm.id);if(confirm.id===ownerId){onLeft();return}setConfirm(null);setRoster(await groupApi.roster(cid));onChanged()})}
  return <Modal title="Group details" onClose={onClose} busy={busy}>
    <div className="detail-profile"><span className="group-hero-avatar"><UsersRound size={32}/></span><h3>{conversation.name}</h3><p>{conversation.member_count} members in this group</p></div>
    {loading&&<p role="status">Loading members...</p>}
    {error&&<p role="alert" className="error-notice">{error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Reload details</button></p>}
    {own&&<>
      {admin&&<form className="group-rename" onSubmit={e=>{e.preventDefault();void act(async()=>onChanged(await groupApi.rename(cid,name)) )}}><label>Group name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)} disabled={busy}/></label><button className="workspace-small-button" disabled={busy||!name.trim()||name.trim()===conversation.name}>Save name</button></form>}
      <h3>{roster.length} members</h3>
      <ul className="group-roster" aria-label="Group members">{roster.map(m=><li key={m.user.id}><Avatar name={m.user.display_name} path={m.user.avatar_url} size={36}/><span className="conversation-copy"><strong>{m.user.display_name}{m.user.id===ownerId?" (you)":""}</strong><small>{m.role==="admin"?"Administrator":"Member"}</small></span>{admin&&m.user.id!==ownerId&&<div className="group-member-actions"><button className="workspace-small-button" disabled={busy} type="button" onClick={()=>void act(async()=>{setRoster(await groupApi.role(cid,m.user.id,m.role==="admin"?"member":"admin"));onChanged()})}>{m.role==="admin"?"Remove admin":"Make admin"}</button><button className="workspace-small-button danger-button" disabled={busy} type="button" aria-label={`Remove ${m.user.display_name}`} onClick={()=>setConfirm({id:m.user.id,name:m.user.display_name})}>Remove</button></div>}</li>)}</ul>
      {admin&&<><button className="workspace-small-button" disabled={busy} type="button" onClick={()=>setShowAdd(v=>!v)}>{showAdd?"Cancel adding":"Add member"}</button>{showAdd&&<><PeoplePicker excluded={roster.map(m=>m.user.id)} selected={selected} onToggle={p=>setSelected(current=>current[0]?.id===p.id?[]:[p])} busy={busy}/><button className="workspace-small-button" type="button" disabled={busy||!selected.length} onClick={()=>void act(async()=>{setRoster(await groupApi.add(cid,selected[0].id));setSelected([]);setShowAdd(false);onChanged()})}>Add selected member</button></>}</>}
      {confirm?<div className="group-confirm" role="group" aria-label="Confirm group change"><p>{confirm.id===ownerId?"Leave this group? You will lose access to its history.":`Remove ${confirm.name} from the group?`}</p><button type="button" className="workspace-small-button" disabled={busy} onClick={()=>setConfirm(null)}>Cancel</button> <button type="button" className="workspace-small-button danger-button" disabled={busy} onClick={remove}>{confirm.id===ownerId?"Confirm leave":"Confirm removal"}</button></div>:<button className="workspace-small-button danger-button group-leave" type="button" disabled={busy} onClick={()=>setConfirm({id:ownerId,name:"you"})}>Leave group</button>}
      {admin&&<p className="group-note">The final administrator must promote another member before leaving a non-empty group.</p>}
    </>}
  </Modal>;
}
