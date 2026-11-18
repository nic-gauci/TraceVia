import Link from "next/link";
import AppHeader from "./AppHeader";

export const metadata = { title: "Page not found — ClearCheck" };

export default function NotFound() {
  return (
    <main className="resetPage">
      <AppHeader variant="legal" />
      <section className="resetCard">
        <h1 id="main-content" tabIndex={-1}>This page could not be found</h1>
        <p>The link may be incomplete or the page may have moved. You can return to ClearCheck or open your workspace.</p>
        <div className="successActions">
          <Link href="/">Go to homepage</Link>
          <Link href="/account">Open workspace</Link>
        </div>
      </section>
    </main>
  );
}
