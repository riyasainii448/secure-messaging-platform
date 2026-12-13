"use client";
import { useRef, useState } from "react";
import { Avatar, AVATARS } from "@/components/auth/fields";
import { request } from "@/lib/directory-api";
import { authApi, type Profile } from "@/lib/auth-api";
import { useRouter } from "next/navigation";
import { useTheme, type Theme } from "@/lib/theme";
import { Modal } from "./group-dialogs";
import { Monitor, Sun, Moon, LogOut } from "lucide-react";

export function SettingsDialog({profile,onSaved,onClose}:{profile:Profile;onSaved:(p:Profile)=>void;onClose:()=>void}){
  const {theme,change}=useTheme();
  const router=useRouter();
  const [signingOut,setSigningOut]=useState(false);
  const [name,setName]=useState(profile.display_name),[avatar,setAvatar]=useState(profile.avatar_url);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const lock=useRef(false);
  async function save(){
    if(lock.current||!name.trim())return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    try{const result=await request<Profile>("/users/me","PATCH",{display_name:name,avatar_url:avatar});onSaved(result);setName(result.display_name);setNotice("Profile saved.")}
    catch(e){setError(e instanceof Error?e.message:"Unable to save profile.")}
    finally{lock.current=false;setBusy(false)}
  }
  async function signOut(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setSigningOut(true);setError("");setNotice("");
    try{await authApi.logout();router.replace("/login")}
    catch(e){setError(e instanceof Error?e.message:"Unable to sign out. Please retry.")}
    finally{lock.current=false;setBusy(false);setSigningOut(false)}
  }
  return <Modal title="Settings" closeLabel="Close settings" onClose={onClose} busy={busy}>
    <section aria-label="Profile settings" className="settings-section">
      <div className="settings-profile"><Avatar name={name} path={avatar} size={64}/><div><h3>{name.trim()||"Your profile"}</h3><p className="group-note">{profile.username?`@${profile.username}`:profile.phone_number}</p>{profile.username&&profile.phone_number&&<p className="group-note">{profile.phone_number} · only shown here</p>}</div></div>
      <form onSubmit={e=>{e.preventDefault();void save()}}>
        <label>Display name<input maxLength={100} value={name} onChange={e=>{setName(e.target.value);setNotice("")}} required disabled={busy}/></label>
        <fieldset className="avatar-fieldset"><legend>Profile picture</legend><div className="avatar-grid settings-avatars">{[null,...AVATARS].map((path,index)=><button key={path??"initials"} type="button" aria-pressed={avatar===path} aria-label={path?`Avatar ${index}`:"Initials avatar"} className={`avatar-option${avatar===path?" chosen":""}`} disabled={busy} onClick={()=>{setAvatar(path);setNotice("")}}><Avatar name={name} path={path} size={40}/>{path?`Avatar ${index}`:"Initials"}</button>)}</div></fieldset>
        {error&&<p role="alert" className="error-notice">{error}</p>}{notice&&<p role="status" className="settings-success">{notice}</p>}
        <button className="workspace-small-button group-primary" type="submit" disabled={busy||!name.trim()||(name.trim()===profile.display_name&&avatar===profile.avatar_url)}>{busy&&!signingOut?"Saving...":"Save profile"}</button>
      </form>
      <button className="workspace-small-button danger-button" type="button" disabled={busy} onClick={()=>void signOut()}><LogOut size={18} aria-hidden="true"/>{signingOut?"Signing out...":"Sign out"}</button>
    </section>
    <section className="settings-section" aria-label="Appearance"><h3>Appearance</h3><p className="group-note">Choose how the app looks on this device.</p>
      <fieldset className="theme-options"><legend className="sr-only">Theme</legend>{([{id:"system",label:"System",icon:Monitor},{id:"light",label:"Light",icon:Sun},{id:"dark",label:"Dark",icon:Moon}] as const).map(({id,label,icon:Icon})=><label key={id} className={`theme-option${theme===id?" chosen":""}`}><Icon size={22} aria-hidden="true"/><span>{label}</span><input type="radio" name="theme" value={id} checked={theme===id} onChange={()=>change(id as Theme)}/></label>)}</fieldset>
    </section>
    <section className="settings-section" aria-label="Planned features"><h3>More settings</h3><p className="group-note">More options are on the way.</p><ul className="coming-soon-list">{["Privacy controls","Notification preferences","Voice and video calls","Stories","Linked devices"].map(label=><li key={label}><span>{label}</span><span className="coming-soon">Coming soon</span></li>)}</ul></section>
    <section className="settings-section"><h3>Security and privacy</h3><p className="group-note">Verification uses a fixed code. Messages are stored on the server and are not end-to-end encrypted.</p></section>
  </Modal>;
}
