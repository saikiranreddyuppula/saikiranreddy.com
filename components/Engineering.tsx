import { useEffect, useRef } from "react";
import gsap from "gsap";

// Two bundles of filaments converge on the same point. Draw them as two
// static paths so that parallax only moves the already painted artwork.
function strands(side: number) {
  return Array.from({ length: 36 }, (_, i) => {
    const t = i / 35;
    const y = side * (35 + 200 * t);
    return `M -160 ${210 + y * 0.3}
      C 175 ${210 - y * 1.7} 310 ${210 + y * 1.5} 720 210
      C 1060 ${210 - y * 1.24} 1130 ${210 + y * 1.7} 1600 ${210 - y}`;
  }).join(" ");
}

const paths = [strands(1), strands(-1)];

export default function Engineering() {
  const art = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = art.current!;
    const section = svg.parentElement!;
    const context = gsap.context(() => {
      gsap.fromTo(svg, { yPercent: 0 }, {
        yPercent: -18,
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom top",
          scrub: 0.5,
        },
      });
      const tilt = gsap.quickTo(svg, "rotation", { duration: 1.2, ease: "power3.out" });
      const move = (event: PointerEvent) => tilt(5 * (event.clientX / window.innerWidth - 0.5));
      const reset = () => tilt(0);
      section.addEventListener("pointermove", move);
      section.addEventListener("pointerleave", reset);
      return () => {
        section.removeEventListener("pointermove", move);
        section.removeEventListener("pointerleave", reset);
      };
    }, section);
    return () => context.revert();
  }, []);

  return (
    <section id="about" aria-labelledby="engineering-title">
      <div className="chapter"><span>01</span>Engineering</div>
      <div className="story">
        <h2 id="engineering-title">Two guests.<br /><em>One room left.</em></h2>
        <div className="copy">
          <p>
            Both tap “Book” at once. Only one should get a confirmation.
            Neither should pay twice if the connection drops.
          </p>
          <p>
            I lead teams building software for hospitality, commerce and
            healthcare. I design the cloud architecture, review failure cases
            with engineers and write the code that keeps payments and inventory
            in sync.
          </p>
        </div>
      </div>
      <svg ref={art} viewBox="0 0 1440 420" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="filament">
            <stop stopColor="white" stopOpacity=".06" />
            <stop offset=".28" stopColor="white" stopOpacity=".25" />
            <stop offset=".50" stopColor="white" stopOpacity=".78" />
            <stop offset=".72" stopColor="white" stopOpacity=".25" />
            <stop offset="1" stopColor="white" stopOpacity=".06" />
          </linearGradient>
          <radialGradient id="junction">
            <stop stopColor="white" />
            <stop offset=".08" stopColor="white" stopOpacity=".44" />
            <stop offset=".28" stopColor="white" stopOpacity=".12" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>
        {paths.map((path, i) => (
          <path key={i} d={path} stroke="url(#filament)" fill="none" strokeWidth=".7" />
        ))}
        <circle cx="720" cy="210" r="86" fill="url(#junction)" />
        <ellipse cx="720" cy="210" rx="240" ry="5" fill="url(#junction)" />
      </svg>
      <style jsx>{`
        section {
          position: relative;
          min-height: 100vh;
          min-height: 100svh;
          display: flex;
          flex-direction: column;
          justify-content: center;
          padding: max(9svh, 4rem) var(--gutter) 0;
          overflow: hidden;
        }
        .story {
          display: grid;
          grid-template-columns: 1.2fr 1fr;
          align-items: center;
          gap: 6vw;
          margin-top: clamp(2rem, 7svh, 6rem);
        }
        h2 {
          font: 300 clamp(3rem, 7.1vw, 7.5rem)/0.99 "Cormorant Garamond", var(--font-serif);
          letter-spacing: -0.045em;
          white-space: nowrap;
        }
        em { color: #c8c8c8; }
        .copy { max-width: 30rem; }
        p:first-child {
          font: 400 clamp(1.35rem, 2vw, 2rem)/1.25 var(--font-serif);
          text-wrap: pretty;
        }
        p + p {
          margin-top: 1.3rem;
          font-size: clamp(1rem, 1.2vw, 1.2rem);
          color: #b8b8b8;
          line-height: 1.6;
          text-wrap: pretty;
        }
        svg {
          display: block;
          align-self: center;
          width: 115vw;
          height: clamp(12rem, 30vw, 45svh);
          pointer-events: none;
          overflow: visible;
        }
        @media (max-height: 540px) {
          section { padding-top: 2rem; }
          .story { margin-top: 1.5rem; }
        }
        @media (max-width: 768px) {
          .story { display: block; margin-right: 1.25rem; }
          h2 { font-size: min(12.5vw, 5.2rem); }
          .copy { margin-top: 2.5rem; }
          svg { width: 150vw; height: clamp(11rem, 45vw, 19rem); }
        }
        @media (max-width: 360px) {
          section { padding-top: 2.5rem; }
          .story, .copy { margin-top: 1.6rem; }
          svg { height: 9rem; }
        }
      `}</style>
    </section>
  );
}
