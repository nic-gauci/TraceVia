import type { Metadata } from "next";
import AppHeader from "./AppHeader";
import HomeSessionRedirect from "./HomeSessionRedirect";
import SiteFooter from "./SiteFooter";
import SourceHealthBadge from "./SourceHealthBadge";
import { formatPlanPrice, loadPublicPlans } from "./lib/public-plans";
import "./photo-backdrop.css";
import "./home.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home(){
  const publicPlans = await loadPublicPlans();

  return <main className="homePage lp">
    <HomeSessionRedirect/>
    <AppHeader variant="public"/>
    <section className="lp-hero" id="top">
      {/* Photo: Dawid Tkocz on Unsplash (Unsplash License), Valletta from across Marsamxett Harbour. */}
      <div className="lp-scene">
        <div className="lp-frame">
          {/* Pre-sized WebP with srcset; the Workers build has no next/image optimiser. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/valletta-harbour-2400.webp" srcSet="/images/valletta-harbour-1600.webp 1600w, /images/valletta-harbour-2400.webp 2400w" sizes="(max-width: 700px) 1200px, 100vw" width={2400} height={1600} fetchPriority="high" decoding="async" alt="Valletta's limestone fortifications across the harbour at golden hour"/>
          <div className="lp-target" aria-hidden="true"><i/><i/><i/><i/></div>
          <div className="lp-pin"><SourceHealthBadge/><span>EU, UN and Malta court orders</span></div>
        </div>
      </div>
      <div className="lp-heroInner">
        <h1 id="main-content" tabIndex={-1}>AML screening and KYC <span>in one workspace</span></h1>
        <p className="lp-heroLead">Screen people and businesses against EU and UN sanctions lists and Malta court orders in one search. Keep each client&rsquo;s KYC file beside the evidence: onboarding details, owners, documents, risk assessment and next review date.</p>
        <div className="lp-heroActions">
          <a className="lp-cta" href="/register">Create an account <small>25 beta credits</small></a>
          <a className="lp-heroLink" href="/sample">View a sample screening</a>
        </div>
        <dl className="lp-facts">
          <div><dt>EU and UN sanctions</dt><dd>Consolidated lists, names and aliases</dd></div>
          <div><dt>Malta court orders</dt><dd>Freezing and seizure orders, Asset Recovery Bureau</dd></div>
          <div><dt>KYC client files</dt><dd>Onboarding, ownership, documents and risk assessment</dd></div>
          <div><dt>25 beta credits</dt><dd>Set up a workspace, screen clients, record decisions</dd></div>
        </dl>
      </div>
    </section>

    <section className="lp-section" id="platform">
      <div className="lp-intro"><h2>See what a screening returns</h2><p>Review potential matches and keep the evidence behind your decision in one place.</p></div>
      <div className="lp-platform">
        <article className="lp-card lp-example">
          <small className="lp-kicker">EXAMPLE RESULT</small>
          <h3>A potential match to review</h3>
          <p>Compare the available identifiers and read the official record before deciding if the match is your client.</p>
          <div className="lp-match">
            <div className="lp-matchRow"><span className="lp-avatar">AJ</span><div><small>Potential match</small><strong>Alina JUC</strong><span>EU restrictive measures · 100% name similarity</span></div><b>Manual review</b></div>
            <ul className="lp-matchSources" aria-label="Sources checked">
              <li className="hit"><code>EU</code>1 potential match</li>
              <li><code>UN</code>No match</li>
              <li><code>MT</code>No match</li>
            </ul>
          </div>
        </article>
        <article className="lp-card"><small className="lp-kicker">EVIDENCE</small><h3>Official links beside every match</h3><p>Move directly from a result to EUR-Lex, the UN list or the Maltese court-order record.</p></article>
        <article className="lp-card"><small className="lp-kicker">REPORTING</small><h3>Download a case report</h3><p>Save the case reference, time checked, source status, matches and review guidance.</p></article>
        <article className="lp-card"><small className="lp-kicker">WEB INTELLIGENCE</small><h3>Focused adverse-media review</h3><p>Review automatically found web articles when search is configured, with manual searches available for follow-up.</p></article>
        <article className="lp-card"><small className="lp-kicker">TRACEABILITY</small><h3>Source-by-source status</h3><p>See which sources completed and which were unavailable. Tracevia flags incomplete checks for follow-up.</p></article>
      </div>
    </section>

    <section className="lp-section lp-kycSection" id="kyc">
      <div className="lp-intro"><span className="lp-kicker">KYC CLIENT FILES</span><h2>Know your customer, from onboarding to review</h2><p>Each client has a file that holds what your AML procedures ask you to keep. A client is approved only when the evidence is complete and a second person signs off.</p></div>
      <div className="lp-kyc">
        <article className="lp-card"><small className="lp-kicker">ONBOARDING</small><h3>Templates for each client type</h3><p>Set your own onboarding questions, default tasks and document requests. Each client keeps the template version it started with.</p></article>
        <article className="lp-card"><small className="lp-kicker">OWNERSHIP</small><h3>Owners, directors and representatives</h3><p>Record beneficial owners, directors, shareholders and representatives, with ownership percentages.</p></article>
        <article className="lp-card"><small className="lp-kicker">DOCUMENTS</small><h3>Evidence with expiry dates</h3><p>Keep identity and address documents privately on the client file. Expired documents appear in a queue.</p></article>
        <article className="lp-card"><small className="lp-kicker">RISK ASSESSMENT</small><h3>A scored customer risk rating</h3><p>Score geography, product, delivery channel and ownership. Factors such as a PEP or a high-risk country raise the rating, with your rationale recorded.</p></article>
        <article className="lp-card"><small className="lp-kicker">APPROVAL</small><h3>Four-eyes sign-off</h3><p>A different owner or admin approves the client, and only once evidence is attached, the latest screening is resolved and nothing is outstanding.</p></article>
        <article className="lp-card"><small className="lp-kicker">ONGOING REVIEW</small><h3>Review dates that reopen files</h3><p>Clients due for review appear in a queue. A relevant change or a new screening finding sends an approved client back for review.</p></article>
      </div>
    </section>

    <section className="lp-section lp-coverage" id="coverage">
      <div className="lp-coverageCopy">
        <span className="lp-kicker">CURRENT COVERAGE</span>
        <h2>Which sources does Tracevia check?</h2>
        <p>Every search records what completed, what requires review and the dataset reference used. Current availability is confirmed again when a screening runs.</p>
        <ol className="lp-steps"><li><b>1</b><span>Enter the fullest legal name and available identifiers</span></li><li><b>2</b><span>Review identifiers and official evidence</span></li><li><b>3</b><span>Record your review decision</span></li></ol>
      </div>
      <div className="lp-sources">
        <div><code>EU</code><div><strong>European Union sanctions</strong><p>Consolidated financial sanctions and Official Journal designations.</p></div><b className="ok">Monitored</b></div>
        <div><code>UN</code><div><strong>United Nations sanctions</strong><p>The UN Security Council Consolidated List, including names and aliases.</p></div><b className="ok">Monitored</b></div>
        <div><code>MT</code><div><strong>Malta court orders</strong><p>Freezing, seizure and related orders published by the Asset Recovery Bureau.</p></div><b className="ok">Monitored</b></div>
        <div><code>WEB</code><div><strong>Web intelligence</strong><p>Automatic web results when configured, plus manual search links. Review the original pages; these are separate from official-list findings.</p></div><b className="review">Review</b></div>
      </div>
    </section>

    <section className="lp-section" id="industries">
      <div className="lp-intro"><span className="lp-kicker">BUILT FOR OBLIGED ENTITIES</span><h2>AML screening and KYC for teams with AML obligations</h2><p>Tracevia does not currently provide politically exposed person (PEP) data or identity-document verification. PEP status found through other checks can be recorded in the client&rsquo;s risk assessment.</p></div>
      {/* Scrolls sideways on narrow screens, so it must be keyboard-focusable. */}
      <div className="lp-industries" role="region" aria-label="Industries" tabIndex={0}>
        <article className="lp-card"><h3>Financial services</h3><p>Onboard customers and run periodic reviews.</p></article>
        <article className="lp-card"><h3>Legal &amp; notarial</h3><p>Keep KYC files on clients and transaction parties.</p></article>
        <article className="lp-card"><h3>Real estate</h3><p>Screen buyers, sellers and connected parties.</p></article>
        <article className="lp-card"><h3>Gaming &amp; payments</h3><p>Find sanctions exposure and record escalations.</p></article>
      </div>
    </section>

    <section className="lp-section lp-pricing" id="pricing">
      <div className="lp-pricingCopy"><span className="lp-kicker">PRICING</span><h2>Beta credits and plan previews</h2><p>New private-beta workspaces receive 25 complimentary credits. Prices below are previews. Beta checkout is for testing and does not take live payments.</p></div>
      <div className="lp-plans">{publicPlans.length?publicPlans.map(plan=><article key={plan.id}><span className="lp-kicker">{plan.billing_mode.toUpperCase()}</span><h3>{plan.name}</h3><strong>{formatPlanPrice(plan)}{plan.interval_name==="month"?<small>/month</small>:null}</strong><p>{plan.credits?`${plan.credits} screening credit${plan.credits===1?"":"s"}. `:""}{plan.description}</p></article>):<article className="lp-betaPlan"><span className="lp-kicker">EARLY ACCESS</span><strong>25</strong><p>complimentary credits per new workspace</p><a href="/register">Create your workspace</a></article>}</div>
    </section>

    <section className="lp-final">
      <h2>Ready to screen a client?</h2>
      <a className="lp-button" href="/register">Create your workspace</a>
      <p>Already have an account? <a href="/login?returnTo=/screening">Log in to run a screening</a></p>
    </section>
    <SiteFooter/>
  </main>;
}
