import React, { useEffect, useRef } from "react";
import * as THREE from "three";

const Loader = ({
  text = "SAI KIRAN REDDY",
  delay = 0.055,
  duration = 0.35,
  audioStartTime = 0,
  audioEndTime = undefined,
  onFinish,
  onReady,
}: {
  text?: string;
  delay?: number;
  duration?: number;
  audioStartTime?: number;
  audioEndTime?: number;
  onFinish?: () => void;
  onReady?: () => void;
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const initializedRef = useRef(false);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  type LetterObj = {
    mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    delay: number;
    duration: number;
    startTime: number | null;
    finished: boolean;
  };

  const lettersRef = useRef<LetterObj[]>([]);
  const animationRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const zoomState = useRef({
    animating: false,
    startTime: 0,
    duration: 1000,
  });

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const zoom = zoomState.current;

    // Audio Setup
    const setupAudio = async () => {
      try {
        audioRef.current = new Audio("/reveal.mp3");
        audioRef.current.volume = 0.35;
        if (audioStartTime > 0) audioRef.current.currentTime = audioStartTime;
        await audioRef.current.play();
      } catch (e) {
        // Audio failed silently
      }
    };
    setupAudio();

    let endTimeInterval: NodeJS.Timeout | null = null;
    if (audioEndTime !== undefined) {
      endTimeInterval = setInterval(() => {
        if (
          audioRef.current &&
          !audioRef.current.paused &&
          audioRef.current.currentTime >= audioEndTime
        ) {
          audioRef.current.pause();
          if (endTimeInterval) clearInterval(endTimeInterval);
        }
      }, 100);
    }

    let handleResize: (() => void) | undefined;
    const textures = new Map<string, THREE.CanvasTexture>();
    const geometry = new THREE.PlaneGeometry(4.5, 4.5);

    try {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x000000);

      const baseFov = 75;
      const camera = new THREE.PerspectiveCamera(
        baseFov,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
      );
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setClearColor(0x000000, 1);
      rendererRef.current = renderer;
      onReady?.();

      if (mountRef.current) {
        mountRef.current.appendChild(renderer.domElement);
      }

      const letterSpacing = 3.2;
      const totalWidth = (text.length - 1) * letterSpacing;
      const startX = -totalWidth / 2;

      const textWidth = totalWidth + 4.5;
      const calcCameraZ = () => {
        const aspect = window.innerWidth / window.innerHeight;
        const vertHalfFov = (baseFov / 2) * Math.PI / 180;
        const horzHalfFov = Math.atan(Math.tan(vertHalfFov) * aspect);
        return Math.max(50, (textWidth / 2 + 2) / Math.tan(horzHalfFov));
      };

      let initialZ = calcCameraZ();
      camera.position.z = initialZ;

      lettersRef.current = [];

      for (let i = 0; i < text.length; i++) {
        const letter = text[i];
        // Keep the original index for spacing and stagger, including word gaps.
        if (letter === " ") continue;
        let texture = textures.get(letter);
        if (!texture) {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 512;
          const context = canvas.getContext("2d");
          if (context) {
            context.fillStyle = "#ffffff";
            context.font = "bold 280px -apple-system, BlinkMacSystemFont, sans-serif";
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText(letter, canvas.width / 2, canvas.height / 2);
          }
          texture = new THREE.CanvasTexture(canvas);
          textures.set(letter, texture);
        }

        const material = new THREE.MeshBasicMaterial({
          map: texture,
          side: THREE.DoubleSide,
          forceSinglePass: true, // A flat glyph has no overlapping faces.
          transparent: true,
          opacity: 0,
        });

        const mesh = new THREE.Mesh(geometry, material);
        mesh.visible = false;
        mesh.position.x = startX + i * letterSpacing;
        mesh.rotation.y = Math.PI / 2;

        lettersRef.current.push({
          mesh,
          delay: i * delay,
          duration,
          startTime: null,
          finished: false,
        });

        scene.add(mesh);
      }

      // Animation Loop
      const animate = (time: number) => {
        if (zoom.animating) {
          const elapsed = time - zoom.startTime;
          const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
          const progress = Math.min(elapsed / zoom.duration, 1);
          const easedProgress = easeOutExpo(progress);

          if (lettersRef.current[0]) {
            const firstLetter = lettersRef.current[0];
            camera.position.x = firstLetter.mesh.position.x * easedProgress;
            camera.position.z = initialZ - (initialZ - 0.1) * easedProgress;
            camera.fov = baseFov - (baseFov - 1) * easedProgress;
            camera.updateProjectionMatrix();
          }

          renderer.render(scene, camera);

          if (progress >= 1) {
            if (onFinishRef.current && !finishedRef.current) {
              finishedRef.current = true;
              onFinishRef.current();
            }
            return;
          }
          animationRef.current = requestAnimationFrame(animate);
          return;
        }

        let allFinished = true;
        lettersRef.current.forEach((letterObj) => {
          if (letterObj.finished) return;
          if (letterObj.startTime === null)
            letterObj.startTime = time + letterObj.delay * 1000;

          if (letterObj.startTime !== null && time >= letterObj.startTime) {
            const elapsed = time - letterObj.startTime;
            const progress = Math.min(elapsed / (letterObj.duration * 1000), 1);
            
            // Smooth easing
            const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
            const easedProgress = easeOutCubic(progress);

            letterObj.mesh.visible = true;
            letterObj.mesh.rotation.y = (Math.PI / 2) * (1 - easedProgress);
            letterObj.mesh.material.opacity = easedProgress;

            if (progress >= 1) letterObj.finished = true;
            else allFinished = false;
          } else {
            allFinished = false;
          }
        });

        renderer.render(scene, camera);

        if (allFinished && !zoom.animating) {
          zoom.animating = true;
          zoom.startTime = time;
        }

        animationRef.current = requestAnimationFrame(animate);
      };

      animationRef.current = requestAnimationFrame(animate);

      handleResize = () => {
        if (cameraRef.current && rendererRef.current) {
          cameraRef.current.aspect = window.innerWidth / window.innerHeight;
          cameraRef.current.updateProjectionMatrix();
          rendererRef.current.setSize(window.innerWidth, window.innerHeight);
          if (!zoom.animating) {
            initialZ = calcCameraZ();
            cameraRef.current.position.z = initialZ;
          }
        }
      };
      window.addEventListener("resize", handleResize);
    } catch (e) {
      // Some automated/headless browsers cannot create a WebGL context.
      // In that case, skip the intro instead of surfacing a runtime overlay.
      if (onFinishRef.current && !finishedRef.current) {
        finishedRef.current = true;
        onFinishRef.current();
      }
    }

    return () => {
      if (handleResize) window.removeEventListener("resize", handleResize);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (endTimeInterval) clearInterval(endTimeInterval);
      lettersRef.current.forEach(({ mesh }) => mesh.material.dispose());
      lettersRef.current = [];
      textures.forEach((texture) => texture.dispose());
      geometry.dispose();
      rendererRef.current?.dispose();
      rendererRef.current?.domElement.remove();
      rendererRef.current = null;
      initializedRef.current = false;
      zoom.animating = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="loader-container">
      <div ref={mountRef} className="loader-canvas" />

      <style jsx>{`
        .loader-container {
          position: relative;
          width: 100%;
          height: 100%;
          background: #000;
        }

        .loader-canvas {
          width: 100%;
          height: 100%;
        }
      `}</style>
    </div>
  );
};

export default Loader;
