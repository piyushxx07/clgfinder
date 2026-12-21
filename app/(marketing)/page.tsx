import Link from "next/link";

export default function MarketingHomePage() {
  return <main className="marketing-page">
    <header className="topbar marketing-topbar">
      <Link className="brand" href="/" aria-label="College Finder home"><span className="brand-mark">✳</span><span className="brand-name">College Finder</span></Link>
      <nav className="marketing-actions" aria-label="Account options">
        <Link className="nav-cta" href="/login?role=student">Student sign in</Link>
        <Link className="nav-cta" href="/login?role=admin">Admin sign in</Link>
      </nav>
    </header>

    <section className="marketing-hero">
      <p className="eyebrow">A CLEARER WAY TO CHOOSE A COLLEGE</p>
      <h1>Find a college that fits <em>your future.</em></h1>
      <p>College Finder helps students and families explore engineering colleges, understand their options, and make informed next steps.</p>
      <div className="marketing-hero-actions">
        <Link className="button button-dark" href="/login?role=student">Explore as a student <span>↗</span></Link>
        <Link className="marketing-text-link" href="/login?role=admin">Admin access</Link>
      </div>
    </section>

    <section className="marketing-features" aria-labelledby="features-title">
      <div className="eyebrow">WHAT COLLEGE FINDER DOES</div>
      <h2 id="features-title">Useful guidance for a big decision.</h2>
      <div className="marketing-feature-grid">
        <article><span>01</span><h3>Personalized college matches</h3><p>Students can share their academic profile, preferred branches, cities, budget, and campus needs to get a tailored shortlist.</p></article>
        <article><span>02</span><h3>College information assistant</h3><p>Ask questions by typing or voice about colleges, admissions, fees, branches, scholarships, and placements.</p></article>
        <article><span>03</span><h3>Clear comparisons</h3><p>Compare options using available facts, understand why a college matched, and see where information still needs verification.</p></article>
        <article><span>04</span><h3>Source-aware answers</h3><p>College information includes source links when available. Missing or uncertain details are called out instead of guessed.</p></article>
      </div>
    </section>

    <section className="marketing-how">
      <div><p className="eyebrow">THREE SIMPLE STEPS</p><h2>Explore. Ask. Decide with clarity.</h2></div>
      <ol>
        <li><strong>Build your shortlist</strong><span>Tell the student workspace what matters to you.</span></li>
        <li><strong>Get your questions answered</strong><span>Use the AI guide to explore college information.</span></li>
        <li><strong>Verify before applying</strong><span>Check official sources for current admissions and fees.</span></li>
      </ol>
    </section>

    <footer className="marketing-footer">
      <Link className="brand" href="/" aria-label="College Finder home"><span className="brand-mark">✳</span><span className="brand-name">College Finder</span></Link>
      <span>College discovery guidance for students and families.</span>
    </footer>
  </main>;
}
