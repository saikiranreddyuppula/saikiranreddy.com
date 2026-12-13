import React, { useEffect, useRef, useMemo, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";
import dynamic from "next/dynamic";

gsap.registerPlugin(ScrollTrigger);

const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

/** Split text into spans, preserving spaces as explicit characters */
const splitText = (text: string, baseClass: string, wordClass?: string) => {
  const chars: React.ReactElement[] = [];
  let charIndex = 0;
  const words = text.split(" ");

  words.forEach((word, wi) => {
    const isSpecialWord = wordClass && word.toLowerCase() === "light";
    word.split("").forEach((char) => {
      chars.push(
        <span
          key={charIndex}
          className={`${baseClass} ${isSpecialWord ? wordClass : ""}`}
          style={{ display: "inline-block" }}
        >
          {char}
        </span>,
      );
      charIndex++;
    });
    // Add space between words (not after last)
    if (wi < words.length - 1) {
      chars.push(
        <span
          key={`space-${wi}`}
          className={baseClass}
          style={{ display: "inline-block", width: "0.3em" }}
        >
          {"\u00A0"}
        </span>,
      );
      charIndex++;
    }
  });

  return chars;
};

const Hero = ({ loading, webGL }: { loading: boolean; webGL: boolean }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollProgress = useRef(0);
  const plunge = useRef(0);
  const [active, setActive] = useState(true);
  const taglineRef = useRef<HTMLHeadingElement>(null);

  const heroChars = useMemo(
    () => splitText("Find the light within", "hero-char", "hero-light-char"),
    [],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const chars = gsap.utils.toArray<HTMLElement>(".hero-char");
    const lightChars = gsap.utils.toArray<HTMLElement>(".hero-light-char");

    // === Intro: character-level stagger animation ===
    const introTl = gsap.timeline({ delay: 1.2 });

    // Fade in the tagline container first (it starts opacity:0)
    introTl.set(".hero-tagline", { opacity: 1 });

    // Stagger each character in
    introTl.fromTo(
      chars,
      { opacity: 0, y: 14, rotateX: -45 },
      {
        opacity: 1,
        y: 0,
        rotateX: 0,
        duration: 0.4,
        ease: "power3.out",
        stagger: 0.022,
      },
      0,
    );

    // Scroll indicator fade in (after text lands)
    introTl.fromTo(
      ".hero-scroll-line-wrap",
      { opacity: 0 },
      { opacity: 1, duration: 0.5, ease: "power2.out" },
      0.5,
    );

    introTl.fromTo(
      ".scroll-cue",
      { opacity: 0, y: -10 },
      { opacity: 1, y: 0, duration: 0.4, ease: "power2.out" },
      "-=0.2",
    );

    // === Random glow on "light" characters ===
    let glow: gsap.core.Tween;
    const randomGlow = () => {
      const intensity = 0.4 + Math.random() * 0.6;
      const spread = 15 + Math.random() * 50;
      const spread2 = 30 + Math.random() * 60;
      const duration = 0.3 + Math.random() * 1.2;
      glow = gsap.to(lightChars, {
        textShadow: `0 0 ${4 + Math.random() * 4}px #fff, 0 0 ${spread}px rgba(255,255,255,${intensity}), 0 0 ${spread2}px rgba(255,255,255,${intensity * 0.5})`,
        duration,
        ease: "power1.inOut",
        onComplete: randomGlow,
      });
    };
    randomGlow();

    // === Scroll-cue line animation ===
    const cue = gsap.to(".scroll-cue-line", {
      y: 24,
      opacity: 0,
      duration: 0.8,
      ease: "power2.in",
      repeat: -1,
      repeatDelay: 0.3,
    });

    // === Scroll-responsive: letter-spacing shift on scroll ===
    const drift = chars.map((char) => gsap.quickSetter(char, "y", "px"));
    // Keep the camera centered until the introduction is fully in place.
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const frame = container.querySelector<HTMLElement>(".hero-frame")!;
    let visible = true;
    const handoff = (trigger: ScrollTrigger) => {
      const p = trigger.progress;
      plunge.current = motion.matches ? 0 : p;
      // Clear the entire diagonal in the last 14% of the camera move.
      const opening = gsap.utils.normalize(0.86, 1, plunge.current);
      const feather = 110;
      const radius = opening * (100 + feather);
      frame.style.maskImage = opening > 0 && p < 1
        ? `radial-gradient(ellipse farthest-corner, transparent ${radius - feather}%, black ${radius}%)`
        : "";
      const inView = p < 1;
      if (visible === inView) return;
      visible = inView;
      frame.style.visibility = visible ? "visible" : "hidden";
      setActive(visible);
      glow.paused(!visible);
      cue.paused(!visible);
    };
    const exit = ScrollTrigger.create({
      trigger: container,
      start: "top -100%",
      end: "bottom top",
      onUpdate: handoff,
      onRefresh: handoff,
    });
    const refreshMotion = () => ScrollTrigger.refresh();
    motion.addEventListener("change", refreshMotion);

    const scrollTl = gsap.timeline({
      scrollTrigger: {
        trigger: container,
        start: "top top",
        end: () => motion.matches ? "bottom top" : "+=100%",
        scrub: 0.3,
        onUpdate: ({ progress }) => {
          scrollProgress.current = progress;

          // Scroll-responsive letter spacing on individual characters
          if (taglineRef.current) {
            // Subtle letter-spacing expansion as user scrolls
            const spacing = progress * 0.15; // max 0.15em extra
            taglineRef.current.style.letterSpacing = `${0.05 + spacing}em`;
          }

          // Per-character subtle vertical drift based on scroll
          drift.forEach((setY, i) => {
            const offset = Math.sin(i * 0.7 + progress * Math.PI) * progress * 4;
            setY(offset);
          });
        },
      },
    });

    // Fade hero text + scroll cue as user scrolls
    scrollTl.to(
      ".hero-text",
      { opacity: 0, y: -30, duration: 0.5 },
      0,
    );
    scrollTl.to(".scroll-cue", { opacity: 0, duration: 1 }, 0);

    return () => {
      introTl.kill();
      scrollTl.scrollTrigger?.kill();
      scrollTl.kill();
      cue.kill();
      exit.kill();
      motion.removeEventListener("change", refreshMotion);
      gsap.killTweensOf(lightChars);
      gsap.killTweensOf(chars);
    };
  }, []);

  return (
    <section ref={containerRef} id="hero" className="hero" data-active={active}>
      <div className="hero-frame">
        {webGL ? (
          <HeroScene scrollProgress={scrollProgress} plunge={plunge} active={active} loading={loading} />
        ) : (
          <div className="fallback" aria-hidden="true" />
        )}

        <div className="hero-text">
          <h1 className="hero-tagline interactive" ref={taglineRef} aria-label="Find the light within">
            {heroChars}
          </h1>

          {/* Minimal scroll indicator: thin animated line */}
          <div className="hero-scroll-line-wrap interactive">
            <div className="hero-scroll-line-track">
              <div className="hero-scroll-line-pulse" />
            </div>
          </div>
        </div>

        <div className="scroll-cue">
          <div className="scroll-cue-track">
            <div className="scroll-cue-line"></div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .hero {
          height: 138vh;
          height: 138dvh;
          /* Align the next anchor with whole-pixel scroll positions. */
          height: round(nearest, 138dvh, 1px);
          position: relative;
          z-index: 3;
        }

        .hero-frame {
          position: fixed;
          inset: 0;
          height: 100vh;
          height: 100dvh;
          background: #000;
          overflow: hidden;
        }

        .fallback {
          position: absolute;
          inset: 0;
          background: radial-gradient(circle, white, #333 2%, #030303 25%);
        }

        /* Hero Text */
        .hero-text {
          position: absolute;
          bottom: 12%;
          left: 50%;
          transform: translateX(-50%);
          text-align: center;
          z-index: 10;
          pointer-events: auto;
        }

        .hero-tagline {
          font-family: "Cormorant Garamond", var(--font-serif);
          font-size: clamp(1.6rem, 3vw, 2.4rem);
          font-weight: 300;
          font-style: italic;
          letter-spacing: 0.05em;
          color: rgba(255, 255, 255, 0.75);
          margin: 0 0 0.2rem;
          opacity: 0;
          white-space: nowrap;
          perspective: 600px;
        }

        /* Scroll indicator: minimal pulsing line */
        .hero-scroll-line-wrap {
          display: flex;
          justify-content: center;
          margin-top: 1.5rem;
          opacity: 0;
          margin-bottom: 1.5rem;
        }

        .hero-scroll-line-track {
          width: 1px;
          height: 48px;
          background: rgba(255, 255, 255, 0.08);
          position: relative;
          overflow: hidden;
        }

        .hero-scroll-line-pulse {
          position: absolute;
          top: -20px;
          left: 0;
          width: 100%;
          height: 20px;
          background: linear-gradient(
            to bottom,
            rgba(255, 255, 255, 0),
            rgba(255, 255, 255, 0.6),
            rgba(255, 255, 255, 0)
          );
          animation: linePulse 1.4s ease-in-out infinite;
        }

        .hero[data-active="false"],
        .hero[data-active="false"] :global(*) {
          pointer-events: none !important;
        }

        .hero[data-active="false"] .hero-scroll-line-pulse {
          animation-play-state: paused;
        }

        @keyframes linePulse {
          0% {
            transform: translateY(0);
            opacity: 0;
          }
          20% {
            opacity: 1;
          }
          80% {
            opacity: 1;
          }
          100% {
            transform: translateY(68px);
            opacity: 0;
          }
        }

        /* Scroll Indicator (right side) */
        .scroll-cue {
          position: absolute;
          right: 2rem;
          top: 50%;
          transform: translateY(-50%);
          display: flex;
          flex-direction: column;
          align-items: center;
          opacity: 0;
          z-index: 10;
        }

        .scroll-cue-track {
          width: 1px;
          height: 50px;
          background: rgba(255, 255, 255, 0.1);
          position: relative;
          overflow: hidden;
        }

        .scroll-cue-line {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 16px;
          background: rgba(255, 255, 255, 0.6);
        }

        @media (max-width: 768px) {
          .hero-text {
            bottom: 16%;
          }

          .hero-tagline {
            font-size: clamp(1.2rem, 5vw, 1.6rem);
          }

          .scroll-cue {
            right: 1rem;
          }
        }
      `}</style>
    </section>
  );
};

export default Hero;
