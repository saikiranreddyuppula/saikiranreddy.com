import { ReactLenis, useLenis, type LenisRef } from "lenis/react";
import { useEffect, useRef, useLayoutEffect, useMemo } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";
import {
  SCROLL_STEP,
  SCROLL_COOLDOWN,
  SCROLL_LERP,
  SCROLL_DURATION,
} from "../constants";

gsap.registerPlugin(ScrollTrigger);

interface SmoothScrollProps {
  children: React.ReactNode;
  loading: boolean;
}

// Component to handle ScrollTrigger updates
const ScrollTriggerUpdater = () => {
  useLenis(() => {
    ScrollTrigger.update();
  });

  return null;
};

const SmoothScroll: React.FC<SmoothScrollProps> = ({ children, loading }) => {
  const lenisRef = useRef<LenisRef>(null);
  const lastScrollTimeRef = useRef(0);

  useLayoutEffect(() => {
    // Sync GSAP ticker with Lenis
    const update = (time: number) => {
      lenisRef.current?.lenis?.raf(time * 1000);
    };

    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(update);
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    const lenis = lenisRef.current?.lenis;
    ScrollTrigger.refresh();
    lenis?.resize();

    // Restore deep links after the loader releases the viewport lock.
    const restoreAnchor = () => {
      const hash = window.location.hash.slice(1);
      const section = document.getElementById(hash === "industries" ? "about" : hash);
      if (section?.matches("main > section, #hero")) {
        lenis?.scrollTo(hash === "hero" ? 0 : section, { immediate: true });
      }
    };
    restoreAnchor();
    window.addEventListener("hashchange", restoreAnchor);
    return () => window.removeEventListener("hashchange", restoreAnchor);
  }, [loading]);

  // Leave keyboard navigation, pinch zoom and touch momentum to the browser.
  // Lenis options with virtualScroll callback that intercepts and normalizes
  // wheel events. Returning false from this function prevents Lenis from
  // processing the scroll, so we handle it ourselves with a fixed delta.
  const lenisOptions = useMemo(
    () => ({
      lerp: SCROLL_LERP,
      duration: SCROLL_DURATION,
      smoothWheel: true,
      syncTouch: false,
      autoRaf: false,
      virtualScroll: (data: {
        deltaX: number;
        deltaY: number;
        event: WheelEvent | TouchEvent;
      }) => {
        const { event, deltaY } = data;

        if (event.ctrlKey || !event.type.includes("wheel")) return true;

        // Prevent native browser scroll
        if (event.cancelable) event.preventDefault();

        // Throttle: skip if within cooldown window
        const now = Date.now();
        if (now - lastScrollTimeRef.current < SCROLL_COOLDOWN) return false;
        lastScrollTimeRef.current = now;

        const direction = Math.sign(deltaY);
        if (direction === 0) return false;

        // Scroll by fixed amount instead of raw delta
        const lenis = lenisRef.current?.lenis;
        if (lenis) {
          lenis.scrollTo(lenis.targetScroll + direction * SCROLL_STEP, {
            programmatic: false,
            lerp: SCROLL_LERP,
            duration: SCROLL_DURATION,
          });
        }

        return false; // Block Lenis default wheel handling
      },
    }),
    []
  );

  return (
    <ReactLenis ref={lenisRef} root options={lenisOptions}>
      <ScrollTriggerUpdater />
      {children}
    </ReactLenis>
  );
};

export default SmoothScroll;
