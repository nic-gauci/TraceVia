"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import Link from "next/link";
import BrandMark from "./BrandMark";
import ThemeButton from "./ThemeButton";
import { sidebarKey } from "./lib/head-script";
import { getSupabaseBrowserClient } from "./lib/supabase";

export type WorkspaceSection="overview"|"screening"|"clients"|"reviews"|"history"|"settings"|"billing";

const sections=[
  {id:"overview",label:"Overview",href:"/account"},
  {id:"screening",label:"Screening",href:"/screening"},
  {id:"clients",label:"Clients",href:"/workspace?view=clients"},
  {id:"reviews",label:"Client reviews",href:"/workspace?view=monitoring"},
  {id:"history",label:"History",href:"/account?tab=screenings"},
  {id:"billing",label:"Billing",href:"/account?tab=billing"},
  {id:"settings",label:"Settings",href:"/account?tab=settings"},
] as const;

const iconPaths:Record<WorkspaceSection,string>={
  overview:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  screening:"M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M16 16l4 4",
  clients:"M2.5 7.5V6A2 2 0 0 1 4.5 4h5l2 2h8A2 2 0 0 1 21.5 8v10a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z",
  reviews:"M5 5h14v15H5z M8 3v4m8-4v4M5 9h14m-10 6 2 2 4-4",
  history:"M4 12a8 8 0 1 1 2.5 5.8 M4 7v5h5 M12 8v4l3 2",
  billing:"M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10h18 M7 15h3",
  // Gear from Lucide (lucide.dev, ISC licence), with its centre circle drawn as part of the same path.
  settings:"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M15 12a3 3 0 1 1-6 0a3 3 0 0 1 6 0z",
};

// The head script sets data-sidebar before hydration; the toggle and the links follow that
// attribute, so there is no copied state to keep in sync (the same pattern as ThemeButton).
function subscribeSidebar(onChange:()=>void){
  const observer=new MutationObserver(onChange);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-sidebar"]});
  return()=>observer.disconnect();
}
const sidebarCollapsed=()=>document.documentElement.dataset.sidebar==="collapsed";

function toggleSidebar(){
  const collapse=!sidebarCollapsed();
  if(collapse)document.documentElement.dataset.sidebar="collapsed";
  else delete document.documentElement.dataset.sidebar;
  try{if(collapse)localStorage.setItem(sidebarKey,"collapsed");else localStorage.removeItem(sidebarKey)}catch{
    // The sidebar still collapses for this page when browser storage is unavailable.
  }
}

export default function WorkspaceShell({section,role,children}:{section:WorkspaceSection;role?:string|null;children:ReactNode}){
  const canManageBilling=role==="owner"||role==="admin";
  const currentSection=sections.find(item=>item.id===section)?.label;
  const collapsed=useSyncExternalStore<boolean|null>(subscribeSidebar,sidebarCollapsed,()=>null);
  const toggleLabel=collapsed?"Expand sidebar":"Collapse sidebar";

  async function signOut(){
    await getSupabaseBrowserClient().auth.signOut();
    window.location.assign("/");
  }

  return <div className="softwareShell">
    <header className="softwareHeader">
      <Link className="brand" href="/account" aria-label="Tracevia workspace"><BrandMark/><span>Tracevia</span></Link>
      <div className="softwareLocation"><span>Workspace</span><span aria-hidden="true">/</span><strong>{currentSection}</strong></div>
      <div className="softwareActions"><ThemeButton/><button className="headerLogout" type="button" onClick={signOut}>Log out</button></div>
    </header>
    <div className="softwareLayout">
      <div className="softwareSidebar">
        <nav className="softwareNav" id="workspace-navigation" aria-label="Workspace">
          {sections.filter(item=>item.id!=="billing"||canManageBilling).map(item=>
            <div key={item.id} className={item.id==="settings"?"softwareNavEnd":undefined}>
              <a href={item.href} aria-current={item.id===section?"page":undefined}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[item.id]}/></svg>
                <span className="softwareNavLabel">{item.label}</span>
              </a>
            </div>
          )}
        </nav>
        {/* Sits on the line between the sidebar and the page, so it stays in reach when collapsed. */}
        <button className="sidebarToggle" type="button" onClick={toggleSidebar} disabled={collapsed===null} aria-controls="workspace-navigation" aria-expanded={collapsed===null?undefined:!collapsed} aria-label={toggleLabel} title={toggleLabel}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{collapsed?<path d="m9 6 6 6-6 6"/>:<path d="m15 6-6 6 6 6"/>}</svg>
        </button>
      </div>
      <div className="softwareContent">{children}</div>
    </div>
  </div>;
}
