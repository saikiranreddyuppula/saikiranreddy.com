import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useLenis } from "lenis/react";
import ChicagoSkyline from "./ChicagoSkyline";

const email = "hello@saikiranreddy.com";
const copied = "Email address copied";
const manual = "Copy the selected address manually";
const headline = ["Let's", "build", "something", "extraordinary."];
const socialLinks = [
  { name: "LinkedIn", url: "https://www.linkedin.com/in/saisk73/" },
  { name: "GitHub", url: "https://github.com/saikiranreddyuppula" },
  { name: "X", url: "https://x.com/saikiranreddy_u" },
];

function EmailActions() {
  const address = useRef<HTMLInputElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (message === manual) {
      address.current?.focus({ preventScroll: true });
      address.current?.select();
      return;
    }
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 3000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setMessage(copied);
    } catch {
      // Focus and select the read-only field for keyboard or touch copying.
      setMessage(manual);
    }
  };

  return (
    <div className="actions">
      <a className="email-link interactive" href={`mailto:${email}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="m3 6 9 7 9-7" />
        </svg>
        <span>{email}</span>
      </a>
      <button
        ref={copyButton}
        type="button"
        aria-label="Copy email address"
        title="Copy email address"
        onClick={copy}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          {message === copied ? (
            <path d="m4 12 5 5L20 6" />
          ) : (
            <>
              <rect x="8" y="8" width="13" height="13" rx="2" />
              <path d="M16 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1" />
            </>
          )}
        </svg>
      </button>
      <div className="feedback">
        <span role="status">{message}</span>
        {message === manual && (
          <input
            ref={address}
            aria-label="Email address to copy"
            readOnly
            value={email}
            onFocus={event => event.currentTarget.select()}
            onBlur={() => setMessage("")}
            onKeyDown={event => {
              if (event.key === "Escape") copyButton.current?.focus();
            }}
          />
        )}
      </div>
      <style jsx>{`
        .actions {
          position: relative;
          display: inline-flex;
          max-width: 100%;
          border: 1px solid #888;
          background: #080808;
          color: white;
          --size: clamp(48px, 7svh, 64px);
        }
        .email-link, button {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: var(--size);
          color: inherit;
          background: transparent;
        }
        .email-link {
          gap: clamp(8px, 1.1vw, 18px);
          padding-inline: clamp(12px, 2vw, 32px);
          font: clamp(0.95rem, 1.35vw, 1.15rem)/1.45 var(--font-mono);
          min-width: 0;
          overflow-wrap: anywhere;
          user-select: text;
        }
        button {
          width: var(--size);
          flex-shrink: 0;
          border: none;
          border-left: 1px solid #666;
        }
        svg {
          flex: none;
          width: 1.2rem;
          height: 1.2rem;
          fill: none;
          stroke: currentColor;
          stroke-linecap: round;
          stroke-linejoin: round;
          stroke-width: 1.55;
        }
        @media (hover: hover) {
          .email-link:hover, button:hover { background: #262626; }
        }
        .email-link:is(:active, :focus-visible), button:is(:active, :focus-visible) {
          color: black;
          background: white;
        }
        .feedback {
          position: absolute;
          top: calc(100% + 0.4rem);
          left: 50%;
          transform: translateX(-50%);
          width: min(85vw, 19rem);
          font: 0.9rem/1.4 var(--font-display);
          text-shadow: 0 1px 4px black;
        }
        .feedback input {
          display: block;
          margin-top: 3px;
          padding: 3px;
          width: 100%;
          font: 1rem/1.3 var(--font-mono);
          color: white;
          text-align: center;
          background: black;
          border: 1px solid #888;
        }
        @media (max-width: 480px) {
          .actions { --size: 48px; }
          .email-link {
            padding-inline: 10px;
            font-size: clamp(0.75rem, 3.75vw, 1rem);
          }
        }
        @media (max-width: 420px) {
          /* Leave room for the fixed navigation and the full copy target. */
          .email-link svg { display: none; }
        }
        @media (max-width: 350px) {
          .email-link { padding-inline: 6px; }
        }
      `}</style>
    </div>
  );
}

export default function Contact() {
  const section = useRef<HTMLElement>(null);
  const lenis = useLenis();

  useEffect(() => {
    const root = section.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      root.dataset.entered = "true";
      observer.disconnect();
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  const backToTop = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const immediate = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    history.replaceState(history.state, "", "#hero");
    if (lenis) lenis.scrollTo(0, { duration: 1, immediate });
    else window.scrollTo({ top: 0, behavior: immediate ? "instant" : "smooth" });
    document.querySelector<HTMLButtonElement>(".navbar-dot")?.focus({ preventScroll: true });
  };

  return (
    <section ref={section} id="contact" className="contact-section" aria-labelledby="contact-heading">
      <div className="contact-container">
        <div className="chapter"><span>07</span>Contact</div>
        <div className="contact-main">
          <h2 id="contact-heading" className="contact-headline" aria-label={headline.join(" ")}>
            {headline.map(word => (
              <span className="word" key={word}><span>{word} </span></span>
            ))}
          </h2>
          <p className="contact-tagline">Available for full-time positions and consulting.</p>
          <EmailActions />
        </div>

        <footer className="contact-footer">
          <span className="copyright">&copy; {new Date().getFullYear()} Sai Kiran Reddy</span>
          <nav className="footer-nav" aria-label="Social profiles">
            <span id="profile-hint" hidden>Opens in a new tab</span>
            {socialLinks.map(link => (
              <a
                key={link.name}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-describedby="profile-hint"
              >
                {link.name}
                <svg aria-hidden="true" viewBox="0 0 16 16">
                  <path d="M3 13 13 3M4 3h9v9" />
                </svg>
              </a>
            ))}
          </nav>
          <a href="#hero" className="back-to-top" onClick={backToTop}>
            Back to Top
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path d="M8 15V1M2 7l6-6 6 6" />
            </svg>
          </a>
        </footer>
      </div>
      <ChicagoSkyline />
      <style jsx>{`
        .contact-section {
          min-height: 100vh;
          min-height: 100dvh;
          position: relative;
          isolation: isolate;
          background: black;
          display: flex;
          overflow: hidden;
        }
        .contact-container {
          position: relative;
          z-index: 1;
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          padding: clamp(2rem, 8svh, 6rem) var(--gutter) max(1.2rem, env(safe-area-inset-bottom));
          background: linear-gradient(transparent 75%, #000c 100%);
        }
        .contact-main {
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          text-align: center;
          padding: 2rem 0 max(4rem, 15svh);
        }
        .contact-headline {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          column-gap: 0.25em;
          font: 300 clamp(3rem, min(7.65vw, 11.5svh), 7rem)/1.06 var(--font-serif);
          letter-spacing: -0.035em;
        }
        .word {
          overflow: hidden;
          padding: 0.04em 0.1em 0.12em;
          margin: -0.04em -0.1em -0.12em;
        }
        .word span { display: block; }
        .word:last-child { color: #c5c5c5; font-style: italic; }
        .contact-tagline {
          font: italic clamp(1.1rem, 1.6vw, 1.4rem)/1.4 var(--font-serif);
          text-wrap: balance;
          margin: clamp(1rem, 3.5svh, 2.25rem) 0 clamp(1.2rem, 3svh, 2rem);
          color: #ddd;
          text-shadow: 0 1px 5px black;
        }
        .contact-footer {
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          align-items: center;
          padding-top: 1rem;
          border-top: 1px solid #ffffff38;
          font: 0.8rem/1.5 var(--font-mono);
          color: #ccc;
        }
        .footer-nav {
          display: flex;
          justify-content: center;
          gap: clamp(0.4rem, 1.7vw, 2rem);
        }
        .contact-footer a {
          min-width: 44px;
          min-height: 44px;
          display: inline-flex;
          justify-content: center;
          align-items: center;
          gap: 0.55rem;
          color: #eee;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          text-decoration-thickness: 1px;
          text-underline-offset: 0.42em;
        }
        .contact-footer a:is(:hover, :focus-visible) { color: white; text-decoration: underline; }
        .contact-footer svg {
          fill: none;
          stroke: currentColor;
          stroke-width: 1.5;
          width: 1em;
          height: 1em;
        }
        .back-to-top { justify-self: end; }
        @media (prefers-reduced-motion: no-preference) {
          .contact-section[data-entered] .word span {
            animation: rise 550ms var(--ease-out-expo) var(--delay, 0ms) backwards;
          }
          .word:nth-child(2) { --delay: 80ms; }
          .word:nth-child(3) { --delay: 160ms; }
          .word:nth-child(4) { --delay: 240ms; }
          .contact-footer svg { transition: transform 200ms; }
          .footer-nav a:hover svg { transform: translate(2px, -2px); }
          .back-to-top:hover svg { transform: translateY(-3px); }
        }
        @keyframes rise {
          from { opacity: 0; transform: translateY(110%); }
          to { opacity: 1; transform: translateY(0); }
        }
        @media (max-width: 840px) {
          .contact-footer {
            grid-template-columns: 1fr auto;
            padding-top: 0.5rem;
          }
          .footer-nav {
            grid-row: 1;
            grid-column: 1 / -1;
            gap: 1.7rem;
          }
          .contact-container {
            padding-bottom: max(0.55rem, env(safe-area-inset-bottom));
            background: linear-gradient(transparent 77%, #000d 100%);
          }
        }
        @media (max-width: 600px) {
          .contact-headline { font-size: min(11.9vw, 4rem); }
          .contact-tagline { font-size: 1.18rem; }
          .contact-main { padding-bottom: max(4rem, 12svh); }
          .contact-footer { font-size: 0.85rem; }
          .copyright { font-size: 0.8rem; }
        }
        @media (max-height: 600px) {
          .contact-container { padding-block: 1.3rem max(0.5rem, env(safe-area-inset-bottom)); }
          .contact-main { padding-block: 1rem 3rem; }
          .contact-tagline { margin-block: 0.9rem; }
          .contact-footer { padding-top: 0.4rem; }
        }
        @media (max-height: 540px) and (orientation: landscape) {
          .contact-headline { font-size: clamp(2rem, min(6.4vw, 10.5svh), 3.25rem); }
          .contact-footer { grid-template-columns: 1fr auto 1fr; font-size: 0.74rem; }
          .footer-nav { grid-column: auto; grid-row: auto; gap: 0.6rem; }
          .contact-tagline { margin-block: 0.75rem; }
          .contact-main { padding-block: 0.6rem 2.2rem; }
        }
        @media (max-width: 360px) {
          .copyright { font-size: 0.74rem; }
          .contact-footer a { letter-spacing: 0.04em; }
          .footer-nav { gap: 1rem; }
        }
      `}</style>
    </section>
  );
}
