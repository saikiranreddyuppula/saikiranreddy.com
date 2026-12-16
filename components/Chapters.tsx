import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";
import styles from "../styles/Chapters.module.scss";

export type Chapter = "travel" | "tools" | "leadership" | "chicago";
export interface Frame {
  progress: number;
  time: number;
  x: number;
  y: number;
  change: number;
}
export interface Artwork {
  resize(width: number, height: number): void;
  draw(frame: Frame): void;
  dispose(): void;
}

function Clock() {
  const clock = useRef<HTMLTimeElement>(null);
  useEffect(() => {
    const formatter = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "America/Chicago",
    });
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = new Date();
      timer = setTimeout(tick, 60000 - (now.getTime() % 60000));
      clock.current!.dateTime = now.toISOString();
      clock.current!.textContent = formatter.format(now);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={styles.clock}>
      <time ref={clock} />
      Chicago time
    </div>
  );
}

interface Props {
  id: Chapter;
  number: string;
  label: string;
  webGL: boolean;
  children: ReactNode;
  action: [string, string];
}

const clamp = (t: number) => Math.max(0, Math.min(t, 1));
const smooth = (t: number) => t * t * (3 - 2 * t);

function ChapterScene({ id, number, label, webGL, action, children }: Props) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [changed, setChanged] = useState(false);
  const toggle = useRef<() => void>(() => {});

  useEffect(() => {
    const section = root.current!;
    const screen = canvas.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const frame: Frame = { progress: 0, time: 0, x: 0, y: 0, change: 0 };
    let artwork: Artwork | undefined;
    let active = false,
      disposed = false;
    let raf = 0,
      last = 0,
      x = 0,
      y = 0,
      change = 0;
    // Offscreen scenes have no animation loop. In reduced motion a resize
    // or deliberate button press submits just one new image.
    const paint = (now: number) => {
      raf = 0;
      if (!artwork || !active || document.hidden) return;
      const dt = Math.min((now - last) / 1000, 0.1);
      if (!motion.matches && dt < 1 / 61) {
        request();
        return;
      }
      last = now;
      const ease = motion.matches ? 1 : 1 - Math.exp(-dt * 6);
      frame.change += (change - frame.change) * ease;
      frame.x += (x - frame.x) * ease;
      frame.y += (y - frame.y) * ease;
      frame.time += motion.matches ? 0 : dt;
      artwork.draw(frame);
      if (!motion.matches) request();
    };
    function request() {
      if (!raf && artwork && active && !document.hidden) raf = requestAnimationFrame(paint);
    }
    toggle.current = () => {
      change = 1 - change;
      setChanged(!!change);
      request();
    };
    const resize = () => {
      artwork?.resize(screen.clientWidth, screen.clientHeight);
      request();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(screen);
    const preload = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting || disposed) return;
        preload.disconnect();
        if (!webGL && id !== "chicago") return;
        const create =
          id === "chicago"
            ? (await import("./scenes/lake")).default
            : (await import("./scenes/studio")).default;
        if (disposed) return;
        artwork = create(screen, id);
        resize();
      },
      { rootMargin: "55% 0px" },
    );
    preload.observe(section);

    // Adjacent sticky stages share one viewport. Their alpha and poses
    // depend only on scroll position, including jumps and backward travel.
    const update = (trigger: ScrollTrigger) => {
      const h = window.innerHeight;
      const offset = trigger.progress * (trigger.end - trigger.start);
      const length = trigger.end - trigger.start - h;
      const entry = motion.matches ? 1 : clamp(offset / h);
      const exit = motion.matches || id === "chicago" ? 0 : clamp((offset - length) / h);
      frame.progress = motion.matches ? 0 : (offset - h) / Math.max(1, length - h);
      const alpha = smooth(entry) * (1 - smooth(exit));
      section.style.setProperty("--alpha", String(alpha));
      section.style.setProperty("--rise", (1 - entry - exit) * 12 + "svh");
      section.style.setProperty("--ink", String(smooth(clamp((alpha - 0.54) / 0.46))));
      section.style.pointerEvents = alpha > 0.6 ? "auto" : "none";
      const inView = trigger.isActive && alpha > 0;
      if (active !== inView) {
        active = inView;
        request();
      }
      section.dataset.active = String(active);
    };
    const trigger = ScrollTrigger.create({
      trigger: section,
      start: "top bottom",
      end: "bottom top",
      onUpdate: update,
      onRefresh: update,
    });
    const reset = () => {
      x = y = 0;
    };
    const refresh = () => {
      reset();
      frame.time = 0;
      trigger.refresh();
      request();
    };
    const aim = (e: PointerEvent) => {
      if (motion.matches) return;
      x = (2 * e.clientX) / innerWidth - 1;
      y = (2 * e.clientY) / innerHeight - 1;
    };
    section.addEventListener("pointermove", aim);
    section.addEventListener("pointerleave", reset);
    motion.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", request);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      preload.disconnect();
      trigger.kill();
      motion.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", request);
      section.removeEventListener("pointermove", aim);
      section.removeEventListener("pointerleave", reset);
      artwork?.dispose();
    };
  }, [id, webGL]);

  const enabled = webGL || id === "chicago";
  return (
    <section
      id={id}
      ref={root}
      aria-labelledby={id + "-title"}
      className={styles.scene + " " + styles[id]}
      onFocus={(event) => {
        // Tabbing into a faded sticky stage should reveal its whole composition.
        if (
          event.target.matches(":focus-visible") &&
          root.current!.style.pointerEvents === "none"
        ) {
          root.current!.scrollIntoView({ block: "start" });
        }
      }}
    >
      <div className={styles.track}>
        <div className={styles.stage}>
          <canvas
            ref={canvas}
            aria-hidden="true"
            className={enabled && id !== "chicago" ? "interactive" : undefined}
            onClick={() => enabled && toggle.current()}
          />
          <div className={styles.copy}>
            <div className="chapter">
              <span>{number}</span>
              {label}
            </div>
            {children}
            {id === "travel" && (
              <div className={styles.route} aria-live="polite">
                {changed ? "Chicago" : "Rainier"} <span aria-hidden="true">⟶</span>{" "}
                {changed ? "Rainier" : "Chicago"}
              </div>
            )}
            {enabled && (
              <button type="button" className={styles.action} onClick={() => toggle.current()}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M4 12a8 8 0 1 1 2.34 5.66M4 6v6h6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                </svg>
                {action[Number(changed)]}
              </button>
            )}
          </div>
          {id === "chicago" && <Clock />}
        </div>
      </div>
    </section>
  );
}

export default function Chapters({ webGL }: { webGL: boolean }) {
  return (
    <>
      <ChapterScene
        id="travel"
        number="03"
        label="Travel"
        webGL={webGL}
        action={["Point to Rainier", "Point to Chicago"]}
      >
        <h2 id="travel-title">
          The way <em>home.</em>
        </h2>
        <p>From Mount Rainier, I look east toward Chicago.</p>
      </ChapterScene>
      <ChapterScene
        id="tools"
        number="04"
        label="Software project"
        webGL={webGL}
        action={["Assemble", "Explode"]}
      >
        <h2 id="tools-title">
          Open Utility
          <br />
          <em>Tools.</em>
        </h2>
        <p>
          I built over 1,000 browser utilities with TypeScript and WebAssembly. They process your
          data locally, on your device.
        </p>
        <a href="https://www.openutilitytools.com/" target="_blank" rel="noopener noreferrer">
          Explore the tools <span aria-hidden="true">↗</span>
        </a>
      </ChapterScene>
      <ChapterScene
        id="leadership"
        number="05"
        label="Leadership"
        webGL={webGL}
        action={["Separate threads", "Weave together"]}
      >
        <h2 id="leadership-title">
          Side <em>by side.</em>
        </h2>
        <p>
          I set the technical direction. Writing code alongside my team lets me see how those
          decisions hold up.
        </p>
      </ChapterScene>
      <ChapterScene
        id="chicago"
        number="06"
        label="Home"
        webGL={webGL}
        action={["Still the water", "Restore ripples"]}
      >
        <h2 id="chicago-title">
          <em>Chicago.</em>
        </h2>
        <p>I call the city on Lake Michigan home.</p>
      </ChapterScene>
    </>
  );
}
