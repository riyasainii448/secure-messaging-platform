import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Pingnal",
  description: "Stay close with real-time conversations and groups.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('smp-theme');document.documentElement.dataset.theme=location.pathname==='/chats'?((t==='light'||t==='dark'||t==='system')?t:'dark'):'light'}catch(e){}"}} /></head>
      <body><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
