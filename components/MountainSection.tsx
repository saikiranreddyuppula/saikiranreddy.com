import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";
import { JOURNEY_REVEAL } from "../constants";

gsap.registerPlugin(ScrollTrigger);

const MountainCanvas = dynamic(
  () => import("./MountainScene"),
  { ssr: false },
);
const views = ["Approach", "Glaciers", "Crest"];

export default function MountainSection({ webGL }: { webGL: boolean }) {
  const section = useRef<HTMLElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState(false);
  const progress = useRef(0);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(false);
  const [view, setView] = useState(0);

  useEffect(() => {
    const root = section.current!;
    // Build the terrain just ahead of the viewport, then reuse it on return.
    const preload = ScrollTrigger.create({
      trigger: root, start: "top 215%", end: "bottom top",
      onToggle: self => { if (self.isActive) setReady(true); },
      onRefresh: self => { if (self.isActive) setReady(true); },
    });

    // The sticky canvas is behind the wave until the opening expands.
    // Preload above, but only animate terrain once it can be seen.
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = (trigger: ScrollTrigger) => setActive(trigger.isActive);
    const visibility = ScrollTrigger.create({
      trigger: root,
      start: () => motion.matches ? "top bottom" : `top ${(1 - JOURNEY_REVEAL) * 100}%`,
      end: () => motion.matches ? "bottom top" : "bottom 25%",
      onToggle: sync,
      onRefresh: sync,
    });
    const refresh = () => {
      setReduced(motion.matches);
      ScrollTrigger.refresh();
    };
    setReduced(motion.matches);
    motion.addEventListener("change", refresh);

    const ctx = gsap.context(() => {
      let previousView = 0;
      const fill = gsap.quickSetter(".trail-fill", "scaleX");
      const update = (self: ScrollTrigger) => {
        const p = self.progress;
        progress.current = p;

        fill(p);
        const nextView = p >= .88 ? 3 : p >= .4 ? 2 : 1;
        if (nextView !== previousView) {
          previousView = nextView;
          setView(nextView);
        }
      };
      ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom bottom",
        onUpdate: update,
        onRefresh: update,
      });
      // Let the final ridge dissolve behind the arriving compass.
      gsap.to(".mountain-section", {
        opacity: 0, ease: "power1.inOut",
        scrollTrigger: { trigger: root, start: "bottom bottom", end: "bottom 25%", scrub: true },
      });
      gsap.to(".trail", {
        opacity: 0, ease: "none",
        scrollTrigger: { trigger: root, start: "bottom bottom", end: "bottom 77%", scrub: true },
      });
      // Bring the labels in together as the wave clears the viewport.
      // Keep the original ascent and its scroll coordinates intact.
      gsap.fromTo(".journey-details", { opacity: 0 }, {
        opacity: 1,
        ease: "none",
        scrollTrigger: { trigger: root, start: "top 13%", end: "top top", scrub: true },
      });
      gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: "top 80%",
          end: "top -50%",
          scrub: 0.45,
        },
      })
        .fromTo(header.current, { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: 0.4 })
        .to(header.current, { opacity: 0, y: -100, duration: 0.5 }, 0.8);
    }, root);

    return () => {
      preload.kill();
      motion.removeEventListener("change", refresh);
      visibility.kill();
      ctx.revert();
    };
  }, []);

  return (
    <section ref={section} id="journey" aria-labelledby="journey-title">
      <div className="approach">
        <div className="mountain-section">
          <div className="mountain-canvas-container" aria-hidden="true">
            {webGL && ready && <MountainCanvas scrollProgress={progress} active={active} reduced={reduced} />}
          </div>
          <div className="journey-details">
            <div className="mountain-header" ref={header}>
              <div className="chapter"><span>02</span>Adventure</div>
              <h2 id="journey-title">
                Mount <em>Rainier.</em>
              </h2>
              <p>
                I visited Mount Rainier in Washington. What looks like a single ridge from afar breaks into a maze of ice and rock.
              </p>
            </div>
            <div className="trail">
              <div className="altitude">
                Peak elevation <span>14,410 ft</span>
              </div>
              <div className="views">
                <div className="trail-fill" />
                {views.map((label, i) => (
                  <span key={label} className={i < view ? "lit" : ""}>{label}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <style jsx>{`
        #journey {
          position: relative;
          isolation: isolate;
          height: 400vh;
          height: calc(300svh + 100dvh);
        }
        .approach {
          position: absolute;
          inset: -100dvh 0 -100dvh;
        }
        @media (prefers-reduced-motion: reduce) {
          #journey { height: 100dvh; }
          .approach { inset: 0; }
          .mountain-section, .trail { opacity: 1 !important; }
          .mountain-header { opacity: 1 !important; transform: none !important; }
          .views { display: none !important; }
          .journey-details { opacity: 1 !important; }
        }
        .mountain-section {
          position: sticky;
          top: 0;
          height: 100vh;
          height: 100dvh;
          overflow: hidden;
        }
        .mountain-canvas-container {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: radial-gradient(ellipse at 68% 58%, #666, #252525 38%, #040404 73%);
        }
        .mountain-canvas-container::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(transparent 68%, #000 100%), radial-gradient(ellipse at center, transparent 51%, #0009);
        }
        .mountain-header {
          position: relative;
          margin: 12svh 0 0 var(--gutter);
          width: min(46vw, 52rem);
          opacity: 0;
          text-shadow: 0 1px 12px #000;
        }
        h2 {
          font: 300 clamp(2rem, 6.2vw, 6.6rem)/1.05 "Cormorant Garamond", var(--font-serif);
          letter-spacing: -0.025em;
          margin: 2rem 0 1.5rem;
          text-wrap: balance;
        }
        em { color: #cecece; }
        p {
          color: #bbb;
          font: italic clamp(1.1rem, 1.35vw, 1.25rem)/1.55 var(--font-serif);
          max-width: 34ch;
          text-wrap: pretty;
        }
        .trail {
          position: absolute;
          inset: auto 0 0;
          padding: 3rem var(--gutter) max(7svh, env(safe-area-inset-bottom));
          background: linear-gradient(transparent, rgba(0,0,0,0.84));
          display: flex;
          align-items: baseline;
          gap: 8vw;
          font: 0.75rem/1.5 var(--font-mono);
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: #ccc;
        }
        .altitude span {
          color: white;
          font-size: 1.2rem;
          margin-left: 1rem;
          text-transform: none;
        }
        .views {
          flex: 1;
          position: relative;
          display: flex;
          justify-content: space-between;
          background: linear-gradient(#555, #555) left top / 100% 1px no-repeat;
        }
        .trail-fill {
          position: absolute;
          width: 100%;
          height: 1px;
          transform-origin: left;
          transform: scaleX(0);
          background: white;
        }
        .views span {
          position: relative;
          padding-top: 1rem;
          color: #aaa;
          transition: color 0.4s;
        }
        .views span::before {
          content: "";
          position: absolute;
          top: -3px;
          left: 0;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #888;
        }
        .views span:nth-of-type(2)::before { left: calc(50% - 3px); }
        .views span:last-child::before { left: auto; right: 0; }
        .views span.lit { color: white; }
        .views span.lit::before { background: white; box-shadow: 0 0 10px white; }
        @media (max-width: 768px) and (orientation: portrait) {
          .mountain-header {
            margin-top: 6svh;
            width: calc(100% - var(--gutter) - 3.3rem);
          }
          h2 { font-size: clamp(2rem, 11vw, 4rem); margin: 1.3rem 0 1rem; }
          .mountain-canvas-container { background: radial-gradient(ellipse at 54% 62%, #555, #040404 66%); }
          .trail { display: grid; gap: 1.8rem; font-size: 0.8rem; letter-spacing: 0.07em; }
        }
        @media (max-height: 540px) and (orientation: landscape) {
          .mountain-header { margin-top: 5svh; width: min(46vw, 35rem); }
          h2 { font-size: clamp(1.3rem, 5.8svh, 2rem); margin: 0.6rem 0; }
          p { font-size: 1rem; line-height: 1.35; }
          .trail { padding-block: 1rem; gap: 4vw; letter-spacing: 0.04em; }
          .altitude span { margin-left: 0.4rem; font-size: 1rem; }
          .views span { padding-top: 0.5rem; }
        }
        @media (max-width: 360px) and (orientation: portrait) {
          h2 { font-size: 2.35rem; margin: 0.8rem 0; }
          p { font-size: 1rem; line-height: 1.4; }
        }
        @media (max-height: 320px) and (max-width: 560px),
          (max-height: 440px) and (orientation: portrait) {
          .mountain-section { height: auto; min-height: 100svh; }
          .mountain-header { width: 78%; margin-bottom: 2rem; }
          .trail { position: relative; display: grid; gap: 1rem; padding-block: 1rem; }
        }
      `}</style>
    </section>
  );
}
