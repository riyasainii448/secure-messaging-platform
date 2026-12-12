import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Secure Messaging Platform",
  description: "Messaging assignment demonstration",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('smp-theme');document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:'system'}catch(e){}"}} /></head>
      <body><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
