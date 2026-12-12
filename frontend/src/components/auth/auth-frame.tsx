import { MessageSquare, MessageSquareMore, ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function ProjectMark() {
  return (
    <span className="project-mark" aria-hidden="true">
      <MessageSquare className="mark-back" size={25} strokeWidth={2.3} />
      <MessageSquareMore className="mark-front" size={27} strokeWidth={2.3} />
    </span>
  );
}

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell">
      <aside className="identity-panel" aria-label="About this demonstration">
        <Link href="/" className="identity-brand" aria-label="Return to homepage"><ProjectMark /><span>Secure Messaging<br />Platform</span></Link>
        <div className="identity-content">
          <div className="message-art" aria-hidden="true">
            <div className="art-card art-card-first"><span className="art-avatar">A</span><div><i /><i /></div></div>
            <div className="art-card art-card-second"><div><i /><i /></div><span className="art-avatar alt">B</span></div>
            <div className="art-card art-card-third"><span className="art-avatar third">C</span><div><i /><i /></div></div>
          </div>
          <h2>Room for real conversations.</h2>
          <p>A focused messaging demonstration for learning how modern chat experiences work.</p>
        </div>
        <div className="demo-warning"><ShieldAlert size={19} aria-hidden="true" /><span>Demonstration only. Verification is simulated; messages are not end-to-end encrypted.</span></div>
      </aside>
      <section className="auth-side">
        <div className="auth-content">
          <Link href="/" className="mobile-brand" aria-label="Return to homepage"><ProjectMark /><span>Secure Messaging Platform</span></Link>
          <Link href="/" className="desktop-brand" aria-label="Return to homepage"><ProjectMark /><span>Secure Messaging Platform</span></Link>
          {children}
          <p className="mobile-warning"><ShieldAlert size={16} aria-hidden="true" /> Demo only. Verification is simulated; messages are not end-to-end encrypted.</p>
        </div>
      </section>
    </main>
  );
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  return <div role="alert" className="error-notice">{children}</div>;
}
