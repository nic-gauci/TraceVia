/**
 * Runs in <head> before the first paint:
 * 1. applies the saved (or system) colour theme, avoiding a flash of the wrong theme;
 * 2. marks the cookie notice as seen when it was dismissed before, so CSS hides it, and
 *    applies a collapsed workspace sidebar, so the layout does not jump;
 * 3. on the homepage only, forwards legacy `/?screening=` and `/?client=` links, and
 *    sends visitors with an unexpired saved session straight to their account
 *    instead of flashing the marketing page first. Sessions that need a token
 *    refresh still fall back to the client-side check in HomeSessionRedirect.
 */
export const cookieNoticeKey = "tracevia-cookie-notice";
export const themeKey = "tracevia-theme";
/** "collapsed" when the workspace sidebar shows icons only. */
export const sidebarKey = "tracevia-sidebar";
/** Saved by earlier releases; still read so existing visitors keep their theme. */
export const legacyThemeKey = "clearcheck-theme";

export const headScript = `(()=>{const d=document.documentElement;try{const saved=localStorage.getItem("${themeKey}")??localStorage.getItem("${legacyThemeKey}");const theme=saved==="dark"||saved==="light"?saved:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.theme=theme;d.style.colorScheme=theme}catch{d.dataset.theme="light"}
try{if(localStorage.getItem("${cookieNoticeKey}"))d.dataset.cookieNotice="seen"}catch{}
try{if(localStorage.getItem("${sidebarKey}")==="collapsed")d.dataset.sidebar="collapsed"}catch{}
if(location.pathname!=="/")return;
const q=new URLSearchParams(location.search);
if(q.has("screening")||q.has("client")){location.replace("/screening?"+q);return}
try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||!/^sb-[a-z0-9]+-auth-token$/.test(k))continue;const s=JSON.parse(localStorage.getItem(k)||"null");if(s&&typeof s.expires_at==="number"&&s.expires_at*1000>Date.now()){location.replace("/account");return}}}catch{}})()`;
