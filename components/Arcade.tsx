import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { View } from "./Engineering";

// Cross sections of a vaulted walkway. The crown turns as the walkway
// recedes, while the two feet of each arch stay planted on the floor.
function buildVault() {
  const positions: number[] = [];
  const tones: number[] = [];
  const indices: number[] = [];
  const steps = 96;
  for (let i = 0; i < 46; i++) {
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
    float depth = max(0.0, -vPosition.z);
    float distanceFade = smoothstep(2.0, 30.0, depth);
    float haze = smoothstep(15.0, 55.0, depth);
    float y = abs(vPosition.y);
    float occlusion = mix(0.16, 1.0, smoothstep(0.0, 5.0, y));
    float shade = mix(vTone * occlusion * (0.38 + distanceFade * 0.8), 1.0, haze);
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
  const current = useRef({ x: 0, y: 0, travel: -0.45 });
  useFrame(({ camera, size }, dt) => {
    const target = view.current;
    const position = current.current;
    const easing = 1 - Math.exp(-Math.min(dt, 0.05) * 4.5);
    let moving = false;
    for (const key of ["x", "y", "travel"] as const) {
      const delta = target[key] - position[key];
      position[key] += delta * easing;
      if (Math.abs(delta) > 0.001) moving = true;
    }
    if (target.visible && moving) invalidate();
    const cam = camera as THREE.PerspectiveCamera;
    const portrait = size.width < 760 && size.width <= size.height;
    cam.position.set(
      0.6 + position.x * 1.05,
      2.25 + position.y * 0.52,
      -position.travel * 3.4,
    );
    cam.setViewOffset(size.width, size.height,
      size.width * (portrait ? -0.09 : -0.22),
      size.height * (portrait ? 0.22 : -0.09),
      size.width, size.height);
  });

  return (
    <group>
      {/* The opening looks onto the ridges in the next chapter. */}
      <mesh position={[0, 6, -57]}>
        <planeGeometry args={[20, 12]} />
        <shaderMaterial
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            varying vec2 vUv;
            float ridge(float x) {
              return sin(x) * 0.09 + sin(x * 3.7) * 0.025
                + sin(x * 8.1) * 0.012 + sin(x * 23.7) * 0.006;
            }
            void main() {
              float sky = 0.98 - vUv.y * 0.32;
              for (int i = 0; i < 3; i++) {
                float layer = float(i);
                float top = 0.32 - layer * 0.11 + ridge(vUv.x * 15.0 + layer * 9.0);
                sky -= (1.0 - smoothstep(top - 0.006, top, vUv.y)) * 0.18;
              }
              float mist = exp(-6.0 * length(vUv - vec2(0.5, 0.20)));
              gl_FragColor = vec4(vec3(sky + 0.44 * mist), 1.0);
            }
          `}
        />
      </mesh>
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
              float depth = -floorPoint.y;
              float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
              float streak = exp(-abs(floorPoint.x) * 0.57);
              float light = smoothstep(2.0, 42.0, depth) * (0.17 + streak * 0.52);
              light += 0.06 * streak * smoothstep(4.0, 14.0, depth);
              float joints = smoothstep(0.0, 0.03, fract(depth / 2.24));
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
      camera={{ fov: 66, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      onCreated={({ invalidate }) => onReady(invalidate)}
    >
      <Vault view={view} />
    </Canvas>
  );
}
