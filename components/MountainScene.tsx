import * as THREE from "three";
import { useEffect, useRef, type RefObject } from "react";

type Props = { scrollProgress: RefObject<number>; active: boolean; reduced: boolean };

// Kilometres in the horizontal plane. Exaggerate the relief, retaining
// Rainier's double shoulder, summit craters and individual glacial valleys.
function rainier(data: ArrayBuffer) {
  const grid = new THREE.PlaneGeometry(2, 2, 256, 256);
  const positions = grid.attributes.position;
  const heights = new DataView(data);
  const project = (n: number) => n * (0.58 + 0.42 * n * n);
  for (let i = 0; i < positions.count; i++) {
    const x = project(positions.getX(i));
    const z = -project(positions.getY(i));
    const altitude = heights.getUint16(2 * i, true);
    positions.setXYZ(i, x * 8.36, (altitude - 1600) * 0.00158, z * 8.36);
    grid.attributes.uv.setXY(i, 0.5 + 0.5 * x, 0.5 - 0.5 * z);
  }
  return grid;
}

const mist = `
  uniform sampler2D wind;
  uniform float seconds;
  float cloud(vec2 p) {
    p.x -= seconds * .0016;
    return texture2D(wind,p).r * .54 + texture2D(wind,p*2.3).r * .28
      + texture2D(wind,p*5.1).r * .13 + texture2D(wind,p*12.).r * .05;
  }
`;

const terrainShader = {
  vertexShader: `
    varying vec2 mapUV;
    varying vec3 world;
    void main(){
      mapUV = uv;
      world = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    }`,
  fragmentShader:
    mist +
    `
    varying vec2 mapUV;
    varying vec3 world;
    uniform sampler2D lightMapDEM;
    void main(){
      float v = texture2D(lightMapDEM,mapUV).r;
      float ridge = smoothstep(.25, 3.9, world.y);
      float range = length(cameraPosition - world);
      float vapor = cloud(vec2(world.x*.014 + world.z*.009,world.y*.06));
      float fog = (1.-smoothstep(.5,2.4,world.y+vapor*1.6-.8))
                * smoothstep(1.,11.,range);
      float fade = smoothstep(6.5,8.3,max(abs(world.x),abs(world.z)));
      float shade = mix(v*(.22+.91*ridge), .08+.23*vapor, fog);
      gl_FragColor = vec4(vec3(mix(shade,.12,fade)),1.);
    }`,
};

const airShader = {
  vertexShader: `
    varying vec2 plane;
    void main(){
      plane = uv;
      gl_Position = vec4(position.xy,0.,1.);
    }`,
  fragmentShader:
    mist +
    `
    varying vec2 plane;
    uniform vec2 framing;
    uniform float aspect;
    uniform float travel;
    void main(){
      vec2 p = plane - framing;
      p.x *= aspect;
      float n = cloud(p*vec2(.10,.39) + vec2(travel*.17,.1));
      float veil = smoothstep(.18,.88,n);
      float opacity = .48 * veil * exp(-pow(abs(p.y+.42)*5.5,2.));
      opacity += .19*veil*exp(-pow(abs(p.y+.05)*14.,2.));
      gl_FragColor = vec4(vec3(.63),opacity);
    }`,
};

// Render the first frame as soon as both local assets are available. Waiting for
// another resize or animation tick can miss the reveal during a fast scroll.
export default function MountainCanvas({ scrollProgress, active, reduced }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const visible = useRef(active);
  const still = useRef(reduced);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    visible.current = active;
    still.current = reduced;
    redraw.current();
  }, [active, reduced]);

  useEffect(() => {
    const target = canvas.current!;
    const renderer = new THREE.WebGLRenderer({ canvas: target, antialias: true, alpha: true });
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    const scene = new THREE.Scene();
    const controller = new AbortController();
    let ready = false,
      raf = 0,
      last = 0;
    let loadedTexture = false,
      grid: THREE.BufferGeometry | undefined;
    const light = new THREE.TextureLoader().load("/rainier/light.jpg", () => {
      loadedTexture = true;
      prepare();
    });
    light.anisotropy = 4;
    fetch("/rainier/relief.bin", { signal: controller.signal })
      .then((response) => response.arrayBuffer())
      .then((data) => {
        if (controller.signal.aborted) return;
        grid = rainier(data);
        prepare();
      })
      .catch((error) => {
        if (!controller.signal.aborted) console.error("Rainier relief unavailable", error);
      });

    const bytes = new Uint8Array(128 * 128);
    let seed = 17;
    for (let i = 0; i < bytes.length; i++) {
      seed = (seed * 16807) % 2147483647;
      bytes[i] = seed % 256;
    }
    const wind = new THREE.DataTexture(bytes, 128, 128, THREE.RedFormat);
    wind.wrapS = wind.wrapT = THREE.RepeatWrapping;
    wind.magFilter = wind.minFilter = THREE.LinearFilter;
    wind.needsUpdate = true;
    const uniforms = {
      lightMapDEM: { value: light },
      wind: { value: wind },
      seconds: { value: 0 },
      travel: { value: 0 },
      aspect: { value: 1 },
      framing: { value: new THREE.Vector2() },
    };
    const terrain = new THREE.ShaderMaterial({ ...terrainShader, uniforms });
    const air = new THREE.ShaderMaterial({
      ...airShader,
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), air);
    veil.frustumCulled = false;
    const size = { width: 0, height: 0 };

    function draw(now: number) {
      raf = 0;
      if (!ready || !size.width || !size.height || document.hidden) return;
      const p = still.current ? 0 : scrollProgress.current;
      const aspect = size.width / size.height;
      const portrait = aspect < 1;
      const opening = 1 - THREE.MathUtils.smoothstep(p, 0, 0.3);
      const turn = THREE.MathUtils.smootherstep(p, 0, 1);
      const azimuth = 0.39 - 1.42 * turn;
      const orbit = Math.sin(Math.PI * p);
      const radius = 13 - 4 * p - 4.6 * orbit + (portrait ? 4 * opening : 0);
      const height = 1.7 + turn * 4.3;
      cam.position.set(Math.sin(azimuth) * radius, height, Math.cos(azimuth) * radius);
      cam.lookAt(0, 4.4, 0);
      // Pin the crest in the composition, even when scrolling in reverse.
      const x = 0.5 + (portrait ? 0 : 0.17) * opening;
      const y = 0.16 + (portrait ? 0.3 : 0.08) * opening + 0.14 * turn;
      cam.setViewOffset(
        size.width,
        size.height,
        (0.5 - x) * size.width,
        (0.5 - y) * size.height,
        size.width,
        size.height,
      );
      uniforms.framing.value.set(x, 1 - y);
      uniforms.aspect.value = aspect;
      uniforms.travel.value = p;
      if (still.current) uniforms.seconds.value = 0;
      else if (visible.current) {
        uniforms.seconds.value += Math.min(0.08, (now - last) / 1000);
        raf = requestAnimationFrame(draw);
      }
      last = now;
      renderer.render(scene, cam);
    }
    function refresh() {
      cancelAnimationFrame(raf);
      if (visible.current && !document.hidden) raf = requestAnimationFrame(draw);
    }
    redraw.current = refresh;
    function resize() {
      size.width = target.clientWidth;
      size.height = target.clientHeight;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, 1920 / size.width));
      renderer.setSize(size.width, size.height, false);
      refresh();
    }
    function prepare() {
      if (!grid || !loadedTexture || controller.signal.aborted) return;
      ready = true;
      scene.add(new THREE.Mesh(grid, terrain), veil);
      draw(performance.now());
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(target);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", refresh);
      grid?.dispose();
      veil.geometry.dispose();
      terrain.dispose();
      air.dispose();
      wind.dispose();
      light.dispose();
      renderer.dispose();
    };
  }, [scrollProgress]);

  return <canvas ref={canvas} style={{ width: "100%", height: "100%", display: "block" }} />;
}
