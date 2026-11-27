/// <reference types="vite/client" />
/** Cloudflare Worker entry point: serves static assets and the app, and adds security headers. */
import handler from "vinext/server/app-router-entry";
import { contentSecurityPolicy, createNonce, secureResponse, withRenderNonce } from "./security-headers";

// Vite's dev client injects inline scripts without a nonce, so the
// Content-Security-Policy is enforced only in production builds.
const enforceCsp = !import.meta.env?.DEV;

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/assets/")) {
      return secureResponse(await env.ASSETS.fetch(request));
    }

    // Only document requests need a script nonce; leaving other requests
    // untouched avoids re-wrapping request bodies.
    const nonce = enforceCsp && (request.method === "GET" || request.method === "HEAD") ? createNonce() : null;
    const policy = nonce ? contentSecurityPolicy(nonce, process.env.NEXT_PUBLIC_SUPABASE_URL) : undefined;
    const response = await handler.fetch(nonce && policy ? withRenderNonce(request, policy, nonce) : request, env, ctx);
    const contentType = response.headers.get("content-type") ?? "";
    const isHtml = contentType.startsWith("text/html");
    if (!isHtml && !contentType.startsWith("text/x-component")) {
      return secureResponse(response);
    }

    // Finish rendering the document in the Worker before returning it to the host.
    // Navigation payloads can continue streaming.
    const body = isHtml && request.method !== "HEAD"
      ? await response.arrayBuffer()
      : response.body;
    const uncached = secureResponse(response, isHtml ? policy : undefined, body);
    uncached.headers.set("Cache-Control", "private, no-store");
    return uncached;
  },
};

export default worker;
