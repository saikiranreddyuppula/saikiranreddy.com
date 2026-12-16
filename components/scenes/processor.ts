import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { engraving, metal, type Sculpture } from "./studio";

function traces(c: CanvasRenderingContext2D) {
  c.fillStyle = "#101010";
  c.fillRect(-500, -500, 1000, 1000);
  for (let side = 0; side < 4; side++) {
    c.rotate(Math.PI / 2);
    for (let i = -19; i <= 19; i++) {
      const x = i * 24;
      const bend = 240 + Math.abs(i) * 5;
      c.strokeStyle = i % 4 ? "#757575" : "#eee";
      c.lineWidth = i % 4 ? 2.3 : 4;
      c.beginPath();
      c.moveTo(x, -480);
      c.lineTo(x, -bend - Math.abs(x) / 2);
      c.lineTo(x / 2, -bend);
      c.lineTo(x / 2, -180);
      c.stroke();
      c.fillStyle = "#ccc";
      c.fillRect(x - 6, -484, 12, 20);
      c.fillRect(x / 2 - 3, -bend, 6, 6);
    }
  }
}

function cover(c: CanvasRenderingContext2D) {
  const shine = c.createLinearGradient(-490, 435, 320, -430);
  shine.addColorStop(0, "#151515");
  shine.addColorStop(0.35, "#292929");
  shine.addColorStop(0.78, "#141414");
  shine.addColorStop(1, "#393939");
  c.fillStyle = shine;
  c.fillRect(-500, -500, 1000, 1000);
  c.fillStyle = "#ffffff12";
  for (let i = -480; i <= 480; i += 24) {
    for (let j = -480; j <= 480; j += 24) c.fillRect(i, j, 4, 4);
  }
  c.strokeStyle = "#777";
  c.lineWidth = 3;
  c.strokeRect(-454, -454, 908, 908);
  c.fillStyle = "#fff";
  c.font = "italic 228px Georgia,serif";
  c.textAlign = "center";
  c.fillText("OU", 0, 46);
  c.font = "34px monospace";
  c.fillText("O P E N   U T I L I T Y", 0, 156);
  for (const x of [-415, 415]) {
    for (const y of [-415, 415]) {
      c.beginPath();
      c.arc(x, y, 11, 0, Math.PI * 2);
      c.fill();
    }
  }
}

export function processor(): Sculpture {
  const group = new T.Group();
  const silver = metal(0.22, 0.97),
    graphite = metal(0.04, 0.47);
  const layers = Array.from({ length: 4 }, () => new T.Group());
  group.add(...layers);

  function slab(layer: number, size: number, h: number, y: number, material: T.Material) {
    const base = new T.Mesh(new RoundedBoxGeometry(size, h, size, 3, 0.045), material);
    base.position.y = y;
    layers[layer].add(base);
  }
  function top(layer: number, size: number, y: number, material: T.Material) {
    const face = new T.Mesh(new T.PlaneGeometry(size, size), material);
    face.rotation.x = -Math.PI / 2;
    face.position.y = y;
    layers[layer].add(face);
  }
  const board = engraving(1024, traces);
  slab(0, 3.04, 0.19, 0, graphite);
  slab(0, 3.05, 0.041, 0.038, silver);
  top(0, 2.96, 0.098, board);
  slab(1, 2.66, 0.1, 0, silver);
  top(1, 2.58, 0.052, board);
  slab(2, 2.36, 0.07, 0, graphite);
  slab(2, 1.84, 0.14, 0.075, silver);
  slab(2, 1.73, 0.09, 0.125, graphite);
  slab(3, 2.72, 0.21, 0, silver);
  slab(3, 2.74, 0.03, -0.04, graphite);
  top(3, 2.62, 0.108, engraving(1024, cover));

  const pin = new T.BoxGeometry(0.037, 0.17, 0.07);
  const temp = new T.Object3D();
  for (const index of [0, 1, 3]) {
    const pins = new T.InstancedMesh(pin, silver, 4 * 32);
    const size = [1.52, 1.33, 0, 1.36][index];
    for (let i = 0; i < pins.count; i++) {
      const angle = (Math.floor(i / 32) * Math.PI) / 2;
      temp.rotation.y = angle;
      temp.position
        .set((((i % 32) - 15.5) * (size - 0.16)) / 16, -0.115, size - 0.016)
        .applyAxisAngle(T.Object3D.DEFAULT_UP, angle);
      temp.updateMatrix();
      pins.setMatrixAt(i, temp.matrix);
    }
    layers[index].add(pins);
  }
  // A grid of small die contacts catches the light between the wafers.
  const die = new T.InstancedMesh(new T.BoxGeometry(0.084, 0.018, 0.084), silver, 16 * 16);
  for (let i = 0; i < die.count; i++) {
    temp.position.set(((i % 16) - 7.5) * 0.101, 0.174, (Math.floor(i / 16) - 7.5) * 0.101);
    temp.updateMatrix();
    die.setMatrixAt(i, temp.matrix);
  }
  layers[2].add(die);

  return {
    group,
    pose({ progress: p, time, x, y, change }) {
      // Pull the layers together on departure as the traces give way to threads.
      const close = T.MathUtils.smoothstep(p, 1, 1.84);
      const gap =
        (0.64 + 0.21 * Math.sin(Math.PI * T.MathUtils.clamp(p, 0, 1))) * (1 - change) * (1 - close);
      group.scale.setScalar(0.96 - gap * 0.045);
      group.rotation.set(
        0.46 + 0.15 * y + 0.07 * Math.sin(time * 0.62),
        -0.69 + 0.58 * p + 0.24 * x,
        -0.095 + 0.08 * p,
        "ZXY",
      );
      group.position.y = 0.055 * Math.sin(time * 0.8);
      layers.forEach((layer, i) => {
        layer.position.y = (i - 1.5) * (0.32 + gap);
        layer.rotation.y = (i - 1.5) * gap * 0.085 * Math.sin(time * 0.43 + p * 3.4);
      });
    },
  };
}
