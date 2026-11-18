"use client";

import Link from "next/link";

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="resetPage">
      <section className="resetCard" role="alert">
        <span className="authKicker">CLEARCHECK</span>
        <h1 id="main-content" tabIndex={-1}>This page could not be opened</h1>
        <p>Try loading the page again. If you were saving something, check its status before submitting it again.</p>
        <div className="successActions">
          <button type="button" onClick={reset}>Try again</button>
          <Link href="/">Go to homepage</Link>
        </div>
      </section>
    </main>
  );
}
