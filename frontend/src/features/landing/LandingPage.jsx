import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../components/shared/BrandLogo.jsx';
import './landing.css';

function ArrowIcon() {
  return (
    <svg
      className="signin-arrow"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="4" y1="12" x2="20" y2="12" />
      <polyline points="14 6 20 12 14 18" />
    </svg>
  );
}

export function LandingPage() {
  const rootRef = useRef(null);
  const headlineRef = useRef(null);
  const crossesRef = useRef(null);
  const heroSideRef = useRef(null);
  const capHeadingRef = useRef(null);
  const capGridRef = useRef(null);
  const footerRef = useRef(null);

  const [animateEnabled, setAnimateEnabled] = useState(false);

  useEffect(() => {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    setAnimateEnabled(true);

    const frameId = requestAnimationFrame(() => {
      headlineRef.current?.classList.add('is-visible');
    });

    const t1 = setTimeout(() => {
      crossesRef.current?.classList.add('is-visible');
    }, 300);

    const t2 = setTimeout(() => {
      heroSideRef.current?.classList.add('is-visible');
    }, 600);

    let observer = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.15 }
      );

      if (capHeadingRef.current) observer.observe(capHeadingRef.current);
      if (capGridRef.current) observer.observe(capGridRef.current);
      if (footerRef.current) observer.observe(footerRef.current);
    } else {
      capHeadingRef.current?.classList.add('is-visible');
      capGridRef.current?.classList.add('is-visible');
      footerRef.current?.classList.add('is-visible');
    }

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(t1);
      clearTimeout(t2);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      id="top"
      ref={rootRef}
      className={`rprg-landing${animateEnabled ? ' js-animate' : ''}`}
    >
      <div className="sheet">
        {/* 1. NAVIGATION BAR */}
        <header className="header grid-3">
          <a href="#top" className="wordmark" aria-label="RPRG Portal Home">
            <BrandLogo
              layout="horizontal"
              forceTheme="light"
              alt="RPRG Law Firm"
              className="wordmark-logo"
            />
          </a>
          <Link to="/login" className="nav-signin" aria-label="Sign In to RPRG Portal">
            <span className="signin-ring" aria-hidden="true" />
            <span className="signin-label">Sign In</span>
            <ArrowIcon />
          </Link>
        </header>

        <main>
          {/* 2. HERO SECTION */}
          <section className="hero grid-3" aria-label="Introduction">
            <div ref={crossesRef} className="hero-crosses" aria-hidden="true">
              <span>+</span>
              <span>+</span>
            </div>

            <h1 ref={headlineRef} className="hero-headline">
              <span className="line-mask">
                <span className="line-inner">A unified</span>
              </span>
              <span className="line-mask">
                <span className="line-inner">workspace for</span>
              </span>
              <span className="line-mask">
                <span className="line-inner">assets, finance</span>
              </span>
              <span className="line-mask">
                <span className="line-inner">and records.</span>
              </span>
            </h1>

            <div ref={heroSideRef} className="hero-side">
              <p className="hero-desc">
                Manage loan proposals, property records, supporting documents and financial
                information within one secure, centralized platform designed for RPRG Law Firm.
              </p>
              <Link to="/login" className="hero-cta">
                <span className="signin-ring" aria-hidden="true" />
                <span className="signin-label">Access Portal</span>
                <ArrowIcon />
              </Link>
            </div>
          </section>

          {/* 3. CORE CAPABILITIES */}
          <section className="capabilities grid-3" aria-labelledby="cap-title">
            <h2 id="cap-title" ref={capHeadingRef} className="cap-heading">
              <span className="line-mask">
                <span className="line-inner">core</span>
              </span>
              <span className="line-mask">
                <span className="line-inner">capabilities</span>
              </span>
            </h2>

            <div ref={capGridRef} className="cap-grid">
              {/* Row 1, Middle Column */}
              <article className="cap-cell">
                <span className="rule-top" aria-hidden="true" />
                <span className="rule-top-hover" aria-hidden="true" />
                <span className="rule-left" aria-hidden="true" />
                <span className="rule-bottom" aria-hidden="true" />
                <div className="cap-content">
                  <svg
                    className="cap-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 17H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
                    <rect x="8" y="6" width="13" height="15" rx="1" />
                    <line x1="11.5" y1="10.5" x2="17.5" y2="10.5" />
                    <line x1="11.5" y1="14" x2="17.5" y2="14" />
                    <line x1="11.5" y1="17.5" x2="15" y2="17.5" />
                  </svg>
                  <h3 className="cap-title">
                    Loan Proposal
                    <br />
                    Management
                  </h3>
                  <p className="cap-desc">
                    Organize borrower information, financial requirements, KYC documents and loan
                    proposals.
                  </p>
                </div>
              </article>

              {/* Row 1, Right Column */}
              <article className="cap-cell">
                <span className="rule-top" aria-hidden="true" />
                <span className="rule-top-hover" aria-hidden="true" />
                <span className="rule-left" aria-hidden="true" />
                <div className="cap-content">
                  <svg
                    className="cap-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 10.5L12 3l9 7.5V21H3V10.5z" fill="currentColor" stroke="none" />
                    <rect x="9.5" y="14" width="5" height="7" fill="#ffffff" stroke="none" />
                  </svg>
                  <h3 className="cap-title">
                    Property
                    <br />
                    Management
                  </h3>
                  <p className="cap-desc">
                    Maintain centralized property records, ownership details, valuations and
                    geographic locations.
                  </p>
                </div>
              </article>

              {/* Row 2, Middle Column */}
              <article className="cap-cell">
                <span className="rule-top" aria-hidden="true" />
                <span className="rule-top-hover" aria-hidden="true" />
                <span className="rule-left" aria-hidden="true" />
                <span className="rule-bottom" aria-hidden="true" />
                <div className="cap-content">
                  <svg
                    className="cap-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5z" />
                    <polyline points="14 3 14 8 19 8" />
                    <line x1="9" y1="12" x2="15" y2="12" />
                    <line x1="9" y1="15.5" x2="15" y2="15.5" />
                    <line x1="9" y1="19" x2="12.5" y2="19" />
                  </svg>
                  <h3 className="cap-title">
                    Documents
                    <br />
                    &amp; Reports
                  </h3>
                  <p className="cap-desc">
                    Manage supporting documents and generate structured professional reports.
                  </p>
                </div>
              </article>

              {/* Row 2, Right Column */}
              <article className="cap-cell">
                <span className="rule-top" aria-hidden="true" />
                <span className="rule-top-hover" aria-hidden="true" />
                <span className="rule-left" aria-hidden="true" />
                <div className="cap-content">
                  <svg
                    className="cap-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 7.6-1.7" />
                    <circle cx="12" cy="16" r="1.25" fill="currentColor" stroke="none" />
                  </svg>
                  <h3 className="cap-title">
                    Secure
                    <br />
                    Workspace
                  </h3>
                  <p className="cap-desc">
                    Role-based access, multi-factor authentication, record versioning and audit
                    trails.
                  </p>
                </div>
              </article>
            </div>
          </section>
        </main>

        {/* 4. FOOTER */}
        <footer ref={footerRef} className="footer grid-3">
          <div className="footer-col">
            <div className="footer-item">
              <span className="footer-cross" aria-hidden="true">
                +
              </span>
              <span>
                RPRG Law Firm,
                <br />
                Hyderabad.
              </span>
            </div>
          </div>

          <div className="footer-col">
            <div className="footer-item">
              <span className="footer-cross" aria-hidden="true">
                +
              </span>
              <span>
                Authorized
                <br />
                Personnel Only.
              </span>
            </div>
          </div>

          <div className="footer-col footer-col-right">
            <div className="footer-item">
              <span className="footer-cross" aria-hidden="true">
                +
              </span>
              <div className="footer-credits">
                <span>
                  Developed by{' '}
                  <a
                    href="https://halftonesystems.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="halftone-link"
                  >
                    Halftone Systems
                  </a>
                </span>
                <span>&copy; 2025 &mdash; All rights reserved.</span>
              </div>
            </div>
            <span className="closing-square" aria-hidden="true" />
          </div>
        </footer>
      </div>
    </div>
  );
}
