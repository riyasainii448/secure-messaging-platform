"use client";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
export type Theme="system"|"light"|"dark";
const ThemeContext=createContext<{theme:Theme;change:(value:Theme)=>void}>({theme:"dark",change:()=>{}});
const STORAGE="smp-theme";
function read():Theme{try{const value=localStorage.getItem(STORAGE);return value==="light"||value==="dark"||value==="system"?value:"dark"}catch{return "dark"}}
function apply(value:Theme){document.documentElement.dataset.theme=value}
export function ThemeProvider({children}:{children:ReactNode}){
  const [theme,setTheme]=useState<Theme>("dark");
  const pathname=usePathname();
  const workspace=pathname==="/chats";
  useEffect(()=>{
    const timer=setTimeout(()=>{const saved=read();setTheme(saved);apply(workspace?saved:"light")},0);
    const sync=(event:StorageEvent)=>{if(event.key===STORAGE){const saved=read();setTheme(saved);apply(workspace?saved:"light")}};
    window.addEventListener("storage",sync);return()=>{clearTimeout(timer);window.removeEventListener("storage",sync)};
  },[workspace]);
  function change(value:Theme){setTheme(value);apply(workspace?value:"light");try{localStorage.setItem(STORAGE,value)}catch{/* Theme still applies for this page. */}}
  return <ThemeContext.Provider value={{theme,change}}>{children}</ThemeContext.Provider>;
}
export const useTheme=()=>useContext(ThemeContext);
