import Link from "next/link";

export default function SiteFooter() {
  return <footer className="dashboardFooter"><span>© 2026 Tracevia <small>Private beta · Operator identity pending launch approval</small></span><div><Link href="/providers">Data sources</Link><Link href="/privacy">Privacy</Link><Link href="/cookies">Cookies</Link><Link href="/terms#refunds">Refunds</Link><Link href="/terms">Terms</Link><Link href="/security">Security</Link></div></footer>;
}
