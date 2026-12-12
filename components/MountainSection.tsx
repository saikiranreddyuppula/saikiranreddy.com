import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const MountainCanvas = dynamic(() => import("./MountainScene"), { ssr: false });
const camps = ["Base Camp", "High Camp", "Summit"];

export default function MountainSection({ webGL }: { webGL: boolean }) {
  const section = useRef<HTMLElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const altitude = useRef<HTMLSpanElement>(null);
  const progress = useRef(0);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(false);
  const [camp, setCamp] = useState(0);

  useEffect(() => {
    const root = section.current!;
    // Build the terrain just ahead of the viewport, then reuse it on return.
    const preload = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setReady(true);
        preload.disconnect();
      }
    }, { rootMargin: "75% 0px" });
    preload.observe(root);
    const observer = new IntersectionObserver(([entry]) => {
      setActive(entry.isIntersecting && entry.intersectionRatio > 0);
    }, { threshold: [0, 0.0001] });
    observer.observe(root);

    const ctx = gsap.context(() => {
      let previousCamp = 0;
      const fill = gsap.quickSetter(".trail-fill", "scaleX");
      const update = (self: ScrollTrigger) => {
        const p = self.progress;
        progress.current = p;
        if (altitude.current) altitude.current.textContent = Math.floor(1200 + 7648 * p) + "m";
        fill(p);
        const nextCamp = p > 0.8 ? 3 : p > 0.5 ? 2 : p > 0.2 ? 1 : 0;
        if (nextCamp !== previousCamp) {
          previousCamp = nextCamp;
          setCamp(nextCamp);
        }
      };
      ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom bottom",
        onUpdate: update,
        onRefresh: update,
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
      preload.disconnect();
      observer.disconnect();
      ctx.revert();
    };
  }, []);

  return (
    <section ref={section} id="journey" aria-labelledby="journey-title">
      <div className="mountain-section">
        <div className="mountain-canvas-container" aria-hidden="true">
          {webGL && ready && <MountainCanvas scrollProgress={progress} active={active} />}
        </div>
        <div className="mountain-header" ref={header}>
          <div className="chapter"><span>02</span>Adventure</div>
          <h2 id="journey-title">
            Beyond the code,<br />
            <em>I chase mountain summits.</em>
          </h2>
          <p>
            Every peak conquered teaches patience, persistence, and perspective.{" "}
            The same principles I bring to solving complex engineering challenges.
          </p>
        </div>
        <div className="trail">
          <div className="altitude">
            Altitude <span ref={altitude}>1200m</span>
          </div>
          <div className="camps">
            <div className="trail-fill" />
            {camps.map((label, i) => (
              <span key={label} className={i < camp ? "reached" : ""}>{label}</span>
            ))}
          </div>
        </div>
      </div>
      <style jsx>{`
        #journey {
          height: 400vh;
          height: calc(300svh + 100dvh);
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
        }
        .mountain-header {
          position: relative;
          margin: 12svh 0 0 var(--gutter);
          width: min(43vw, 35rem);
          opacity: 0;
          text-shadow: 0 1px 12px #000;
        }
        h2 {
          font: 300 clamp(2rem, 3.7vw, 3.4rem)/1.18 var(--font-serif);
          letter-spacing: -0.025em;
          margin: 2rem 0 1.5rem;
          text-wrap: balance;
        }
        em { color: #cecece; }
        p {
          color: #bbb;
          font: italic clamp(1.1rem, 1.35vw, 1.25rem)/1.55 var(--font-serif);
          max-width: 43ch;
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
        .camps {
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
        .camps span {
          position: relative;
          padding-top: 1rem;
          color: #aaa;
          transition: color 0.4s;
        }
        .camps span::before {
          content: "";
          position: absolute;
          top: -3px;
          left: 0;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #888;
        }
        .camps span:nth-of-type(2)::before { left: calc(50% - 3px); }
        .camps span:last-child::before { left: auto; right: 0; }
        .camps span.reached { color: white; }
        .camps span.reached::before { background: white; box-shadow: 0 0 10px white; }
        @media (max-width: 768px) and (orientation: portrait) {
          .mountain-header {
            margin-top: 6svh;
            width: calc(100% - var(--gutter) - 3.3rem);
          }
          h2 { font-size: clamp(1.7rem, 7vw, 2.7rem); margin: 1.3rem 0 1rem; }
          .trail { display: grid; gap: 1.8rem; font-size: 0.8rem; letter-spacing: 0.07em; }
        }
        @media (max-height: 540px) and (orientation: landscape) {
          .mountain-header { margin-top: 5svh; width: min(46vw, 35rem); }
          h2 { font-size: clamp(1.3rem, 5.8svh, 2rem); margin: 0.6rem 0; }
          p { font-size: 1rem; line-height: 1.35; }
          .trail { padding-block: 1rem; gap: 4vw; letter-spacing: 0.04em; }
          .altitude span { margin-left: 0.4rem; font-size: 1rem; }
          .camps span { padding-top: 0.5rem; }
        }
        @media (max-width: 360px) and (orientation: portrait) {
          h2 { font-size: 1.55rem; margin: 0.8rem 0; }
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
