"use client";

import { useEffect } from "react";
import { getSupabaseBrowserClient } from "./lib/supabase";

/**
 * Fallback for the head script's early redirect: covers sessions whose access
 * token needs a refresh before Supabase can confirm the user.
 */
export default function HomeSessionRedirect() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("screening") || params.has("client")) {
      window.location.replace(`/screening?${params}`);
      return;
    }
    let active = true;
    try {
      void getSupabaseBrowserClient().auth.getUser().then(({ data }) => {
        if (active && data.user) window.location.replace("/account");
      });
    } catch {
      // Keep the public site available when account services are unavailable.
    }
    return () => { active = false };
  }, []);
  return null;
}
