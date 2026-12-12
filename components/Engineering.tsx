import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";
import { JOURNEY_REVEAL } from "../constants";

const Arcade = dynamic(() => import("./Arcade"), { ssr: false });

export type View = React.RefObject<{
  x: number;
  y: number;
  zoom: number;
  reduced: boolean;
  visible: boolean;
  draw?: () => void;
}>;

export default function Engineering({ webGL }: { webGL: boolean }) {
  const section = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const view: View = useRef({ x: 0, y: 0, zoom: 0, reduced: false, visible: false });
  const [ready, setReady] = useState(false);

  const connect = useCallback((draw: () => void) => {
    view.current.draw = draw;
    draw();
  }, []);

  useEffect(() => {
    const root = section.current!;
    const target = view.current;
    const stage = frame.current!;
    const preload = ScrollTrigger.create({
      trigger: root,
      start: "top 80%",
      once: true,
      onEnter: () => setReady(true),
    });
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let entry = 1;
    let previous = -1;
    const update = (trigger: ScrollTrigger) => {
      // Use the final viewport only. At high zoom the whole introduction
      // must remain readable before the camera starts moving.
      const distance = trigger.progress * (trigger.end - trigger.start);
      const remaining = trigger.end - trigger.start - distance;
      const progress = motion.matches ? 0 : Math.max(0, 1 - remaining / innerHeight);
      // Let the light recede before the letters appear on top of it.
      const arrival = Math.max(0, Math.min(1, (distance / entry - 0.5) / 0.46));
      const phase = arrival + progress;
      if (target.visible !== trigger.isActive) {
        target.visible = trigger.isActive;
        root.dataset.visible = String(target.visible);
        if (target.visible) target.draw?.();
      }
      // During the reading interval the wave and text are simply sticky.
      // No DOM writes or new frames are needed for scroll alone.
      if (phase === previous && motion.matches === target.reduced) return;
      previous = phase;
      target.reduced = motion.matches;
      const fade = 0.19;
      const nextZoom = Math.max(0, (progress - fade) / (1 - fade));
      const moving = nextZoom !== target.zoom;
      target.zoom = nextZoom;
      stage.style.visibility = progress >= 1 ? "hidden" : "visible";
      const ink = Math.max(0, 1 - progress / fade);
      root.style.setProperty("--ink", String(ink));
      root.style.setProperty("--copy", String(ink * arrival));
      root.style.setProperty("--lift", `${Math.min(progress, fade) * innerHeight * 0.9}px`);
      // Let the viewer travel through the unlit space without any copy
      // before the existing mountain viewport comes into view behind it.
      const reveal = Math.max(0, (progress - JOURNEY_REVEAL) / (1 - JOURNEY_REVEAL));
      const radius = 80 * reveal ** 1.95;
      const opacity = Math.max(0, 1 - reveal * 3.5);
      stage.style.maskImage = reveal > 0 && reveal < 1
        ? `radial-gradient(circle, rgba(0,0,0,${opacity}) ${radius}vmax, black ${radius * 1.38 + 8}vmax)`
        : "";
      if (target.visible && moving) target.draw?.();
    };
    // The intro begins under the hero before the #about anchor. Let the
    // camera settle during the crossfade, then hold until the last viewport.
    const trigger = ScrollTrigger.create({
      trigger: root,
      start: () => {
        entry = Math.max(1, parseFloat(getComputedStyle(root).marginTop));
        return root.offsetTop - entry;
      },
      end: "bottom top",
      onUpdate: update,
      onRefresh: self => {
        previous = -1;
        update(self);
      },
    });
    const refreshMotion = () => {
      target.x = target.y = 0;
      update(trigger);
      if (target.visible) target.draw?.();
    };
    motion.addEventListener("change", refreshMotion);
    const aim = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || target.reduced) return;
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
      motion.removeEventListener("change", refreshMotion);
      preload.kill();
      trigger.kill();
      root.removeEventListener("pointermove", aim);
      root.removeEventListener("pointerleave", reset);
    };
  }, []);

  return (
    <section ref={section} id="about" aria-labelledby="engineering-title">
      <div className="architecture" aria-hidden="true">
        <div className="frame" ref={frame}>
          {webGL && ready && <Arcade view={view} onReady={connect} />}
        </div>
      </div>
      <div className="intro">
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
      </div>
      <style jsx>{`
        section {
          /* Anchor navigation lands at the fully exposed introduction. */
          --entry: 42svh;
          --hold: 100svh;
          display: flow-root;
          position: relative;
          z-index: 2;
          margin-top: var(--entry);
        }
        section::after {
          content: "";
          display: block;
          height: calc(var(--entry) + var(--hold));
        }
        .intro {
          position: sticky;
          top: 0;
          margin-top: calc(-1 * var(--entry));
          min-height: 100dvh;
          display: flex;
          align-items: center;
          padding: 5rem var(--gutter);
        }
        .architecture {
          position: absolute;
          inset: calc(-1 * var(--entry)) 0 -100dvh;
          z-index: -1;
          pointer-events: none;
        }
        .frame {
          position: sticky;
          top: 0;
          height: 100dvh;
          background: black;
          overflow: hidden;
        }
        .frame::after {
          content: "";
          position: absolute;
          inset: 0;
          opacity: var(--ink, 1);
          background:
            linear-gradient(90deg, #000 0%, #000e 24%, transparent 63%),
            linear-gradient(0deg, #000 0%, transparent 20%, transparent 87%, #0008);
        }
        .portrait {
          width: min(43vw, 33rem);
          opacity: var(--copy, 1);
          transform: translateY(var(--lift, 0));
        }
        @media (prefers-reduced-motion: reduce) {
          section { --hold: 45svh; }
          .architecture { bottom: 0; background: black; }
        }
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
          .intro {
            padding-block: 42svh 4rem;
          }
          .frame::after {
            background: linear-gradient(0deg, black 0%, #000f 33%, transparent 60%, #0006);
          }
          .portrait { width: calc(100% - 1.5rem); }
          h2 { font-size: 22vw; margin: 1rem 0; }
        }
        @media (max-height: 660px) and (orientation: portrait) {
          .intro { padding-block: 39svh 2rem; }
          h2 { font-size: 18vw; }
          p + p { margin-top: 0.9rem; line-height: 1.5; }
        }
        @media (max-height: 550px) and (orientation: landscape) {
          .intro { padding-block: 2rem; }
          h2 { font-size: 14vh; margin: 0.8rem 0; }
          p { font-size: 1.4rem; }
          p + p { margin-top: 0.8rem; line-height: 1.4; }
        }
      `}</style>
    </section>
  );
}
