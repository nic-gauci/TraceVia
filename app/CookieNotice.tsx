"use client";

import Link from "next/link";
import { useState } from "react";
import { cookieNoticeKey } from "./lib/head-script";

/**
 * Tracevia only uses storage that is strictly necessary for features people use
 * (sign-in, theme, invitations), so this is a notice, not a consent prompt. If
 * optional cookies such as analytics are ever added, they need opt-in consent
 * with an equally easy way to refuse and withdraw before they run.
 *
 * The notice is server-rendered on every page. The head script marks the
 * document as `data-cookie-notice="seen"` before first paint when it was already
 * dismissed, and CSS hides it, so returning visitors never see it flash.
 */
export default function CookieNotice() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  function dismiss() {
    try { localStorage.setItem(cookieNoticeKey, "1"); } catch {}
    document.documentElement.dataset.cookieNotice = "seen";
    setDismissed(true);
  }

  return (
    <section className="cookieNotice" aria-label="Cookie notice">
      <p><strong>Essential storage only.</strong> Tracevia uses your browser’s storage to keep you signed in and remember settings like your theme. There are no advertising or analytics cookies.</p>
      <div><Link href="/cookies">Cookie details</Link><button type="button" onClick={dismiss}>Got it</button></div>
    </section>
  );
}
