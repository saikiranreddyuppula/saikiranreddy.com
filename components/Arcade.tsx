import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { COPY_EXIT, JOURNEY_REVEAL } from "../constants";
import type { View } from "./Engineering";

// Cross sections of a vaulted walkway. The crown turns as the walkway
// recedes, while the two feet of each arch stay planted on the floor.
function buildVault() {
  const positions: number[] = [];
  const tones: number[] = [];
  const indices: number[] = [];
  const steps = 96;
  for (let i = 0; i < 45; i++) {
    const depth = 4.5 + i * 1.12;
    const turn = depth * 0.133;
    let row = positions.length / 3;
    for (let j = 0; j <= steps; j++) {
      const angle = Math.PI * j / steps;
      const x = Math.cos(angle);
      const height = Math.sin(angle);
      const sweep = Math.sin(turn) * height;
      const width = 4.3 + Math.cos(turn) * 0.8;
      const light = 0.5 + 0.5 * Math.sin(angle * 2 + turn - 1);
      const point = (radius: number, offset: number, brightness: number) => {
        positions.push(
          (width + radius) * x + 4.5 * sweep,
          (9.6 + radius + 1.8 * Math.cos(turn)) * height,
          -depth + offset + 1.9 * height * x,
        );
        tones.push(brightness);
      };
      // Broad dark front, bevel, inner reveal, lit back edge and outer face.
      point(1.5, 0.38, 0.005);
      point(0.08, 0.38, 0.038 + 0.06 * light);
      point(0, 0.3, 0.12 + 0.23 * light);
      point(0, -0.33, 0.29 + 0.56 * light);
      point(0.045, -0.38, 0.84 + 0.16 * light);
      point(1.5, -0.38, 0.015);
      if (j < steps) {
        for (let k = row; k < row + 5; k++) {
          indices.push(k, k + 6, k + 1, k + 6, k + 7, k + 1);
        }
      }
      row += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("tone", new THREE.Float32BufferAttribute(tones, 1));
  geometry.setIndex(indices);
  return geometry;
}

const vertexShader = `
  attribute float tone;
  varying float vTone;
  varying vec3 vPosition;
  void main() {
    vTone = tone;
    vPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPosition, 1.0);
  }
`;

const fragmentShader = `
  varying float vTone;
  varying vec3 vPosition;
  void main() {
    float depth = max(0.0, cameraPosition.z - vPosition.z);
    float distanceFade = smoothstep(2.0, 30.0, depth);
    float haze = smoothstep(12.0, 32.0, depth);
    float y = abs(vPosition.y);
    float occlusion = mix(0.16, 1.0, smoothstep(0.0, 5.0, y));
    float shade = mix(vTone * occlusion * (0.52 + distanceFade * 0.95), 0.002, haze);
    float fleck = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
    shade += (fleck - 0.5) * 0.026;
    if (vPosition.y < 0.0) {
      shade *= 0.38 * exp(-y * 0.4);
    }
    gl_FragColor = vec4(vec3(shade), 1.0);
  }
`;

function Vault({ view }: { view: View }) {
  const geometry = useMemo(() => buildVault(), []);
  const invalidate = useThree(state => state.invalidate);
  const current = useRef({ x: 0, y: 0, entry: -0.45 });
  useFrame(({ camera, size }, dt) => {
    const target = view.current;
    const position = current.current;
    const easing = target.reduced ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 4.5);
    position.entry += (0.3 - position.entry) * easing;
    position.x += (target.x - position.x) * easing;
    position.y += (target.y - position.y) * easing;
    const moving = Math.max(Math.abs(target.x - position.x),
      Math.abs(target.y - position.y), Math.abs(0.3 - position.entry)) > 0.001;
    if (target.visible && moving) invalidate();

    // Move through the ribs rather than scaling an image of them. Follow
    // the open space at eye height as the crown curves above it.
    const cam = camera as THREE.PerspectiveCamera;
    const portrait = size.width < 760 && size.width <= size.height;
    const progress = target.zoom;
    const p = Math.max(0, (progress - COPY_EXIT) / (1 - COPY_EXIT));
    // Give the camera an initial velocity while the text recedes. Taper
    // this contribution to zero, including its slope, before the reveal.
    const lead = progress * Math.max(0, 1 - progress / JOURNEY_REVEAL) ** 2;
    const aim = THREE.MathUtils.smoothstep(p, 0, 0.56) + 0.4 * lead;
    const approach = THREE.MathUtils.smoothstep(p, 0, 1) + 0.18 * lead;
    const depth = THREE.MathUtils.lerp(position.entry * 3.4, 20, approach);
    cam.position.set(
      THREE.MathUtils.lerp(0.6 + position.x * 0.75, 1.18 * Math.sin((depth + 7) * 0.133), aim),
      THREE.MathUtils.lerp(2.25 + position.y * 0.42, 2.85, aim),
      -depth,
    );
    cam.zoom = 1 + 0.68 * approach;
    cam.setViewOffset(size.width, size.height,
      size.width * (portrait ? -0.06 : -0.22) * (1 - aim),
      size.height * (portrait ? 0.22 : -0.09) * (1 - aim),
      size.width, size.height);
  });

  return (
    <group>
      {/* Shallow pool of light along the polished floor between the ribs. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -30]}>
        <planeGeometry args={[16, 60]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader={`
            varying vec2 floorPoint;
            void main(){
              vec4 world = modelMatrix * vec4(position, 1.0);
              floorPoint = world.xz;
              gl_Position = projectionMatrix * viewMatrix * world;
            }
          `}
          fragmentShader={`
            varying vec2 floorPoint;
            void main(){
              float depth = cameraPosition.z - floorPoint.y;
              float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
              float streak = exp(-abs(floorPoint.x - sin(depth * 0.18)) * 0.75);
              float light = smoothstep(2.0, 16.0, depth) * (0.025 + streak * 0.09);
              light += 0.075 * streak * exp(-abs(depth - 10.0) * 0.3);
              light *= 1.0 - smoothstep(14.0, 36.0, depth);
              float joints = smoothstep(0.0, 0.03, fract(-floorPoint.y / 2.24));
              float shade = light * (0.84 + 0.16 * joints) + 0.07 * (grain - 0.5);
              gl_FragColor = vec4(vec3(shade), (1.0 - smoothstep(2.7, 5.5, abs(floorPoint.x))) * 0.9);
            }
          `}
        />
      </mesh>
      {[1, -1].map(side => (
        <mesh key={side} geometry={geometry} scale={[1, side, 1]}>
          <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

export default function Arcade({ view, onReady }: {
  view: View;
  onReady: (draw: () => void) => void;
}) {
  return (
    <Canvas
      frameloop="demand"
      // Size the pinned backdrop immediately, even during a fast scroll.
      resize={{ scroll: false, debounce: 0 }}
      camera={{ fov: 66, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      onCreated={({ invalidate }) => onReady(invalidate)}
    >
      <Vault view={view} />
    </Canvas>
  );
}
