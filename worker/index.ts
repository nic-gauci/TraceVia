/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { contentSecurityPolicy, createNonce, secureResponse, withRenderNonce } from "./security-headers";

// Vite's dev client injects inline scripts without a nonce, so the
// Content-Security-Policy is enforced only in production builds.
const enforceCsp = !import.meta.env?.DEV;

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/assets/")) {
      return secureResponse(await env.ASSETS.fetch(request));
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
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
