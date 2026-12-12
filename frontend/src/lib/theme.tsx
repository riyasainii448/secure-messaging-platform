"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
export type Theme="system"|"light"|"dark";
const ThemeContext=createContext<{theme:Theme;change:(value:Theme)=>void}>({theme:"light",change:()=>{}});
const STORAGE="smp-theme";
function read():Theme{try{const value=localStorage.getItem(STORAGE);return value==="light"||value==="dark"||value==="system"?value:"light"}catch{return "light"}}
function apply(value:Theme){document.documentElement.dataset.theme=value}
export function ThemeProvider({children}:{children:ReactNode}){
  const [theme,setTheme]=useState<Theme>("light");
  useEffect(()=>{
    const timer=setTimeout(()=>{const saved=read();setTheme(saved);apply(saved)},0);
    const sync=(event:StorageEvent)=>{if(event.key===STORAGE){const saved=read();setTheme(saved);apply(saved)}};
    window.addEventListener("storage",sync);return()=>{clearTimeout(timer);window.removeEventListener("storage",sync)};
  },[]);
  function change(value:Theme){setTheme(value);apply(value);try{localStorage.setItem(STORAGE,value)}catch{/* Theme still applies for this page. */}}
  return <ThemeContext.Provider value={{theme,change}}>{children}</ThemeContext.Provider>;
}
export const useTheme=()=>useContext(ThemeContext);
