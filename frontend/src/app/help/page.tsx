import type { Metadata } from "next";
import { PublicPage } from "@/components/public/public-shell";
import { HelpCenter } from "@/components/public/help-center";
export const metadata:Metadata={title:"Help | Pingnal"};
export default function HelpPage(){return <PublicPage><HelpCenter/></PublicPage>}
