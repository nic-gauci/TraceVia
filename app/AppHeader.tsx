"use client";

import Link from "next/link";
import BrandMark from "./BrandMark";
import { useEffect, useRef, useState } from "react";
import ThemeButton from "./ThemeButton";
import { getSupabaseBrowserClient, hasSupabaseConfig } from "./lib/supabase";

type HeaderVariant="public"|"authenticated"|"auth"|"legal";

export default function AppHeader({
  variant="public",
  currentAccount=false,
  onHome,
  authPrompt,
  authHref,
  authLabel,
}:{
  variant?:HeaderVariant;
  currentAccount?:boolean;
  onHome?:()=>void;
  authPrompt?:string;
  authHref?:string;
  authLabel?:string;
}){
  const [signedIn,setSignedIn]=useState(false);
  const configured=hasSupabaseConfig();
  const [authChecked,setAuthChecked]=useState(false);
  // Without account services there is no session to wait for.
  const authReady=authChecked||!configured;
  const [menuOpen,setMenuOpen]=useState(false);
  const menuButton=useRef<HTMLButtonElement>(null);

  useEffect(()=>{
    if(!menuOpen)return;
    function closeOnEscape(event:KeyboardEvent){
      if(event.key==="Escape"){
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }
    document.addEventListener("keydown",closeOnEscape);
    return()=>document.removeEventListener("keydown",closeOnEscape);
  },[menuOpen]);

  useEffect(()=>{
    if(!configured)return;
    const supabase=getSupabaseBrowserClient();
    let active=true;
    supabase.auth.getUser().then(({data})=>{if(active){setSignedIn(Boolean(data.user));setAuthChecked(true)}}).catch(()=>{if(active)setAuthChecked(true)});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{setSignedIn(Boolean(session?.user));setAuthChecked(true)});
    return()=>{active=false;subscription.unsubscribe()};
  },[configured]);

  async function signOut(){
    await getSupabaseBrowserClient().auth.signOut();
    window.location.assign("/");
  }

  const brand=onHome
    ?<button className="brand brandButton" onClick={onHome} aria-label="Tracevia home"><BrandMark/><span>Tracevia</span></button>
    :<Link className="brand" href="/" aria-label="Tracevia home"><BrandMark/><span>Tracevia</span></Link>;

  // These stay plain anchors on purpose: in-page section links must scroll
  // natively (a client transition skipped the scroll), and the workspace page
  // reads its view from the URL only on load and back/forward navigation.
  /* eslint-disable @next/next/no-html-link-for-pages */
  return <header className={`topbar appHeader ${variant}`}>
    {brand}
    {variant==="public"&&<nav className="desktopNav" aria-label="Main navigation"><a href="/#platform">Platform</a><a href="/#kyc">KYC</a><a href="/#coverage">Coverage</a><a href="/#industries">Industries</a><a href="/#pricing">Pricing</a></nav>}
    {variant==="authenticated"&&<nav className="desktopNav" aria-label="Workspace navigation"><a href="/workspace">Workspace</a><a href="/workspace?view=clients">Clients</a><Link href="/screening">New screening</Link><Link href="/account?tab=screenings">Screenings</Link></nav>}
    {variant==="legal"&&<nav className="desktopNav legalBack"><Link href="/">Back to website</Link></nav>}
    <ThemeButton/>
    <div className="headerRight desktopActions">
      {variant==="auth"&&<><span className="authPrompt">{authPrompt}</span><Link className="headerCta" href={authHref||"/login"}>{authLabel||"Log in"}</Link></>}
      {variant==="public"&&authReady&&(signedIn?<><Link className="headerLogin" href="/workspace">Workspace</Link><Link className="headerCta" href="/account">My account</Link></>:<><Link className="headerLogin" href="/login">Log in</Link><Link className="headerCta" href="/register">Create account</Link></>)}
      {variant==="legal"&&authReady&&(signedIn?<Link className="headerCta" href="/account">My account</Link>:<Link className="headerCta" href="/login">Log in</Link>)}
      {variant==="authenticated"&&<>{!currentAccount&&<Link className="headerCta secondary" href="/account">My account</Link>}<button className="headerLogout" onClick={signOut}>Log out</button></>}
    </div>
    {variant!=="auth"&&<button ref={menuButton} className="menuButton" type="button" aria-controls="header-mobile-menu" aria-label={menuOpen?"Close navigation":"Open navigation"} aria-expanded={menuOpen} onClick={()=>setMenuOpen(value=>!value)}><span/><span/><span/></button>}
    {menuOpen&&variant!=="auth"&&<nav className="mobileMenu" id="header-mobile-menu" aria-label="Mobile navigation" onClick={event=>{if((event.target as Element).closest("a,button"))setMenuOpen(false)}}>
      {variant==="public"&&<><a href="/#platform">Platform</a><a href="/#kyc">KYC</a><a href="/#coverage">Coverage</a><a href="/#industries">Industries</a><a href="/#pricing">Pricing</a></>}
      {variant==="authenticated"&&<><a href="/workspace">Workspace</a><a href="/workspace?view=clients">Clients</a><Link href="/screening">New screening</Link><Link href="/account?tab=screenings">Screenings</Link>{!currentAccount&&<Link href="/account">My account</Link>}<button onClick={signOut}>Log out</button></>}
      {variant==="legal"&&<Link href="/">Back to website</Link>}
      {(variant==="public"||variant==="legal")&&authReady&&(signedIn?<><Link href="/workspace">Workspace</Link><Link href="/account">My account</Link></>:<><Link href="/login">Log in</Link>{variant==="public"&&<Link className="primary" href="/register">Create account</Link>}</>)}
    </nav>}
  </header>;
  /* eslint-enable @next/next/no-html-link-for-pages */
}
