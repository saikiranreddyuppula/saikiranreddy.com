import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

const CustomCursor = () => {
  const cursorRef = useRef<HTMLDivElement>(null);
  const followerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const cursor = cursorRef.current;
    const follower = followerRef.current;

    if (!cursor || !follower || !window.matchMedia("(pointer: fine)").matches) return;

    const dot = { duration: 0.08, ease: "power2.out" };
    const ring = { duration: 0.2, ease: "power3.out" };
    const x = gsap.quickTo(cursor, "x", dot);
    const y = gsap.quickTo(cursor, "y", dot);
    const ringX = gsap.quickTo(follower, "x", ring);
    const ringY = gsap.quickTo(follower, "y", ring);
    const move = (event: MouseEvent) => {
      x(event.clientX);
      y(event.clientY);
      ringX(event.clientX);
      ringY(event.clientY);
    };
    const hover = (event: MouseEvent) => {
      setHovered(event.target instanceof Element &&
        !!event.target.closest("a, button, .interactive"));
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseover", hover);
    return () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseover", hover);
      gsap.killTweensOf([cursor, follower]);
    };
  }, []);

  useEffect(() => {
    const cursor = cursorRef.current;
    const follower = followerRef.current;
    
    if (hovered) {
      gsap.to(cursor, { 
        scale: 0, 
        duration: 0.25,
        ease: 'power2.out',
      });
      gsap.to(follower, { 
        scale: 2.5, 
        borderColor: 'rgba(255, 255, 255, 0.8)',
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        duration: 0.35,
        ease: 'power2.out',
      });
    } else {
      gsap.to(cursor, { 
        scale: 1, 
        duration: 0.25,
        ease: 'power2.out',
      });
      gsap.to(follower, { 
        scale: 1, 
        borderColor: 'rgba(255, 255, 255, 0.3)',
        backgroundColor: 'transparent',
        duration: 0.35,
        ease: 'power2.out',
      });
    }
  }, [hovered]);

  return (
    <>
      <div ref={followerRef} className="cursor-follower" />
      <div ref={cursorRef} className="cursor-dot" />
      
      <style jsx global>{`
        @media (pointer: fine) {
          body {
            cursor: none;
          }

          a, button, .interactive {
            cursor: none;
          }
        }

        .cursor-dot {
          position: fixed;
          top: 0;
          left: 0;
          width: 6px;
          height: 6px;
          background: #fff;
          border-radius: 50%;
          pointer-events: none;
          transform: translate(-50%, -50%);
          z-index: 99999;
          mix-blend-mode: difference;
        }

        .cursor-follower {
          position: fixed;
          top: 0;
          left: 0;
          width: 32px;
          height: 32px;
          border: 1px solid rgba(255, 255, 255, 0.3);
          border-radius: 50%;
          pointer-events: none;
          transform: translate(-50%, -50%);
          z-index: 99998;
          transition: background-color 0.3s, border-color 0.3s;
        }

        @media (pointer: coarse) {
          .cursor-dot,
          .cursor-follower {
            display: none;
          }
        }
      `}</style>
    </>
  );
};

export default CustomCursor;
