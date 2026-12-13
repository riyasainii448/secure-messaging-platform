import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CheckCheck, ChevronRight, Github, Heart, MessageCircle, Send, ShieldCheck, Smile, Users, Video, Sparkles, LockKeyhole, Radio, Smartphone } from "lucide-react";
import { PublicHeader, PlantBanner, PublicFooter } from "@/components/public/public-shell";
import { SessionGate } from "@/components/auth/session-gate";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: "Pingnal | Stay in the conversation",
  description: "An original, responsive messaging platform with direct chats, group conversations, live delivery and reactions.",
};

const AVATAR = (n: number) => `/avatars/avatar-${n}.svg`;
function Avatar({ n, size = 38 }: { n: number; size?: number }) {
  return <Image src={AVATAR(n)} alt="" width={size} height={size} loading="eager" className={styles.avatar} />;
}

function HeroPreview() {
  return <div className={styles.heroArt} aria-hidden="true">
    <div className={styles.orbitOne} /><div className={styles.orbitTwo} />
    <span className={styles.artBadge}><Radio size={16} /> Live conversations</span>
    <div className={styles.photoFrame}><Image src="/landing-hero-original.webp" alt="" width={1200} height={800} loading="eager" className={styles.heroPhoto}/></div>
    <div className={styles.phoneMock}><div className={styles.phoneNotch}/><div className={styles.phoneHead}><Avatar n={3} size={32}/><div><b>Weekend crew</b><small>4 members</small></div></div><div className={styles.phoneContent}><span className={styles.mockDate}>Today</span><div className={styles.phoneBubble}><b>Dana</b>Anyone up for coffee? ☕</div><div className={styles.phoneReply}>Count me in!</div><div className={styles.phoneBubble}><b>Charlie</b>See you all at 4 ✨</div><div className={styles.phoneTyping}><i/><i/><i/></div></div><div className={styles.phoneComposer}>Message <Send size={14}/></div></div>
    <div className={styles.floatingReaction}>✨ <span>Good moments.<br/><b>Shared instantly.</b></span></div>
  </div>;
}

function FeatureArt({ kind }: { kind: "text" | "calls" | "reactions" | "groups" }) {
  if (kind === "text") return <div className={`${styles.featureArt} ${styles.textArt}`} aria-hidden="true"><div className={styles.chatTile}><Avatar n={2} size={46}/><span>On my way! 🚲</span></div><div className={`${styles.chatTile} ${styles.chatTileRight}`}><span>See you in a bit.</span><CheckCheck size={22}/></div><div className={styles.typingTile}><i/><i/><i/></div></div>;
  if (kind === "calls") return <div className={`${styles.featureArt} ${styles.callArt}`} aria-hidden="true"><div className={styles.callWindow}><Avatar n={1} size={86}/><span>Alice</span><div className={styles.callControls}><span><Video size={21}/></span><span><Smartphone size={20}/></span></div></div><div className={styles.callCorner}><Avatar n={4} size={55}/></div><div className={styles.soonBadge}><Sparkles size={14}/> Planned</div></div>;
  if (kind === "reactions") return <div className={`${styles.featureArt} ${styles.reactionArt}`} aria-hidden="true"><span className={styles.emojiStar}>✨</span><span className={styles.emojiHeart}>💜</span><span className={styles.emojiSmile}>😊</span><span className={styles.emojiParty}>🎉</span><div className={styles.reactionBar}>❤️ <span>👏</span> 😄 <span>✨</span></div></div>;
  return <div className={`${styles.featureArt} ${styles.groupArt}`} aria-hidden="true"><div className={styles.groupPanel}><div className={styles.groupHeading}><Users size={25}/><b>Weekend crew</b></div><div className={styles.groupAvatars}>{[1,2,3,4].map(n=><Avatar key={n} n={n} size={54}/>)}</div><div className={styles.groupMessage}>Let’s make plans together.</div><div className={styles.groupMessageRight}>Sounds great! <Heart size={14}/></div></div></div>;
}

const features = [
  { kind: "text", title: "Keep the conversation going", description: "Send a message, see when it arrives, and return to your conversations whenever you like.", label: "LIVE MESSAGING", Icon: MessageCircle },
  { kind: "calls", title: "A place for future calls", description: "Voice and video calls are planned extensions. Text messaging is available now.", label: "COMING SOON", Icon: Video },
  { kind: "reactions", title: "A little more expression", description: "Give a message a heart, a smile or a celebration. Reactions make even a small reply feel personal.", label: "REACTIONS", Icon: Smile },
  { kind: "groups", title: "Bring your circle together", description: "Create a group, invite your contacts and manage membership as plans and conversations evolve.", label: "GROUP CONVERSATIONS", Icon: Users },
] as const;

export default function Home() {
  return <SessionGate><div className={styles.page}>
    <a className={styles.skip} href="#content">Skip to content</a>
    <PublicHeader/>
    <PlantBanner/>
    <main id="content">
      <section className={styles.hero}><div className={styles.heroInner}><div className={styles.heroCopy}><span className={styles.kicker}><span/> YOUR CONVERSATIONS, SIMPLIFIED</span><h1>Stay close.<br/> <em>Keep talking.</em></h1><p>A thoughtful messaging experience for your everyday conversations. Connect with friends, share a moment, and bring your favorite people together.</p><div className={styles.heroActions}><Link href="/register" className={styles.primary}>Get started <ArrowRight size={21}/></Link><Link href="/login" className={styles.secondary}>Log in <ChevronRight size={18}/></Link></div><div className={styles.demoNote}><ShieldCheck size={19}/> No download required</div></div><HeroPreview/></div></section>
      <section className={styles.why} id="features"><div className={styles.sectionIntro}><span className={styles.kicker}>MADE FOR CONNECTION</span><h2>Everything that makes<br className={styles.desktopBreak}/> a conversation feel natural.</h2><p>Explore a simple, responsive messaging workspace built around the people in your life.</p></div>
        <div className={styles.privacy} id="safety"><div className={styles.privacyArt} aria-hidden="true"><div className={styles.privacyOrbit}/><div className={styles.shieldCard}><LockKeyhole size={52} strokeWidth={1.65}/><span>Account session</span><div><i/><i/><i/><i/><i/><i/></div></div><div className={styles.securityPill}><ShieldCheck size={21}/> Account access</div><div className={styles.securityPillTwo}><CheckCheck size={20}/> Message status</div></div><div className={styles.privacyCopy}><span className={styles.kicker}>BUILT WITH CARE</span><h2>Know what your conversations are protected by.</h2><p>Account sessions and conversation membership checks keep access organized, while messages are saved across visits.</p><div className={styles.safetyNotice}><ShieldCheck size={22}/><span><b>Security note.</b> Verification uses a fixed code and messages are not end-to-end encrypted. Avoid sharing sensitive information.</span></div></div></div>
        <div className={styles.featureGrid}>{features.map(({kind,title,description,label,Icon})=><article className={styles.featureCard} key={kind}><FeatureArt kind={kind}/><div className={styles.cardCopy}><span className={styles.cardLabel}><Icon size={16}/>{label}</span><h3>{title}</h3><p>{description}</p></div></article>)}</div>
      </section>
      <section className={styles.focusSection}><div className={styles.focusInner}><div><span className={styles.kicker}>LESS DISTRACTION</span><h2>Make space for<br/>the good stuff.</h2><p>Just your conversations, contacts, and groups. No advertising panels or distracting feed in your workspace.</p><Link href="/chats" className={styles.textLink}>Explore the workspace <ArrowRight size={19}/></Link></div><div className={styles.focusArt} aria-hidden="true"><div className={styles.focusRing}/><div className={styles.focusCenter}><MessageCircle size={74} strokeWidth={1.6}/></div><div className={styles.focusPersonOne}><Avatar n={1} size={76}/></div><div className={styles.focusPersonTwo}><Avatar n={3} size={76}/></div><div className={styles.focusPersonThree}><Avatar n={5} size={76}/></div><div className={styles.focusPersonFour}><Avatar n={6} size={76}/></div><span className={styles.focusSparkle}>✦</span></div></div></section>
      <section className={styles.finalSection} id="project"><div className={styles.finalInner}><div><span className={styles.kicker}>OPEN THE WEB APP</span><h2>Start a conversation today.</h2><p>Connect with people right in your browser. The source code and engineering notes are available on GitHub.</p></div><div className={styles.finalActions}><Link href="/register" className={styles.primary}>Sign up <ArrowRight size={20}/></Link><Link href="/login" className={styles.secondary}>Log in <ChevronRight size={18}/></Link><a href="https://github.com/riyasainii448/secure-messaging-platform" className={styles.repoLink}><Github size={20}/> View source</a></div></div></section>
    </main>
    <PublicFooter/>
  </div></SessionGate>;
}
