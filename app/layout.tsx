import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import CookieNotice from "./CookieNotice";
import { headScript } from "./lib/head-script";
import { siteUrl } from "./lib/site-url";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(siteUrl()),
    title: "Tracevia — Sanctions & Public-Record Screening",
    description: "Screen people and businesses across EU and UN sanctions, Maltese court orders and focused web intelligence.",
    openGraph: {
      title: "Tracevia — Sanctions & Public-Record Screening",
      description: "One search across official sanctions, Maltese court orders and focused web intelligence.",
      images: [{ url: "/og-tracevia.png", width: 1200, height: 630, alt: "Tracevia sanctions and public-record screening platform" }],
    },
    twitter: { card: "summary_large_image", images: ["/og-tracevia.png"] },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Set per request by the worker alongside the Content-Security-Policy.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <head><link rel="icon" type="image/png" sizes="32x32" href="/tracevia-icon-32.png?v=2"/><link rel="shortcut icon" href="/tracevia-icon-32.png?v=2"/><link rel="apple-touch-icon" sizes="180x180" href="/tracevia-icon-180.png?v=2"/><script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{__html:headScript}}/></head>
      <body><a className="skipLink" href="#main-content">Skip to main content</a><div>{children}</div><CookieNotice/></body>
    </html>
  );
}
