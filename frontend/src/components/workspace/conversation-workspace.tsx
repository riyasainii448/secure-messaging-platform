"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, LogOut, MessageCircle, MessageSquarePlus, Search, Settings, UsersRound, UserPlus, Users, X, Info, MoreHorizontal, MessageCirclePlus, NotebookPen, Ellipsis, Archive, Phone, Sparkles, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/auth/fields";
import { SettingsDialog } from "./settings-dialog";
import { CreateGroup, GroupDetails, Modal } from "./group-dialogs";
import { MessageThread } from "./message-thread";
import { useRealtime } from "@/lib/realtime";
import { messageApi } from "@/lib/message-api";
import { AuthError, authApi, type Profile } from "@/lib/auth-api";
import { directoryApi, type Contact, type Conversation, type PublicUser } from "@/lib/directory-api";

function title(conversation: Conversation) {
  return conversation.is_self ? "Note to Self" : conversation.type === "group" ? conversation.name || "Group" : conversation.direct_peer?.display_name || "Direct chat";
}
function timestamp(value: number) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}
function ConversationAvatar({ item }: { item: Conversation }) {
  if(item.is_self)return <span className="group-avatar self-avatar"><NotebookPen size={22}/></span>;
  return item.type === "group" ? <span className="group-avatar"><Users size={21} aria-hidden="true" /></span> :
    <Avatar name={title(item)} path={item.direct_peer?.avatar_url ?? null} size={44} />;
}

export function ConversationWorkspace({ profile: initialProfile }: { profile: Profile }) {
  const [profile,setProfile]=useState(initialProfile);
  const router = useRouter();
  const [tab, setTab] = useState<"chats" | "contacts">("chats");
  const [query, setQuery] = useState("");
  const [unreadOnly,setUnreadOnly]=useState(false);
  const [toast,setToast]=useState<{text:string;id:number;conversationId:number}|null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [results, setResults] = useState<PublicUser[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [groupDialog,setGroupDialog]=useState<"create"|"details"|"settings"|"contact"|"calls"|"invite"|"stories"|null>(null);
  const [groupVersion,setGroupVersion]=useState(0);
  const lock = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const live = useRealtime(profile.id, event => {
    if(event.type === "message.new") {
      const message=event.payload;
      setRevision(n=>n+1);
      if(message.sender_id!==profile.id){
        void messageApi.receipts(message.conversation_id,[message.id],"delivered").catch(()=>{});
        if(selected?.id!==message.conversation_id&&document.visibilityState==="visible")setToast({text:`New message from ${message.sender_name}`,id:message.id,conversationId:message.conversation_id});
      }
    } else if(event.type === "receipt.updated" && event.payload.recipient_id === profile.id && event.payload.status === "read") {
      setRevision(n=>n+1);
    } else if(event.type === "presence.updated" && !event.payload.online) {
      const {user_id,last_seen_at}=event.payload;
      setSelected(current=>current?.direct_peer?.id===user_id?{...current,direct_peer:{...current.direct_peer,last_seen_at}}:current);
      setContacts(current=>current.map(contact=>contact.user.id===user_id?{...contact,user:{...contact.user,last_seen_at}}:contact));
      setResults(current=>current.map(user=>user.id===user_id?{...user,last_seen_at}:user));
    } else if(event.type === "profile.updated") {
      setRevision(n=>n+1);
      if(event.payload.user_id===profile.id)void authApi.me().then(setProfile).catch(()=>{});
      if(selected){void refreshSelected(selected.id);setGroupVersion(n=>n+1)}
    } else if(event.type === "group.updated") {
      setRevision(n=>n+1);
      if(selected?.id===event.payload.conversation_id){
        if(!event.payload.active){setSelected(null);setGroupDialog(null);setNotice("You are no longer a member of this group.")}
        else {setGroupVersion(n=>n+1);void refreshSelected(event.payload.conversation_id)}
      }
    } else if(event.type === "connection.ready") {
      setRevision(n=>n+1);
      if(selected?.type==="group"){setGroupVersion(n=>n+1);void refreshSelected(selected.id)}
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      // Preserve the visible conversation list while background events refresh it.
      setLoadError("");
      try {
        if (tab === "chats") {
          const rows = await directoryApi.conversations(query, controller.signal);
          if (!controller.signal.aborted) setConversations(rows);
        } else {
          const [rows, matches] = await Promise.all([
            directoryApi.contacts(query, controller.signal),
            query.trim() ? directoryApi.search(query, controller.signal) : Promise.resolve([]),
          ]);
          if (!controller.signal.aborted) { setContacts(rows); setResults(matches); }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof AuthError && error.status === 401) router.replace("/login");
        else setLoadError(error instanceof Error ? error.message : "Unable to load data.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    };
    const timer = window.setTimeout(() => void run(), query.trim() ? 200 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [tab, query, revision, router]);

  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(null),5000);return()=>clearTimeout(timer)},[toast]);
  const emit = live.send;
  const selectedId=selected?.id;
  useEffect(()=>{if(selectedId&&live.state==="connected")emit("presence.get")},[selectedId,live.state,emit]);

  async function refreshSelected(cid:number){
    try{const row=await directoryApi.conversation(cid);setSelected(current=>current?.id===cid?row:current)}
    catch(error){if(error instanceof AuthError&&error.status===404){setSelected(current=>current?.id===cid?null:current);setGroupDialog(null);setNotice("You are no longer a member of this group.")}}
  }
  function switchTab(next: "chats" | "contacts") {
    if (next !== tab || query) setLoading(true);
    setTab(next); setQuery(""); setUnreadOnly(false); setSelected(null); setNotice(""); setActionError("");
  }
  function newChat() {
    switchTab("contacts");
    requestAnimationFrame(() => input.current?.focus());
  }
  async function act(operation: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setActionError(""); setNotice("");
    try { await operation(); }
    catch (error) {
      if (error instanceof AuthError && error.status === 401) router.replace("/login");
      else setActionError(error instanceof Error ? error.message : "Action failed. Please retry.");
    } finally { lock.current = false; setBusy(false); }
  }
  function openNotification(conversationId:number) {
    void act(async () => {
      const item = await directoryApi.conversation(conversationId);
      setTab("chats"); setQuery(""); setUnreadOnly(false); setSelected(item); setToast(null); setRevision(n=>n+1);
    });
  }
  function contactPresence(user:PublicUser) {
    if(live.state!=="connected")return "Presence unavailable";
    if(live.online.has(user.id))return "Online";
    return user.last_seen_at ? `Last seen ${new Date(user.last_seen_at).toLocaleString()}` : "Presence unknown";
  }
  function openDirect(person: PublicUser) {
    void act(async () => {
      const item = await directoryApi.direct(person.id);
      setLoading(true); setTab("chats"); setQuery(""); setUnreadOnly(false); setSelected(item); setRevision((value) => value + 1);
    });
  }
  function openSelf(){
    void act(async()=>{
      const item=await directoryApi.self();
      setLoading(true);setTab("chats");setQuery("");setUnreadOnly(false);setSelected(item);setRevision(n=>n+1);
    });
  }
  function selectConversation(item: Conversation) {
    setSelected(item); setActionError("");
    void act(async () => {
      const detail = await directoryApi.conversation(item.id);
      setSelected((current) => current?.id === detail.id ? detail : current);
    });
  }
  function add(person: PublicUser) {
    void act(async () => {
      await directoryApi.add(person.id);
      setNotice(`${person.display_name} added to contacts.`);
      setRevision((value) => value + 1);
    });
  }
  function remove(person: PublicUser) {
    void act(async () => {
      await directoryApi.remove(person.id);
      setNotice(`${person.display_name} removed from contacts.`);
      setRevision((value) => value + 1);
    });
  }
  function logout() {
    void act(async () => { await authApi.logout(); router.replace("/login"); });
  }

  const visibleConversations=unreadOnly?conversations.filter(c=>c.unread_count>0):conversations;
  const contactIds = new Set(contacts.map((contact) => contact.user.id));
  const extra = results.filter((person) => !contactIds.has(person.id));
  return (
    <main className={`chat-workspace${selected ? " has-selection" : ""}`}>
      <nav className="workspace-rail" aria-label="Workspace">
        <button type="button" className="rail-profile" aria-label="Open profile settings" title="Profile settings" onClick={()=>setGroupDialog("settings")}><Avatar name={profile.display_name} path={profile.avatar_url} size={38}/></button>
        <button type="button" aria-pressed={tab === "chats"} title="Chats" onClick={() => switchTab("chats")}><MessageCircle size={23} aria-hidden="true" /><span>Chats</span></button>
        <button type="button" aria-pressed={tab === "contacts"} title="Contacts" onClick={() => switchTab("contacts")}><Users size={23} aria-hidden="true" /><span>Contacts</span></button>
        <button className="mobile-calls" type="button" aria-label="Calls" title="Calls" onClick={()=>setGroupDialog("calls")}><Phone size={23} aria-hidden="true"/><span>Calls</span></button>
        <button type="button" aria-label="Settings" title="Settings" onClick={()=>setGroupDialog("settings")}><Settings size={23} aria-hidden="true"/><span>Settings</span></button>
      </nav>
      <aside className="conversation-sidebar" aria-label="Conversation workspace">
        <header className="sidebar-header"><button type="button" className="mobile-profile-button" aria-label="Mobile profile settings" onClick={()=>setGroupDialog("settings")}><Avatar name={profile.display_name} path={profile.avatar_url} size={38}/></button><div><p className="workspace-kicker">Pingnal</p><h1>{tab === "chats" ? "Chats" : "Contacts"}</h1></div>
          <div className="sidebar-actions"><button className="workspace-icon" type="button" aria-label="New group" title="New group" onClick={()=>setGroupDialog("create")}><UsersRound size={23} aria-hidden="true"/></button><button className="workspace-icon" type="button" aria-label="New chat" title="New chat" onClick={newChat}><MessageSquarePlus size={21} aria-hidden="true" /></button><details className="workspace-menu" onKeyDown={e=>{if(e.key==="Escape")e.currentTarget.removeAttribute("open")}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.removeAttribute("open")}}><summary className="workspace-icon" aria-label="More chat options"><Ellipsis size={23}/></summary><div className="workspace-menu-panel"><button type="button" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");newChat()}}>New message</button><button type="button" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");openSelf()}}>Note to Self</button><button type="button" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");setGroupDialog("create")}}>Create group</button><button type="button" onClick={e=>{e.currentTarget.closest("details")?.removeAttribute("open");setGroupDialog("settings")}}>Preferences</button><span><Archive size={16}/> Archived chats · Coming soon</span></div></details></div>
        </header>
        <div className="workspace-search"><Search size={18} aria-hidden="true" />
          <input ref={input} aria-label={tab === "chats" ? "Search conversations" : "Search contacts and users"} placeholder={tab === "chats" ? "Search conversations" : "Search by name, username or phone"} value={query} onChange={(e) => { setLoading(true); setQuery(e.target.value); }} />
          {query && <button className="workspace-icon" type="button" aria-label="Clear search" onClick={() => { setLoading(true); setQuery(""); input.current?.focus(); }}><X size={18} aria-hidden="true" /></button>}
        </div>
        {tab==="chats"&&<div className="conversation-filters" aria-label="Conversation filters"><button type="button" aria-pressed={!unreadOnly} onClick={()=>setUnreadOnly(false)}>All</button><button type="button" aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(true)}>Unread</button></div>}
        <div className="workspace-list">
          {loadError && <div className="workspace-feedback error-notice" role="alert">{loadError}<button type="button" onClick={() => setRevision((n) => n + 1)}>Retry</button></div>}
          {loading && <p className="workspace-feedback" role="status">Loading {tab}…</p>}
          {!loading && !loadError && tab === "chats" && (
            visibleConversations.length ? <ul aria-label="Conversations">{visibleConversations.map((item) => <li key={item.id}>
              <button className={`conversation-row${selected?.id === item.id ? " selected" : ""}${item.unread_count ? " has-unread" : ""}`} type="button" aria-pressed={selected?.id === item.id} onClick={() => selectConversation(item)}>
                <span className="conversation-avatar-wrap"><ConversationAvatar item={item} />{item.type==="direct"&&item.direct_peer&&live.state==="connected"&&live.online.has(item.direct_peer.id)&&<span className="presence-dot" aria-label="Online"/>}</span><span className="conversation-copy"><strong>{title(item)}</strong><small>{item.last_message?.body ?? "No messages yet"}</small></span>
                <span className="conversation-meta"><time>{timestamp(item.updated_at)}</time>{item.unread_count > 0 && <span className="unread-badge" aria-label={`${item.unread_count} unread messages`}>{item.unread_count}</span>}</span>
              </button>
            </li>)}</ul> : <div className="workspace-feedback"><p>{unreadOnly?"No unread conversations.":query ? "No matching conversations." : "No conversations yet."}</p>{!query&&!unreadOnly&&<><p className="empty-list-hint">Recent chats will appear here.</p><div className="welcome-blocks"><button type="button" onClick={newChat}><MessageSquarePlus size={22}/><span>Start a chat<small>Find someone to message</small></span></button><button type="button" onClick={openSelf}><NotebookPen size={22}/><span>Note to Self<small>Save a thought or file</small></span></button><button className="mobile-welcome-extra" type="button" aria-label="Start a new group from welcome" onClick={()=>setGroupDialog("create")}><UsersRound size={22}/><span>New group<small>Bring everyone together</small></span></button><button className="mobile-welcome-extra" type="button" onClick={()=>setGroupDialog("invite")}><Share2 size={22}/><span>Invite friends<small>Share Pingnal</small></span></button><button className="mobile-welcome-extra" type="button" onClick={()=>setGroupDialog("stories")}><Sparkles size={22}/><span>Stories<small>Coming soon</small></span></button></div></>}{query&&"note to self".includes(query.toLowerCase())&&<button type="button" onClick={openSelf}>Open Note to Self</button>}</div>
          )}
          {!loading && !loadError && tab === "contacts" && <>
            {(!query||"note to self".includes(query.toLowerCase()))&&<button type="button" className="self-shortcut" onClick={openSelf}><span className="group-avatar self-avatar"><NotebookPen size={21}/></span><span><strong>Note to Self</strong><small>Save messages and files</small></span><ChevronRight size={17}/></button>}
            <h2 className="list-section-label">Your contacts</h2>
            {contacts.length ? <ul aria-label="Your contacts">{contacts.map(({ user }) => <li className="contact-row" key={user.id}>
              <Avatar name={user.display_name} path={user.avatar_url} size={42} /><span className="conversation-copy"><strong>{user.display_name}</strong><small>{user.username ? `@${user.username}` : "Contact"}</small><small className="last-seen" title={contactPresence(user)}>{contactPresence(user)}</small></span>
              <button className="workspace-small-button" type="button" disabled={busy} aria-label={`Chat with ${user.display_name}`} onClick={() => openDirect(user)}>Chat</button>
              <button className="workspace-icon" type="button" disabled={busy} aria-label={`Remove ${user.display_name}`} title="Remove contact" onClick={() => remove(user)}><X size={17} aria-hidden="true" /></button>
            </li>)}</ul> : <p className="workspace-feedback">No matching contacts.</p>}
            {query.trim() && <><h2 className="list-section-label">Other users</h2>{extra.length ? <ul aria-label="Other users">{extra.map((user) => <li className="contact-row" key={user.id}>
              <Avatar name={user.display_name} path={user.avatar_url} size={42} /><span className="conversation-copy"><strong>{user.display_name}</strong><small>{user.username ? `@${user.username}` : "User"}</small></span>
              <button className="workspace-icon" type="button" disabled={busy} aria-label={`Add ${user.display_name}`} title="Add contact" onClick={() => add(user)}><UserPlus size={19} aria-hidden="true" /></button>
              <button className="workspace-small-button" type="button" disabled={busy} aria-label={`Chat with ${user.display_name}`} onClick={() => openDirect(user)}>Chat</button>
            </li>)}</ul> : <p className="workspace-feedback">No other matching users.</p>}</>}
          </>}
        </div>
        {notice && <p role="status" className="workspace-feedback">{notice}</p>}
        {actionError && !selected && <p role="alert" className="workspace-feedback error-notice">{actionError}</p>}
        <footer className="workspace-profile"><button type="button" className="profile-avatar-button" aria-label="Edit your profile" onClick={()=>setGroupDialog("settings")}><Avatar name={profile.display_name} path={profile.avatar_url} size={38} /></button><div className="conversation-copy"><strong>{profile.display_name}</strong><small>{profile.username ? `@${profile.username}` : "Phone account"}</small></div><button type="button" className="workspace-icon" disabled={busy} aria-label="Sign out" title="Sign out" onClick={logout}><LogOut size={20} aria-hidden="true" /></button></footer>
      </aside>
      <section className="conversation-pane" aria-label="Selected conversation">
        {selected ? <>
          <header className="conversation-header"><button type="button" className="workspace-icon mobile-back" aria-label="Back to conversations" onClick={() => setSelected(null)}><ArrowLeft size={22} aria-hidden="true" /></button><ConversationAvatar item={selected} /><div className="conversation-copy"><h2>{title(selected)}</h2><small>{selected.is_self ? "Your personal notes" : selected.type === "group" ? `${selected.member_count} members` : selected.direct_peer && live.state === "connected" ? (live.online.has(selected.direct_peer.id) ? "Online" : "Offline") : "Direct conversation"}</small>{selected.type==="direct"&&selected.direct_peer?.last_seen_at&&live.state==="connected"&&!live.online.has(selected.direct_peer.id)?<small className="last-seen">Last seen {new Date(selected.direct_peer.last_seen_at).toLocaleString()}</small>:null}</div>{selected.type==="group"&&<button type="button" className="workspace-icon" aria-label="Group details" title="Group details" onClick={()=>setGroupDialog("details")}><MoreHorizontal size={23}/></button>}{selected.type==="direct"&&selected.direct_peer&&<button type="button" className="workspace-icon" aria-label="Conversation details" title="Conversation details" onClick={()=>setGroupDialog("contact")}><Info size={22}/></button>}</header>
          {actionError && <p role="alert" className="workspace-feedback error-notice">{actionError}</p>}
          <MessageThread key={`${selected.id}:${selected.joined_at}`} conversation={selected} ownerId={profile.id} live={live} onChanged={(message)=>{
            if(message) setSelected(current=>current?.id===message.conversation_id?{
              ...current, updated_at:message.created_at,last_message:message,
            }:current);
            setRevision(n=>n+1);
          }} />
        </> : <div className="conversation-empty"><div className="empty-conversation-art" aria-hidden="true"><span className="empty-orbit"/><span className="empty-message one"><MessageCircle size={54} strokeWidth={1.5}/></span><span className="empty-message two"><MessageCirclePlus size={32} strokeWidth={1.7}/></span><span className="empty-sparkle">✦</span></div><h2>Select a conversation</h2><p>Pick up where you left off or say hello to someone new.</p><button type="button" className="workspace-small-button empty-start" onClick={newChat}>Find a contact <ChevronRight size={16} aria-hidden="true" /></button></div>}
        <div className="workspace-disclaimer">Messages are not end-to-end encrypted.</div>
      </section>
      {toast&&<aside className="workspace-toast" role="status"><span>{toast.text}</span><button type="button" disabled={busy} onClick={()=>openNotification(toast.conversationId)}>Open chat</button><button type="button" aria-label="Dismiss notification" onClick={()=>setToast(null)}><X size={18}/></button></aside>}
      {groupDialog==="contact"&&selected?.direct_peer&&<Modal title="Conversation details" closeLabel="Close conversation details" onClose={()=>setGroupDialog(null)} busy={busy}>
        <div className="detail-profile"><Avatar name={selected.direct_peer.display_name} path={selected.direct_peer.avatar_url} size={76}/><h3>{selected.direct_peer.display_name}</h3>{selected.direct_peer.username&&<p>@{selected.direct_peer.username}</p>}</div>
        <div className="detail-card"><h3>Conversation</h3><p>{live.state==="connected"?(live.online.has(selected.direct_peer.id)?"Online":"Offline"):"Connection status unavailable"}</p>{selected.direct_peer.last_seen_at&&!live.online.has(selected.direct_peer.id)&&<p>Last seen {new Date(selected.direct_peer.last_seen_at).toLocaleString()}</p>}</div>
        <div className="detail-card"><h3>Privacy</h3><p>Messages are not end-to-end encrypted.</p></div>
        <button type="button" className="workspace-small-button group-primary" onClick={()=>setGroupDialog(null)}>Back to chat</button>
      </Modal>}
      {(groupDialog==="calls"||groupDialog==="stories"||groupDialog==="invite")&&<Modal title={groupDialog==="calls"?"Calls":groupDialog==="stories"?"Stories":"Invite friends"} closeLabel="Close quick action" busy={false} onClose={()=>setGroupDialog(null)}><div className="detail-card"><h3>{groupDialog==="invite"?"Share Pingnal":"Coming soon"}</h3><p>{groupDialog==="invite"?"Send this page address to a friend yourself. They can create an account and find you.":groupDialog==="calls"?"Voice and video calling is not available yet.":"Stories are not available yet."}</p>{groupDialog==="invite"&&<label>Invitation address<input readOnly value={typeof window!=="undefined"?window.location.origin:""} onFocus={e=>e.currentTarget.select()}/></label>}</div></Modal>}
      {groupDialog==="settings"&&<SettingsDialog profile={profile} onSaved={setProfile} onClose={()=>setGroupDialog(null)}/>}
      {groupDialog==="create"&&<CreateGroup onClose={()=>setGroupDialog(null)} onCreated={row=>{setGroupDialog(null);if(tab!=="chats"||query)setLoading(true);setTab("chats");setQuery("");setUnreadOnly(false);setSelected(row);setRevision(n=>n+1)}}/>}
      {groupDialog==="details"&&selected?.type==="group"&&<GroupDetails key={selected.id} conversation={selected} ownerId={profile.id} version={groupVersion} onClose={()=>setGroupDialog(null)} onChanged={row=>{if(row)setSelected(row);else void refreshSelected(selected.id);setRevision(n=>n+1)}} onLeft={()=>{setGroupDialog(null);setSelected(null);setRevision(n=>n+1);setNotice("You left the group.")}}/>}
    </main>
  );
}
