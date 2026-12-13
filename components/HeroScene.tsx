import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { THREAD_LENGTH_END, THREAD_ORIGIN } from "../constants";

interface HeroSceneProps {
  scrollProgress: React.RefObject<number>;
  plunge: React.RefObject<number>;
  active: boolean;
  loading: boolean;
}

// uFlow is measured in whole repeats of fract(vStreak), not radians.
// At the mean randomized speed (0.5), a highlight takes 25 s to pass.
const FLOW_CYCLES_PER_SECOND = 0.08;

function createUniforms() {
  return {
    uTime: { value: 0 },
    uScrollProgress: { value: 0 },
    uFlow: { value: 0 },
    uSpin: { value: 0 },
    uRayScale: { value: 1 },
    uFocus: { value: 0 },
    uRayLimit: { value: count + feather },
    uTurn: { value: 0 },
    uHeight: { value: 1 },
    uThreadOrigin: { value: THREAD_ORIGIN },
    uThreadLengthEnd: { value: THREAD_LENGTH_END },
  };
}

type MaterialProps = { uniforms: ReturnType<typeof createUniforms> };

const fineCount = 132;
const accentCount = 9;
const foregroundCount = 3;
const foregroundStart = fineCount + accentCount;
const count = foregroundStart + foregroundCount;
const focusedCount = 98;
const feather = 44;
// Keep the spiral's original depth samples in both materials.
const depthSegments = 40;
const cameraClearance = 10;
const lastSegment = Math.ceil(
  (cameraClearance - THREAD_ORIGIN) * depthSegments / (THREAD_LENGTH_END - THREAD_ORIGIN),
);

function createThreads() {
  const d1 = new Float32Array(count * 4);
  const d2 = new Float32Array(count * 4);
  const start = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
  for (let i = 0; i < count; i++) {
    const isThick = i >= fineCount;
    const near = i >= foregroundStart;
    if (near) {
      // Spread the closest rays around the source. Keep one roughly vertical
      // for portrait screens, and keep all three clear of the camera axis.
      const sector = (i - foregroundStart) * 2 * Math.PI / foregroundCount;
      d1[i * 4] = start + sector + (Math.random() - 0.5) * 0.45;
      d1[i * 4 + 1] = 3.4 + Math.random() * 1.4;
    } else {
      const angle = Math.random() * Math.PI * 2;
      d1[i * 4] = angle + Math.sign(Math.sin(angle)) * Math.sin(angle * 3) ** 2 * 1.5;
      d1[i * 4 + 1] = Math.pow(Math.random(), 0.97) * 5.0 + 1.5;
    }
    d1[i * 4 + 2] = Math.random() * Math.PI * 2;
    d1[i * 4 + 3] = Math.random() * 0.8 + 0.1;

    d2[i * 4] = near
      ? 0.034 + Math.random() * 0.010
      : isThick
        ? 0.012 + Math.random() * 0.007
        : 0.0005 + Math.random() * 0.0035;
    d2[i * 4 + 1] = Math.random() * 5.0 + 3.0;
    d2[i * 4 + 2] = isThick
      ? Math.random() * 0.13 + 0.19
      : Math.random() * 0.3 + 0.05;
    // Offset the traveling light independently of the bend phase. Each
    // filament is already at a different point in its cycle on first draw.
    d2[i * 4 + 3] = Math.random();
  }
  return {
    data1: new THREE.InstancedBufferAttribute(d1, 4),
    data2: new THREE.InstancedBufferAttribute(d2, 4),
  };
}

const ThreadTunnel = ({ uniforms, meshRef, opening }: MaterialProps & {
  opening: React.RefObject<THREE.InstancedMesh | null>;
  meshRef: React.RefObject<THREE.InstancedMesh | null>;
}) => {
  const { strands, geometry } = useMemo(() => {
    const { data1, data2 } = createThreads();
    const strands = new THREE.PlaneGeometry(2, 1, 1, depthSegments);
    const geometry = new THREE.CylinderGeometry(1, 1, 1, 5, depthSegments);
    for (const geo of [strands, geometry]) {
      // Keep the segment crossing behind the camera, even at full tilt.
      const indices = geo.getIndex()!;
      const visible: number[] = [];
      const worldZ = (index: number) =>
        THREE.MathUtils.lerp(THREAD_ORIGIN, THREAD_LENGTH_END, geo.attributes.position.getY(index) + 0.5);
      for (let i = 0; i < indices.count; i += 3) {
        const a = indices.getX(i), b = indices.getX(i + 1), c = indices.getX(i + 2);
        if (Math.min(worldZ(a), worldZ(b), worldZ(c)) < cameraClearance) visible.push(a, b, c);
      }
      geo.setIndex(visible);
      geo.setAttribute("aData1", data1);
      geo.setAttribute("aData2", data2);
    }
    return { strands, geometry };
  }, []);

  const vertexShader = useMemo(
    () => /* glsl */ `
    attribute vec4 aData1;
    attribute vec4 aData2;

    varying float vStreak;
    varying float vDepth;
    varying float vBrightness;

    uniform float uTime;
    uniform float uScrollProgress;
    uniform float uFlow;
    uniform float uSpin;
    uniform float uRayScale;
    uniform float uFocus;
    uniform float uRayLimit;
    uniform float uHeight;
    uniform float uThreadOrigin;
    uniform float uThreadLengthEnd;

    vec3 pointOnRay(float worldZ) {
        float angle = aData1.x;
        float radius = aData1.y;
        float phase = aData1.z;
        float rawTaper = smoothstep(uThreadOrigin, -5.0, worldZ);
        float taper = pow(rawTaper, 1.5);

        // Vortex: on scroll the threads wind into a turning spiral around the light
        float sp = uScrollProgress * uScrollProgress;
        angle += sp * (1.0 - rawTaper) * 4.0 + uSpin;
        // Vary the inner turn slightly using each ray's own stable phase.
        angle += (phase - 3.14159) * 0.075 * uFocus * (1.0 - rawTaper);

        float waveTaper = taper * taper;
        float waveTime = uTime * 0.06;
        float wave1 = sin(worldZ * 0.1 - waveTime * 0.3 + phase) * 1.5 * waveTaper;
        float wave2 = cos(worldZ * 0.15 - waveTime * 0.2 + phase * 2.0) * 1.5 * waveTaper;

        float currentRadius = radius * taper;
        float xOffset = cos(angle) * currentRadius + wave1;
        float yOffset = sin(angle) * currentRadius + wave2;

        // Advance only the outer length, keeping the shared source fixed.
        if (gl_InstanceID >= ${foregroundStart}) {
            float approach = smoothstep(0.0, 0.40 + 0.15 * aData1.w, uScrollProgress);
            float depth = (1.4 + 3.8 * approach) * (1.0 - smoothstep(0.55, 1.0, uScrollProgress));
            worldZ += depth * taper;
        }
        return vec3(xOffset, yOffset, worldZ);
    }

    float openingDepth(float y) {
        // Lay the opening along five straight runs. Group the spare spiral
        // vertices at the four bends, with stable offsets unique to each ray.
        float i = round(y * ${depthSegments.toFixed(1)});
        float joint = i <= 2.0 ? 0.0
                    : i <= 6.0 ? 4.5 + aData1.z / 6.2831853
                    : i <= 8.0 ? 7.0 + aData2.w
                    : i <= 10.0 ? 9.0 + aData1.w
                    : i <= 12.0 ? 11.0 + (aData2.y - 3.0) / 5.0
                    : ${lastSegment.toFixed(1)};
        // Unfold both meshes together as the camera enters the spiral.
        return mix(joint / ${depthSegments.toFixed(1)}, y, smoothstep(0.38, 0.72, uScrollProgress));
    }

    void main() {
        float phase = aData1.z;
        float speed = aData1.w;
        float streakLength = aData2.y;
        float normalizedY = position.y + 0.5;
        if (uScrollProgress < 0.72) normalizedY = openingDepth(normalizedY);
        float worldZ = mix(uThreadOrigin, uThreadLengthEnd, normalizedY);
        vec3 point = pointOnRay(worldZ);
        vec4 center = modelViewMatrix * vec4(point, 1.0);
        float width = aData2.x;
        if (gl_InstanceID >= ${fineCount}) {
            // Keep the wider rays from flaring as they approach the eye.
            // Ease back to fine lines before entering the zoom.
            float limit = max(-center.z * 0.012 / projectionMatrix[1][1], 0.0001);
            float ratio = width / limit;
            width *= inversesqrt(1.0 + ratio * ratio);
            width = mix(width, 0.004, smoothstep(0.46, 0.88, uScrollProgress));
        }
        #ifdef OPENING
        // Project a solid strip perpendicular to the reflected path.
        vec3 tangent = mat3(modelViewMatrix) * (pointOnRay(worldZ + 0.02) - point);
        vec2 normal = cross(center.xyz, tangent).xy;
        normal /= max(length(normal), 0.000001);
        float pixel = max(-2.0 * center.z / (projectionMatrix[1][1] * uHeight), 0.00001);
        // Rasterize a thin ray over at least 0.9 pixels and compensate
        // its brightness for coverage. The mesh edge supplies antialiasing.
        float footprint = max(width, pixel * 0.45);
        center.xy += normal * position.x * footprint;
        float coverage = pow(width / footprint, 0.8);
        #else
        float thickness = width * uRayScale;
        vec3 offset = vec3(position.x, position.z, 0.0) * thickness;
        center.xyz += mat3(modelViewMatrix) * offset;
        float coverage = 1.0;
        #endif
        vStreak = normalizedY * streakLength - uFlow * speed + aData2.w;
        // Stagger where each thread emerges from the vanishing point.
        vDepth = normalizedY / mix(0.025, 0.075, phase / 6.2831853);
        float weight = smoothstep(0.0, ${feather.toFixed(1)}, uRayLimit - float(gl_InstanceID));
        vBrightness = aData2.z * (1.0 + uScrollProgress * 2.0) * weight * coverage;

        gl_Position = projectionMatrix * center;
    }
  `,
    [],
  );

  const fragmentShader = useMemo(
    () => /* glsl */ `
    varying float vStreak;
    varying float vDepth;
    varying float vBrightness;
    uniform float uTurn;
    uniform float uScrollProgress;

    void main() {
        #ifdef OPENING
        float flow = 0.5 + 0.5 * cos(6.2831853 * vStreak);
        float strength = 0.18 + 1.3 * flow * flow;
        float weight = 1.0 - uTurn;
        #else
        float phase = fract(vStreak + 0.72);
        float distanceToPeak = max(1.0 - phase / 0.72, (phase - 0.72) / 0.28);
        float strand = 0.09 + 0.28 * (1.0 - smoothstep(0.0, 1.0, distanceToPeak));
        float spark = 2.35 * (1.0 - smoothstep(0.0, 0.24, distanceToPeak));
        float strength = strand + spark;
        float weight = uTurn;
        #endif
        float alpha = strength * smoothstep(0.0, 1.0, vDepth) * vBrightness;
        // Compress the brightest peaks before the two materials add up.
        // Restore the original highlights by the start of the zoom.
        float excess = max(alpha - 0.52, 0.0);
        alpha -= (1.0 - smoothstep(0.8, 1.0, uScrollProgress)) * excess * excess / (0.30 + excess);
        gl_FragColor = vec4(vec3(1.0), alpha * weight);
    }
  `,
    [],
  );

  return (
    <>
      <instancedMesh ref={opening} args={[strands, undefined, count]} frustumCulled={false}>
        <shaderMaterial
          transparent
          defines={{ OPENING: 1 }}
          side={THREE.DoubleSide}
          forceSinglePass
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={uniforms}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
        />
      </instancedMesh>
      <instancedMesh
        ref={meshRef}
        args={[geometry, undefined, count]}
        frustumCulled={false}
      >
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={uniforms}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
        />
      </instancedMesh>
    </>
  );
};

const BackgroundWeb = ({ uniforms }: MaterialProps) => {
  return (
    <mesh position={[0, 0, -40]} scale={100}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={
          /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `
        }
        fragmentShader={
          /* glsl */ `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uRayScale;
          uniform float uFocus;

          float hash11(float p) { return fract(sin(p * 78.233) * 43758.5453); }
          
          void main() {
            vec2 uv = vUv * 2.0 - 1.0;
            uv.x *= 1.5;
            
            if (dot(uv, uv) >= 1.0) discard;
            float web = 0.0;
            float t = uTime * 0.5;
            
            for(float i = 0.0; i < 35.0; i++) {
              float ang = hash11(i * 1.34) * 3.14159;
              vec2 n = vec2(cos(ang), sin(ang));
              float d = abs(dot(uv, n));
              
              float thick = mix(0.0005, 0.003, hash11(i * 3.11)) * uRayScale;
              
              // The smoothstep below is identically zero outside this strip.
              if (d >= thick) continue;
              float along = dot(uv, vec2(-n.y, n.x));
              float dash = sin(along * mix(2.0, 8.0, hash11(i)) + t * mix(0.5, 3.0, hash11(i*1.9)));
              float dashMask = smoothstep(-0.2, 0.5, dash);
              
              float lineEnergy = smoothstep(thick, thick * 0.1, d) * dashMask;
              lineEnergy *= mix(0.02, 0.15, hash11(i * 4.2)); 
              
              web += lineEnergy;
            }
            
            float vignette = smoothstep(1.0, 0.1, length(uv));
            web *= vignette * (1.0 - 0.8 * uFocus);
            
            gl_FragColor = vec4(vec3(1.0), web);
          }
        `
        }
      />
    </mesh>
  );
};

const CenterGlow = ({ uniforms }: MaterialProps) => {
  return (
    <mesh position={[0, 0, -38]}>
      <planeGeometry args={[9, 9]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={
          /* glsl */ `
          varying vec2 vUv;
          uniform float uRayScale;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position * uRayScale * uRayScale, 1.0);
          }
        `
        }
        fragmentShader={
          /* glsl */ `
          varying vec2 vUv;
          uniform float uTime;
          uniform float uScrollProgress;
          void main() {
            vec2 p = (vUv - 0.5) * 7.5;
            float r2 = dot(p, p);
            float pulse = 1.0 + sin(uTime * 0.5) * 0.05;
            float glow = (0.85 * exp(-110.0 * r2) + 0.12 * exp(-12.0 * r2)) * pulse;
            // Local falloff recedes before the turn. The zoom keeps its pinpoint.
            float source = 1.0 - smoothstep(0.12, 0.87, uScrollProgress);
            float r = sqrt(r2);
            glow += source * 0.72 * exp(-1.38 * r) * (1.0 - smoothstep(2.6, 3.75, r)) * pulse;
            gl_FragColor = vec4(vec3(1.0), glow);
          }
        `
        }
      />
    </mesh>
  );
};

const Tunnel = ({ scrollProgress, plunge, active, loading }: HeroSceneProps) => {
  // All three materials share a stable clock and uniform objects. A re-render
  // must not replace the references Three cached when linking its programs.
  const [uniforms] = useState(createUniforms);
  const clock = useRef(uniforms);
  const threads = useRef<THREE.InstancedMesh>(null);
  const opening = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);
  const resume = useRef(true);
  useEffect(() => {
    const restart = () => {
      resume.current = true;
      if (active && !document.hidden) invalidate();
    };
    restart();
    document.addEventListener("visibilitychange", restart);
    return () => document.removeEventListener("visibilitychange", restart);
  }, [active, invalidate]);

  const mouseRef = useRef({ x: 0, y: 0 });
  const smoothRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const orientationZero = { beta: 0, gamma: 0 };
    let hasOrientationZero = false;
    let orientationEnabled = false;

    const updateInput = (x: number, y: number) => {
      mouseRef.current.x = THREE.MathUtils.clamp(x, -1, 1);
      mouseRef.current.y = THREE.MathUtils.clamp(y, -1, 1);
    };

    const handleMouseMove = (e: MouseEvent) => {
      updateInput(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1,
      );
    };

    const handleTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      updateInput(
        (touch.clientX / window.innerWidth) * 2 - 1,
        -(touch.clientY / window.innerHeight) * 2 + 1,
      );
    };

    const handleDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;

      if (!hasOrientationZero) {
        orientationZero.beta = e.beta;
        orientationZero.gamma = e.gamma;
        hasOrientationZero = true;
      }

      // Map phone tilt deltas to the same [-1, 1] range as mouse movement.
      const normalizedX = THREE.MathUtils.clamp(
        (e.gamma - orientationZero.gamma) / 30,
        -1,
        1,
      );
      const normalizedY = THREE.MathUtils.clamp(
        -(e.beta - orientationZero.beta) / 30,
        -1,
        1,
      );

      updateInput(normalizedX, normalizedY);
    };

    const enableOrientation = () => {
      if (orientationEnabled) return;
      orientationEnabled = true;
      window.addEventListener("deviceorientation", handleDeviceOrientation, true);
    };

    const requestOrientationPermission = async () => {
      const OrientationEvent = (
        window as typeof window & {
          DeviceOrientationEvent?: {
            requestPermission?: () => Promise<"granted" | "denied">;
          };
        }
      ).DeviceOrientationEvent;

      if (typeof OrientationEvent?.requestPermission === "function") {
        try {
          const result = await OrientationEvent.requestPermission();
          if (result === "granted") enableOrientation();
        } catch {
          // Permission rejected or unavailable; touch controls still work.
        }
        return;
      }

      enableOrientation();
    };

    const handleFirstTouch = () => {
      void requestOrientationPermission();
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchstart", handleFirstTouch, { passive: true });
    void requestOrientationPermission();

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchstart", handleFirstTouch);
      window.removeEventListener(
        "deviceorientation",
        handleDeviceOrientation,
        true,
      );
    };
  }, []);

  // Take over rendering so the opaque loader can hide the canvas without
  // changing initial camera timing or drawing the tunnel underneath it.
  useFrame(({ gl, scene, camera }, delta) => {
    if (!active || document.hidden) return;
    invalidate();
    // Discard time spent suspended instead of fast-forwarding on resume.
    const dt = resume.current ? 0 : THREE.MathUtils.clamp(delta, 0, 0.1);
    resume.current = false;
    const p = THREE.MathUtils.clamp(scrollProgress.current, 0, 1);
    const easedP = p * p;
    const u = clock.current;
    // Both meshes use the same path and clock. Only draw both during the
    // short blend into the original spiral, well before the camera zooms.
    u.uTurn.value = THREE.MathUtils.smoothstep(p, 0.46, 0.72);
    if (opening.current) opening.current.visible = u.uTurn.value < 1;
    if (threads.current) threads.current.visible = u.uTurn.value > 0;
    u.uHeight.value = gl.domElement.height;
    u.uScrollProgress.value = p;
    u.uTime.value += dt;
    u.uFlow.value += dt * FLOW_CYCLES_PER_SECOND * (1 + easedP * 2);
    u.uSpin.value += dt * easedP * 0.05;
    const t = u.uTime.value;

    // Preserve the original 60 Hz easing at other display refresh rates.
    const ease = 1 - Math.pow(0.98, 60 * dt);
    smoothRef.current.x += (mouseRef.current.x - smoothRef.current.x) * ease;
    smoothRef.current.y += (mouseRef.current.y - smoothRef.current.y) * ease;

    const parallaxStrength = 1 - easedP;
    camera.position.x = smoothRef.current.x * 0.6 * parallaxStrength;
    camera.position.y = smoothRef.current.y * 0.6 * parallaxStrength;

    const idleZ = 8 - 4 * (1 - Math.exp(-t * 0.04));
    // Dolly into the converging threads, tightening the lens as we go.
    // Drive both from distance scrolled so reversing retraces the same path.
    const dive = plunge.current;
    // Only thin the final zoom. Feather each thread out before removing
    // its draw work. Keep the full opening set for reduced motion.
    const focus = THREE.MathUtils.smoothstep(dive, 0, 0.69);
    const limit = THREE.MathUtils.lerp(count + feather, focusedCount, focus);
    u.uFocus.value = focus;
    u.uRayLimit.value = limit;
    if (threads.current) threads.current.count = Math.min(count, Math.ceil(limit));

    const push = dive * (0.52 + 0.48 * dive);
    const travel = 21 * push;
    camera.position.z = THREE.MathUtils.lerp(idleZ, -5, easedP) - travel;

    const cam = camera as THREE.PerspectiveCamera;
    const fov = THREE.MathUtils.lerp(45, 80, easedP);
    const zoom = 1 + 3.5 * push * push;
    // Counter lens magnification at the light. The core stays pinpoint,
    // while each filament grows by only the square root of the zoom.
    const focalDistance = -5 - THREAD_ORIGIN;
    u.uRayScale.value = Math.sqrt((focalDistance - travel) / (focalDistance * zoom));
    if (cam.fov !== fov || cam.zoom !== zoom) {
      cam.zoom = zoom;
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    const lookAtZ = THREE.MathUtils.lerp(-20, -38, easedP);
    camera.lookAt(0, 0, lookAtZ);
    if (!loading) gl.render(scene, camera);
  }, 1);

  return (
    <>
      <BackgroundWeb uniforms={uniforms} />
      <ThreadTunnel uniforms={uniforms} meshRef={threads} opening={opening} />
      <CenterGlow uniforms={uniforms} />
    </>
  );
};

const HeroScene = ({ scrollProgress, plunge, active, loading }: HeroSceneProps) => {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 1 }}>
      <Canvas
        frameloop="demand"
        camera={{ position: [0, 0, 8], fov: 45 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
      >
        <color attach="background" args={["#030303"]} />
        <fog attach="fog" args={["#030303", 20, 60]} />
        <Tunnel plunge={plunge} active={active} loading={loading} scrollProgress={scrollProgress} />
      </Canvas>
    </div>
  );
};

export default HeroScene;
