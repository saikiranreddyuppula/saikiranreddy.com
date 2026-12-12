import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";

const Arcade = dynamic(() => import("./Arcade"), { ssr: false });

export type View = React.RefObject<{
  x: number;
  y: number;
  travel: number;
  visible: boolean;
  draw?: () => void;
}>;

export default function Engineering({ webGL }: { webGL: boolean }) {
  const section = useRef<HTMLElement>(null);
  const view: View = useRef({ x: 0, y: 0, travel: 0, visible: false });
  const [ready, setReady] = useState(false);

  const connect = useCallback((draw: () => void) => {
    view.current.draw = draw;
    draw();
  }, []);

  useEffect(() => {
    const root = section.current!;
    const target = view.current;
    const preload = ScrollTrigger.create({
      trigger: root,
      start: "top 40%",
      once: true,
      onEnter: () => setReady(true),
    });
    const update = (trigger: ScrollTrigger) => {
      target.travel = 0.3 + trigger.progress * 0.7;
      if (target.visible !== trigger.isActive) {
        target.visible = trigger.isActive;
        root.dataset.visible = String(target.visible);
      }
      if (target.visible) target.draw?.();
    };
    // The hero is opaque until its pin ends. Prepare the vault ahead
    // of that handoff, but only advance the camera while it is onscreen.
    const trigger = ScrollTrigger.create({
      trigger: root,
      start: "top 1px",
      end: "bottom top",
      onUpdate: update,
      onRefresh: update,
    });
    const aim = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      target.x = 2 * event.clientX / innerWidth - 1;
      target.y = 2 * event.clientY / innerHeight - 1;
      if (target.visible) target.draw?.();
    };
    const reset = () => {
      target.x = target.y = 0;
      if (target.visible) target.draw?.();
    };
    root.addEventListener("pointermove", aim);
    root.addEventListener("pointerleave", reset);
    return () => {
      preload.kill();
      trigger.kill();
      root.removeEventListener("pointermove", aim);
      root.removeEventListener("pointerleave", reset);
    };
  }, []);

  return (
    <section ref={section} id="about" aria-labelledby="engineering-title">
      <div className="architecture" aria-hidden="true">
        {webGL && ready && <Arcade view={view} onReady={connect} />}
      </div>
      <div className="portrait">
        <div className="chapter"><span>01</span>Engineering</div>
        <h2 id="engineering-title">I’m <em>Sai.</em></h2>
        <p>I lead engineering teams and design cloud systems.</p>
        <p>
          As a software architect, I set technical direction and write code
          alongside my teams. I’ve worked on real-time inventory for retailers,
          clinical workflows and factory automation.
        </p>
      </div>
      <style jsx>{`
        section {
          --focus-x: 72%;
          --focus-y: 62%;
          min-height: 100vh;
          min-height: 100svh;
          position: relative;
          isolation: isolate;
          display: flex;
          align-items: center;
          overflow: hidden;
          background: black;
          padding: 5rem var(--gutter);
        }
        .architecture, .architecture::after {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .architecture {
          z-index: -1;
          background: black;
        }
        .architecture::after {
          content: "";
          background:
            linear-gradient(90deg, #000 0%, #000e 24%, transparent 63%),
            linear-gradient(0deg, #000 0%, transparent 20%, transparent 87%, #0008),
            radial-gradient(ellipse 14% 23% at var(--focus-x) var(--focus-y), #fff3, transparent 75%);
        }
        .portrait { width: min(43vw, 33rem); }
        @media (prefers-reduced-motion: no-preference) {
          section[data-visible="true"] .portrait > * {
            animation: arrive 0.85s var(--ease-out-expo) var(--delay, 0s) backwards;
          }
          .portrait h2 { --delay: 0.06s; }
          .portrait p { --delay: 0.14s; }
          .portrait p + p { --delay: 0.22s; }
        }
        @keyframes arrive {
          from { opacity: 0; transform: translate3d(0, 1.5rem, 0); }
          to { opacity: 1; transform: none; }
        }
        h2 {
          font: 300 clamp(6rem, 11vw, 13rem)/1 "Cormorant Garamond", var(--font-serif);
          letter-spacing: -0.065em;
          margin: 2rem 0;
        }
        em { color: #e0e0e0; }
        p {
          font: 400 clamp(1.6rem, 2.4vw, 2.65rem)/1.2 var(--font-serif);
          text-wrap: balance;
          letter-spacing: -0.02em;
        }
        p + p {
          margin-top: 1.35rem;
          font: 400 clamp(1rem, 1.24vw, 1.25rem)/1.65 var(--font-display);
          letter-spacing: 0;
          color: #bbb;
          text-wrap: pretty;
          max-width: 44ch;
        }
        @media (max-width: 759px) and (orientation: portrait) {
          section {
            --focus-x: 59%;
            --focus-y: 31%;
            padding-block: 42svh 4rem;
          }
          .architecture::after {
            background:
              linear-gradient(0deg, black 0%, #000f 33%, transparent 60%, #0006),
              radial-gradient(ellipse 25% 16% at var(--focus-x) var(--focus-y), #fff3, transparent 75%);
          }
          .portrait { width: calc(100% - 1.5rem); }
          h2 { font-size: 22vw; margin: 1rem 0; }
        }
        @media (max-height: 660px) and (orientation: portrait) {
          section { padding-block: 39svh 2rem; }
          h2 { font-size: 18vw; }
          p + p { margin-top: 0.9rem; line-height: 1.5; }
        }
        @media (max-height: 550px) and (orientation: landscape) {
          section { padding-block: 2rem; }
          h2 { font-size: 14vh; margin: 0.8rem 0; }
          p { font-size: 1.4rem; }
          p + p { margin-top: 0.8rem; line-height: 1.4; }
        }
      `}</style>
    </section>
  );
}
