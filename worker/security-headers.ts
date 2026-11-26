/**
 * Security headers for every response, plus a per-request nonce-based
 * Content-Security-Policy for HTML documents.
 *
 * vinext reads the script nonce from the incoming request's
 * `content-security-policy` header (the same contract as Next.js middleware),
 * so the worker sets that header on the request before rendering and the
 * identical policy on the HTML response. The root layout reads `x-nonce` for
 * its own inline theme script.
 */

export const baselineSecurityHeaders: Record<string, string> = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/** Browser API origins the client talks to directly (Supabase auth and data). */
export function supabaseConnectSources(supabaseUrl: string | undefined): string {
  try {
    if (supabaseUrl) {
      const url = new URL(supabaseUrl);
      if (url.protocol === "https:") return `${url.origin} wss://${url.host}`;
    }
  } catch {
    // Fall through to the generic Supabase pattern.
  }
  return "https://*.supabase.co wss://*.supabase.co";
}

export function contentSecurityPolicy(nonce: string, supabaseUrl: string | undefined): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    // React and the PDF tooling set inline styles; scripts remain nonce-only.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${supabaseConnectSources(supabaseUrl)}`,
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
}

/** Returns a request carrying the policy so the renderer can apply the nonce. */
export function withRenderNonce(request: Request, policy: string, nonce: string): Request {
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  headers.set("x-nonce", nonce);
  return new Request(request, { headers });
}

/** Copies a response with the baseline headers (and a CSP when given). */
export function secureResponse(response: Response, policy?: string, body: BodyInit | null = response.body): Response {
  // Protocol-switch responses cannot be reconstructed.
  if (response.status === 101) return response;
  const secured = new Response(body, response);
  for (const [name, value] of Object.entries(baselineSecurityHeaders)) secured.headers.set(name, value);
  if (policy) secured.headers.set("Content-Security-Policy", policy);
  return secured;
}
