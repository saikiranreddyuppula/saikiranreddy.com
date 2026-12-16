import { useState, useEffect, useCallback } from "react";
import { useLenis } from "lenis/react";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";

const sections = [
  { id: "hero", label: "Home" },
  { id: "about", label: "Engineering" },
  { id: "journey", label: "Adventure" },
  { id: "travel", label: "Travel" },
  { id: "tools", label: "Open Utility Tools" },
  { id: "leadership", label: "Leadership" },
  { id: "chicago", label: "Chicago" },
  { id: "contact", label: "Contact" },
];

const Navbar = () => {
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(false);
  const lenis = useLenis();
  useEffect(() => {
    const showTimer = setTimeout(() => setVisible(true), 1800);
    // Use stable section positions, including the full pinned ascent, rather
    // than reading transformed elements on every tick.
    let starts: number[] = [];
    const handleScroll = () => {
      const y = window.scrollY;
      let index = 0;
      starts.forEach((top, i) => {
        if (y + (i === 1 ? 1 : window.innerHeight / 2) >= top) index = i;
      });
      setActive(index);
    };
    const measure = () => {
      starts = sections.map(({ id }) => id === "hero" ? 0 :
        (document.getElementById(id)?.getBoundingClientRect().top ?? 0) + window.scrollY);
      handleScroll();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    ScrollTrigger.addEventListener("refresh", measure);
    window.addEventListener("scroll", handleScroll, { passive: true });
    measure();

    return () => {
      clearTimeout(showTimer);
      observer.disconnect();
      ScrollTrigger.removeEventListener("refresh", measure);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const handleClick = useCallback(
    (id: string) => {
      const el = document.getElementById(id);
      if (!el) return;

      const target = id === "hero" ? 0 : el;

      const immediate = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      history.replaceState(history.state, "", "#" + id);
      if (lenis) {
        lenis.scrollTo(target, {
          duration: 1, immediate,
          easing: (t: number) => 1 - Math.pow(1 - t, 4), // easeOutQuart
        });
      } else {
        if (id === "hero") {
          window.scrollTo({ top: 0, behavior: immediate ? "instant" : "smooth" });
        } else {
          el.scrollIntoView({ behavior: immediate ? "instant" : "smooth" });
        }
      }
    },
    [lenis],
  );

  return (
    <nav aria-label="Sections" className={`navbar ${visible ? "navbar--visible" : ""}`}>
      <div className="navbar-track">
        {/* Active indicator pill */}
        <div
          className="navbar-indicator"
          style={{ transform: `translate(-50%, calc(${active} * var(--step)))` }}
        />

        {sections.map((section, i) => (
          <button
            key={section.id}
            className={`navbar-dot interactive ${i === active ? "navbar-dot--active" : ""}`}
            onClick={() => handleClick(section.id)}
            aria-current={i === active ? "location" : undefined}
            aria-label={`Navigate to ${section.label}`}
          >
            <span className="dot-core" />
            <span className="dot-label">
              {section.label}
            </span>
          </button>
        ))}
      </div>

      <style jsx>{`
        .navbar {
          position: fixed;
          --step: 32px;
          right: calc(2rem + 4px - var(--step) / 2);
          top: 50%;
          transform: translateY(-50%);
          z-index: 1000;
          opacity: 0;
          transition: opacity 0.4s ease;
          pointer-events: none;
        }

        .navbar--visible {
          opacity: 1;
          pointer-events: auto;
        }

        .navbar-track {
          display: flex;
          flex-direction: column;
          align-items: center;
          position: relative;
        }

        .navbar-indicator {
          position: absolute;
          top: calc(var(--step) / 2 - 8px);
          left: 50%;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.5);
          transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: none;
        }

        .navbar-dot {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: var(--step);
          height: var(--step);
          background: none;
          border: none;
          padding: 0;
          cursor: none;
          -webkit-tap-highlight-color: transparent;
        }

        .navbar-dot:focus-visible {
          outline-offset: -5px;
          border-radius: 50%;
        }

        .dot-core {
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.45);
          transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1),
            background 0.3s ease;
        }

        .navbar-dot--active .dot-core {
          background: #fff;
          transform: scale(1.5);
        }

        .navbar-dot:hover .dot-core {
          background: rgba(255, 255, 255, 0.7);
          transform: scale(1.8);
        }

        .dot-label {
          position: absolute;
          right: calc(var(--step) / 2 + 20px);
          font-family: var(--font-mono);
          font-size: 0.6rem;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          color: rgba(255, 255, 255, 0.6);
          white-space: nowrap;
          opacity: 0;
          transform: translateX(8px);
          transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: none;
        }

        .navbar-dot:hover .dot-label, .navbar-dot:focus-visible .dot-label {
          opacity: 1;
          transform: translateX(0);
        }

        @media (max-width: 768px) {
          .navbar {
            right: 0;
          }

          .dot-label {
            display: none;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .navbar, .navbar-indicator, .dot-label, .dot-core { transition: none; }
        }
        @media (pointer: coarse) {
          .navbar {
            --step: min(44px, 12svh);
          }

          .dot-core {
            width: 6px;
            height: 6px;
          }
        }
      `}</style>
    </nav>
  );
};

export default Navbar;
