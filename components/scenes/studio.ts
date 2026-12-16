import * as T from "three";
import type { Artwork, Chapter, Frame } from "../Chapters";
import { compass } from "./compass";
import { processor } from "./processor";
import { threads } from "./threads";

export interface Sculpture {
  group: T.Group;
  pose(frame: Frame, aspect: number): void;
}

// Analytic strip lights reflected in brushed metal. No HDR environment
// download, shadow pass or bloom. The output palette is in display space.
export function metal(dark = 0.08, shine = 0.9) {
  return new T.ShaderMaterial({
    uniforms: { base: { value: dark }, shine: { value: shine } },
    vertexShader: `
      varying vec3 n;
      varying vec3 p;
      void main(){
        n = normalMatrix * normal;
        p = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float base, shine;
      varying vec3 n;
      varying vec3 p;
      void main(){
        vec3 norm = normalize(n);
        vec3 r = reflect(vec3(0.,0.,-1.),norm);
        float line = dot(r,normalize(vec3(.8,.34,.18)));
        float soft = dot(r,normalize(vec3(-.8,.7,.6)));
        float light = .84*exp(-abs(line-.29)*14.) + .44*exp(-abs(line+.6)*8.)
                    + .75*pow(max(soft,0.),5.) + .39*pow(abs(r.y),8.);
        float grain = fract(sin(dot(p.xy+p.z,vec2(56.12,83.7))) * 11937.);
        float rim = pow(1.-abs(norm.z),3.);
        float value = base*(.84+.36*grain)+shine*(light+.45*rim)*(.93+.1*grain);
        gl_FragColor = vec4(vec3(min(.98,value)),1.);
      }`,
  });
}

export function engraving(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  const ctx = surface.getContext("2d")!;
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 1000, size / 1000);
  draw(ctx);
  const map = new T.CanvasTexture(surface);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshBasicMaterial({ map });
}

export default function studio(canvas: HTMLCanvasElement, id: Chapter): Artwork {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const camera = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 40);
  camera.position.z = 10;
  const scene = new T.Scene();
  const model = id === "travel" ? compass() : id === "tools" ? processor() : threads();
  scene.add(model.group);
  let aspect = 1;
  return {
    resize(w, h) {
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, 1700 / Math.max(w, h)));
      renderer.setSize(w, h, false);
      aspect = w / h;
      const size = id === "leadership" ? 2.5 : 2.65 * Math.max(1, 1 / aspect);
      camera.top = size;
      camera.bottom = -size;
      camera.right = size * aspect;
      camera.left = -size * aspect;
      camera.updateProjectionMatrix();
    },
    draw(frame) {
      model.pose(frame, aspect);
      renderer.render(scene, camera);
    },
    dispose() {
      const materials = new Set<T.Material>();
      model.group.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Line) {
          obj.geometry.dispose();
          materials.add(obj.material);
        }
      });
      materials.forEach((material) => {
        if (material instanceof T.MeshBasicMaterial) material.map?.dispose();
        material.dispose();
      });
      renderer.dispose();
    },
  };
}
