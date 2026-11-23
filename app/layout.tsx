import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://clearcheck-malta.nicgauci.chatgpt.site"),
  title: "Tracevia — Sanctions & Public-Record Screening",
  description: "Screen people and businesses across EU and UN sanctions, Maltese court orders and focused web intelligence.",
  openGraph: {
    title: "Tracevia — Sanctions & Public-Record Screening",
    description: "One search across official sanctions, Maltese court orders and focused web intelligence.",
    images: [{ url: "/og-tracevia.png", width: 1200, height: 630, alt: "Tracevia sanctions and public-record screening platform" }],
  },
  twitter: { card: "summary_large_image", images: ["/og-tracevia.png"] },

};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><link rel="icon" type="image/png" sizes="32x32" href="/tracevia-icon-32.png?v=2"/><link rel="shortcut icon" href="/tracevia-icon-32.png?v=2"/><link rel="apple-touch-icon" sizes="180x180" href="/tracevia-icon-180.png?v=2"/><script dangerouslySetInnerHTML={{__html:`(()=>{try{const saved=localStorage.getItem("clearcheck-theme");const theme=saved==="dark"||saved==="light"?saved:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme}catch{document.documentElement.dataset.theme="light"}})()`}}/></head>
      <body><a className="skipLink" href="#main-content">Skip to main content</a><div>{children}</div></body>
    </html>
  );
}
