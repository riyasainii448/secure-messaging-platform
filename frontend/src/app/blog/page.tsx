import type { Metadata } from "next";
import Image from "next/image";
import { Coffee } from "lucide-react";
import { PublicPage } from "@/components/public/public-shell";
import styles from "@/components/public/public-shell.module.css";
export const metadata:Metadata={title:"Blog | Secure Messaging Platform"};
export default function BlogPage(){return <PublicPage><main id="content" className={styles.content}><span className={styles.eyebrow}>THE BUILD DIARY</span><h1 className={styles.title}>Notes from the assignment trenches.</h1><p className={styles.lead}>One student, a surprising number of commits, and a laptop that deserves a vacation.</p><article className={styles.article}><Image src="/landing-blog-original.webp" width={1200} height={800} alt="A cozy coding desk with an enormous coffee mug, a small plant and a rubber duck wearing glasses" className={styles.photo}/><div><div className={styles.meta}><Coffee size={16}/> Riya · December 2026</div><h2>So... this was an assignment, hehe.</h2><p>What started as a full-stack assignment somehow turned into a tiny messaging universe. The browser works, the database remembers things, and the AI friends have consumed a truly impressive number of tokens.</p><p>Plot twist: the coffee was doing its own kind of load balancing.</p><p className={styles.byline}>Thanks for checking it out! ♡</p></div></article></main></PublicPage>}
