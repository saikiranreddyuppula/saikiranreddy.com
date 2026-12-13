import React, { useRef, useEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
// Simplex noise implementation for terrain generation
class SimplexNoise {
  private grad3: number[][];
  private perm: number[];
  private permMod12: number[];

  constructor(seed = 42) {
    this.grad3 = [
      [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
      [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
      [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]
    ];
    
    // Generate permutation table with seed
    const p: number[] = [];
    for (let i = 0; i < 256; i++) {
      p[i] = i;
    }
    
    // Shuffle using seed
    let s = seed;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = Math.floor((s / 2147483647) * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    
    // Extend to avoid overflow
    this.perm = new Array(512);
    this.permMod12 = new Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
      this.permMod12[i] = this.perm[i] % 12;
    }
  }

  private dot2(g: number[], x: number, y: number): number {
    return g[0] * x + g[1] * y;
  }

  noise2D(xin: number, yin: number): number {
    const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
    const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
    
    let n0 = 0, n1 = 0, n2 = 0;
    
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = xin - X0;
    const y0 = yin - Y0;
    
    let i1: number, j1: number;
    if (x0 > y0) { i1 = 1; j1 = 0; }
    else { i1 = 0; j1 = 1; }
    
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1.0 + 2.0 * G2;
    const y2 = y0 - 1.0 + 2.0 * G2;
    
    const ii = i & 255;
    const jj = j & 255;
    
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      const gi0 = this.permMod12[ii + this.perm[jj]];
      t0 *= t0;
      n0 = t0 * t0 * this.dot2(this.grad3[gi0], x0, y0);
    }
    
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      const gi1 = this.permMod12[ii + i1 + this.perm[jj + j1]];
      t1 *= t1;
      n1 = t1 * t1 * this.dot2(this.grad3[gi1], x1, y1);
    }
    
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      const gi2 = this.permMod12[ii + 1 + this.perm[jj + 1]];
      t2 *= t2;
      n2 = t2 * t2 * this.dot2(this.grad3[gi2], x2, y2);
    }
    
    return 70.0 * (n0 + n1 + n2);
  }
}

// Build once on demand. Yield between batches of noise samples so scrolling
// and painting can continue while all eight layers of detail are generated.
async function createTerrain() {
  const simplex = new SimplexNoise(42);
  const size = 200;
  const segments = 256;
  const stride = segments + 1;
  const step = size / segments;
  const positions = new Float32Array(stride * stride * 3);
  const indices = new Uint32Array(segments * segments * 6);
  const peakHeight = 60;
  const peakSigma = 28;

  // Match PlaneGeometry's winding and grid exactly, without building
  // intermediate JS arrays, unused UVs or normals that we'd overwrite.
  let sliceStart = performance.now();
  let index = 0;
  for (let vertex = 0; vertex < stride * stride; vertex++) {
    if (vertex % 2048 === 0 && performance.now() - sliceStart >= 4) {
      await new Promise(resolve => setTimeout(resolve, 0));
      sliceStart = performance.now();
    }
    const row = Math.floor(vertex / stride);
    const col = vertex % stride;
    if (row < segments && col < segments) {
      const below = vertex + stride;
      indices[index++] = vertex;
      indices[index++] = below;
      indices[index++] = vertex + 1;
      indices[index++] = below;
      indices[index++] = below + 1;
      indices[index++] = vertex + 1;
    }
    const i = vertex * 3;
    const x = col * step - size / 2;
    const z = -(row * step - size / 2);
    positions[i] = x;
    positions[i + 1] = z;
    const dist = Math.sqrt(x * x + z * z);

    // 1) Gaussian peak — gives a clear mountain cone shape
    const base = peakHeight * Math.exp(-(dist * dist) / (2 * peakSigma * peakSigma));

    // 2) Multi-octave noise for surface detail
    let detail = 0;
    let amplitude = 1;
    let frequency = 0.015;
    for (let octave = 0; octave < 6; octave++) {
      detail += simplex.noise2D(x * frequency, z * frequency) * amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }

    // 3) Ridge noise — sharp ridges radiating from peak
    const ridgeNoise = 1 - Math.abs(simplex.noise2D(x * 0.02, z * 0.02));
    const ridgeHeight = ridgeNoise * ridgeNoise * 8;

    // 4) Combine: base shape + detail scaled by proximity + ridges
    const proximityScale = Math.max(0.15, 1 - dist / 80);
    let height = base + detail * 4 * proximityScale + ridgeHeight * proximityScale;

    // 5) Surrounding foothills so terrain isn't flat at the edges
    const foothills = Math.max(0, simplex.noise2D(x * 0.01, z * 0.01) * 6 + 2);
    height = Math.max(height, foothills);

    positions[i + 2] = height;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  return geometry;
}

const MountainTerrain = ({ geometry }: { geometry: THREE.BufferGeometry }) => {
  // Custom shader for the mountain
  const shaderMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uFogColor: { value: new THREE.Color(0x000000) },
        uFogNear: { value: 30 },
        uFogFar: { value: 150 },
        uSnowLine: { value: 28 },
        uRockColor: { value: new THREE.Color(0x3a3530) },
        uSnowColor: { value: new THREE.Color(0xeef0f5) },
        uLightDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
      },
      vertexShader: `
        varying vec3 vPosition;
        varying vec3 vNormal;
        varying float vHeight;
        
        void main() {
          vPosition = position;
          vNormal = normalMatrix * normal;
          vHeight = position.z;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uSnowLine;
        uniform vec3 uRockColor;
        uniform vec3 uSnowColor;
        uniform vec3 uLightDir;
        
        varying vec3 vPosition;
        varying vec3 vNormal;
        varying float vHeight;
        
        void main() {
          // Lighting
          vec3 normal = normalize(vNormal);
          float diffuse = max(dot(normal, uLightDir), 0.0);
          float ambient = 0.25;
          float lighting = ambient + diffuse * 0.75;
          
          // Snow based on height and slope
          float slope = 1.0 - abs(normal.y);
          float snowFactor = smoothstep(uSnowLine - 8.0, uSnowLine + 5.0, vHeight);
          snowFactor *= (1.0 - slope * 0.7);
          snowFactor = clamp(snowFactor, 0.0, 1.0);
          
          // Color mixing
          vec3 rockShade = uRockColor * (0.5 + slope * 0.5);
          vec3 color = mix(rockShade, uSnowColor, snowFactor);
          color *= lighting;
          
          // Add subtle blue tint to shadows
          color = mix(color, color * vec3(0.7, 0.8, 1.0), (1.0 - lighting) * 0.3);
          
          // Distance fog
          float depth = gl_FragCoord.z / gl_FragCoord.w;
          float fogFactor = smoothstep(uFogNear, uFogFar, depth);
          color = mix(color, uFogColor, fogFactor);
          
          // Atmospheric haze at distance
          float haze = smoothstep(50.0, 120.0, length(vPosition.xy));
          color = mix(color, uFogColor + vec3(0.02), haze * 0.6);
          
          gl_FragColor = vec4(color, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });
  }, []);

  return (
    <mesh geometry={geometry} material={shaderMaterial} position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} />
  );
};

// Atmospheric particles (snow/mist)
function createParticles() {
  const count = 3000;
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 150;
    positions[i * 3 + 1] = Math.random() * 100;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 150;

    velocities[i * 3] = (Math.random() - 0.5) * 0.02;
    velocities[i * 3 + 1] = -0.02 - Math.random() * 0.03;
    velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.02;
  }

  return { positions, velocities };
}

const AtmosphericParticles = () => {
  const particlesRef = useRef<THREE.Points>(null);
  
  const { positions, velocities } = useMemo(() => createParticles(), []);

  useFrame(() => {
    if (!particlesRef.current) return;
    const posArray = particlesRef.current.geometry.attributes.position.array as Float32Array;
    
    for (let i = 0; i < posArray.length; i += 3) {
      posArray[i] += velocities[i];
      posArray[i + 1] += velocities[i + 1];
      posArray[i + 2] += velocities[i + 2];
      
      // Reset particles that fall below terrain
      if (posArray[i + 1] < -20) {
        posArray[i] = (Math.random() - 0.5) * 150;
        posArray[i + 1] = 80;
        posArray[i + 2] = (Math.random() - 0.5) * 150;
      }
    }
    
    particlesRef.current.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={particlesRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.3}
        color="#ffffff"
        transparent
        opacity={0.4}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
};

// Volumetric fog layers
function createLayers() {
  const result = [];
  for (let i = 0; i < 8; i++) {
    result.push({
      y: -10 + i * 4,
      scale: 80 + i * 20,
      opacity: 0.03 - i * 0.002,
      speed: 0.05 + Math.random() * 0.02,
    });
  }
  return result;
}

const FogLayers = () => {
  const fogRef = useRef<THREE.Group>(null);
  
  const layers = useMemo(() => createLayers(), []);

  useFrame(({ clock }) => {
    if (!fogRef.current) return;
    fogRef.current.children.forEach((child, i) => {
      (child as THREE.Mesh).position.x = Math.sin(clock.elapsedTime * layers[i].speed) * 5;
      (child as THREE.Mesh).position.z = Math.cos(clock.elapsedTime * layers[i].speed * 0.7) * 3;
    });
  });

  return (
    <group ref={fogRef}>
      {layers.map((layer, i) => (
        <mesh key={i} position={[0, layer.y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[layer.scale, layer.scale]} />
          <meshBasicMaterial 
            color="#080808" 
            transparent 
            opacity={layer.opacity}
            forceSinglePass
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// Distant mountain silhouettes
const DistantMountains = () => {
  const silhouettes = useMemo(() => {
    const result = [];
    const simplex = new SimplexNoise(123);
    
    for (let ring = 0; ring < 3; ring++) {
      const distance = 80 + ring * 30;
      const height = 15 + ring * 8;
      const segments = 128;
      
      const shape = new THREE.Shape();
      const angleStep = (Math.PI * 2) / segments;
      
      for (let i = 0; i <= segments; i++) {
        const angle = i * angleStep;
        const noise = simplex.noise2D(Math.cos(angle) * 3, Math.sin(angle) * 3 + ring) * 0.4;
        const r = distance + noise * 20;
        
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        
        if (i === 0) {
          shape.moveTo(x, z);
        } else {
          shape.lineTo(x, z);
        }
      }
      
      result.push({
        shape,
        height: height,
        distance,
        opacity: 0.3 - ring * 0.08,
      });
    }
    
    return result;
  }, []);

  return (
    <group>
      {silhouettes.map((s, i) => (
        <mesh key={i} position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <extrudeGeometry 
            args={[s.shape, { 
              steps: 1, 
              depth: s.height, 
              bevelEnabled: false 
            }]} 
          />
          <meshBasicMaterial 
            color="#050505" 
            transparent 
            opacity={s.opacity}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
};

// Birds flying in distance
function createBirds() {
  const birds = [];
  for (let i = 0; i < 15; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 30 + Math.random() * 40;
    birds.push({
      y: 20 + Math.random() * 30,
      speed: 0.3 + Math.random() * 0.2,
      wingSpeed: 3 + Math.random() * 2,
      radius,
      angle,
    });
  }
  return birds;
}

const Birds = () => {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const wings = useRef<THREE.InstancedMesh>(null);
  const birds = useMemo(() => createBirds(), []);
  const { body, wing, transform } = useMemo(() => ({
    body: new THREE.Object3D(),
    wing: new THREE.Object3D(),
    transform: new THREE.Matrix4(),
  }), []);

  useFrame(({ clock }) => {
    const flock = bodies.current;
    const feathers = wings.current;
    if (!flock || !feathers) return;

    // Two draws for the entire flock. Keep each wing in its bird's local
    // coordinates so the original flight paths and wing beats stay intact.
    birds.forEach((bird, i) => {
      bird.angle += bird.speed * 0.01;
      body.position.set(
        Math.cos(bird.angle) * bird.radius,
        bird.y + Math.sin(clock.elapsedTime * 0.5 + i) * 2,
        Math.sin(bird.angle) * bird.radius,
      );
      body.rotation.y = bird.angle + Math.PI / 2;
      body.updateMatrix();
      flock.setMatrixAt(i, body.matrix);

      const flap = Math.sin(clock.elapsedTime * bird.wingSpeed) * 0.5;
      for (let j = 0; j < 2; j++) {
        const side = j === 0 ? -1 : 1;
        wing.position.x = side * 0.15;
        wing.rotation.z = -side * flap;
        wing.updateMatrix();
        feathers.setMatrixAt(i * 2 + j, transform.multiplyMatrices(body.matrix, wing.matrix));
      }
    });
    flock.instanceMatrix.needsUpdate = true;
    feathers.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={wings} args={[undefined, undefined, birds.length * 2]} frustumCulled={false}>
        <boxGeometry args={[0.3, 0.02, 0.1]} />
        <meshBasicMaterial color="#111111" />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, birds.length]} frustumCulled={false}>
        <boxGeometry args={[0.08, 0.04, 0.2]} />
        <meshBasicMaterial color="#0a0a0a" />
      </instancedMesh>
    </>
  );
};

// Drone camera controller with scroll-based animation
interface MountainSceneProps {
  scrollProgress: React.RefObject<number>;
  active: boolean;
}

const CameraController = ({ scrollProgress, active }: MountainSceneProps) => {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (active) invalidate();
  }, [active, invalidate]);

  useFrame(({ camera, size }) => {
    if (active) invalidate();
    const progress = scrollProgress.current;
    let x, y, z, lookY;

    if (progress < 0.3) {
      // Base camp — full mountain visible, camera low and far
      const t = progress / 0.3;
      x = THREE.MathUtils.lerp(0, 10, t);
      y = THREE.MathUtils.lerp(10, 15, t);
      z = THREE.MathUtils.lerp(100, 70, t);
      lookY = THREE.MathUtils.lerp(30, 35, t);
    } else if (progress < 0.7) {
      // Ascending — camera rises toward snow line and closer
      const t = (progress - 0.3) / 0.4;
      const angle = THREE.MathUtils.lerp(0.2, -0.1, t);
      const radius = THREE.MathUtils.lerp(70, 25, t);
      x = Math.sin(angle) * radius;
      y = THREE.MathUtils.lerp(15, 45, t);
      z = Math.cos(angle) * radius;
      lookY = THREE.MathUtils.lerp(35, 50, t);
    } else {
      // Summit — near the peak, looking out at the world
      const t = (progress - 0.7) / 0.3;
      const easeT = 1 - Math.pow(1 - t, 3);
      x = THREE.MathUtils.lerp(-3, 3, easeT);
      y = THREE.MathUtils.lerp(45, 62, easeT);
      z = THREE.MathUtils.lerp(25, 10, easeT);
      lookY = THREE.MathUtils.lerp(50, 55, easeT);
    }
    
    const smoothing = progress > 0.7 ? 0.03 : 0.05;
    camera.position.x += (x - camera.position.x) * smoothing;
    camera.position.y += (y - camera.position.y) * smoothing;
    camera.position.z += (z - camera.position.z) * smoothing;
    camera.lookAt(0, lookY, 0);

    // Frame the peak beside the title (below it in portrait). Move back
    // to the original optical center as the header leaves the viewport.
    const cam = camera as THREE.PerspectiveCamera;
    const portrait = size.width <= 768 && size.height > size.width;
    const framing = 1 - THREE.MathUtils.smoothstep(progress, 0, 0.24);
    const offsetX = -size.width * (portrait ? 0 : 0.16) * framing;
    const offsetY = -size.height * (portrait ? 0.34 : 0.07) * framing;
    if (cam.view?.offsetX !== offsetX || cam.view.offsetY !== offsetY ||
        cam.view.width !== size.width || cam.view.height !== size.height) {
      cam.setViewOffset(size.width, size.height, offsetX, offsetY, size.width, size.height);
    }
  });

  return null;
};

// Stars in the sky
function createStars() {
  const count = 2000;
  const positions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.4; // Upper hemisphere only
    const radius = 300 + Math.random() * 200;

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi) + 50;
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }

  return positions;
}

const Stars = () => {
  const starsRef = useRef<THREE.Points>(null);
  
  const positions = useMemo(() => createStars(), []);

  useFrame(({ clock }) => {
    if (starsRef.current) {
      starsRef.current.rotation.y = clock.elapsedTime * 0.005;
    }
  });

  return (
    <points ref={starsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.5}
        color="#ffffff"
        transparent
        opacity={0.6}
        sizeAttenuation
      />
    </points>
  );
};

export async function prepareMountain() {
  const geometry = await createTerrain();
  return function MountainCanvas({ scrollProgress, active }: MountainSceneProps) {
    return (
      <Canvas
        frameloop="demand"
        // This sticky, pointer-inert canvas needs its size, never its scroll
        // offset. Avoid deferring the first ResizeObserver update during scroll.
        resize={{ scroll: false, debounce: 0 }}
        camera={{ position: [0, 10, 100], fov: 55, near: 0.1, far: 1000 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={['#000000']} />
        <fog attach="fog" args={['#000000', 60, 200]} />

        {/* Scene elements */}
        <MountainTerrain geometry={geometry} />
        <DistantMountains />
        <FogLayers />
        <AtmosphericParticles />
        <Birds />
        <Stars />

        {/* Camera controller */}
        <CameraController scrollProgress={scrollProgress} active={active} />
      </Canvas>
    );
  };
}
