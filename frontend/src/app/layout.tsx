import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Secure Messaging Platform",
  description: "Stay close with real-time conversations and groups.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('smp-theme');document.documentElement.dataset.theme=(t==='light'||t==='dark'||t==='system')?t:'light'}catch(e){}"}} /></head>
      <body><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
