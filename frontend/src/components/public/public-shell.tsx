import Link from "next/link";
import { ArrowRight, ChevronDown, Globe2, Menu, Sparkles } from "lucide-react";
import { ProjectMark } from "@/components/auth/auth-frame";
import styles from "./public-shell.module.css";

const links = [{href:"/help",label:"Help"},{href:"/blog",label:"Blog"},{href:"/developers",label:"Developers"},{href:"/mission",label:"Our mission"}];

export function LanguageSelector(){
  return <details className={styles.language}><summary aria-label="Language: English"><Globe2 size={18}/><span>English</span><ChevronDown size={14}/></summary><div className={styles.languageMenu}><strong>English <span aria-label="selected">✓</span></strong><p>More languages coming soon.</p></div></details>;
}
export function PublicHeader(){return <header className={styles.header}><div className={styles.navInner}>
  <Link href="/" className={styles.brand} aria-label="Secure Messaging Platform home"><ProjectMark/><span>Secure Messaging <b>Platform</b></span></Link>
  <nav aria-label="Main navigation" className={styles.nav}>{links.map(item=><Link key={item.href} href={item.href}>{item.label}</Link>)}</nav>
  <div className={styles.actions}><LanguageSelector/><Link href="/login" className={styles.login}>Log in</Link><Link href="/register" className={styles.start}>Get started <ArrowRight size={16}/></Link></div>
  <details className={styles.mobileNav}><summary aria-label="Open navigation"><Menu size={23}/></summary><nav aria-label="Mobile navigation">{links.map(item=><Link key={item.href} href={item.href}>{item.label}</Link>)}<Link href="/login">Log in</Link><Link href="/register">Get started</Link><LanguageSelector/></nav></details>
</div></header>}

export function PlantBanner(){return <aside className={styles.plantBanner} aria-label="Start chatting"><div className={styles.plantInner}>
  <svg viewBox="0 0 92 66" aria-hidden="true" className={styles.plant}><path d="M44 51C43 36 47 24 54 10" stroke="#426b4e" strokeWidth="3.5" fill="none" strokeLinecap="round"/><path d="M46 35C28 37 19 30 18 16c15-1 24 5 28 19Z" fill="#729c76"/><path d="M49 27C50 14 63 6 78 8c-4 15-15 21-29 19Z" fill="#3c8262"/><path d="M44 46C29 45 21 42 15 34c14-6 24-2 29 12Z" fill="#9abe90"/><path d="M28 48h34l-5 15H33Z" fill="#d19d80"/><path d="M25 45h40v6H25Z" fill="#bb8268"/><circle cx="10" cy="11" r="3" fill="#ebcb71"/><path d="m81 17 1 5 5 1-5 1-1 5-1-5-5-1 5-1Z" fill="#ebcb71"/></svg>
  <p><b>Let your conversations grow.</b> <span>Get chatting with the web app — one hello at a time.</span></p><Link href="/register">Get started <ArrowRight size={15}/></Link>
</div></aside>}

export function PublicFooter(){return <footer className={styles.footer}><div className={styles.footerGrid}><div><Link href="/" className={styles.brand}><ProjectMark/><span>Secure Messaging <b>Platform</b></span></Link><p>Built as a student assignment. Not affiliated with Signal. Simulated verification; no real end-to-end encryption.</p></div><div><h3>Explore</h3>{links.map(item=><Link key={item.href} href={item.href}>{item.label}</Link>)}</div><div><h3>Web app</h3><Link href="/register">Get started</Link><Link href="/login">Log in</Link><Link href="/chats">Conversations</Link></div><div><h3>Resources</h3><a href="https://github.com/riyasainii448/secure-messaging-platform">GitHub repository</a><a href="https://github.com/riyasainii448/secure-messaging-platform/blob/main/README.md">Setup guide</a></div></div><div className={styles.footerBottom}><span><Sparkles size={14}/> Made by Riya, with AI friends, coffee and an impressive number of tokens.</span><Link href="/">Home</Link></div></footer>}

export function PublicPage({children}:{children:React.ReactNode}){return <div className={styles.page}><a className={styles.skip} href="#content">Skip to content</a><PublicHeader/>{children}<PublicFooter/></div>}
