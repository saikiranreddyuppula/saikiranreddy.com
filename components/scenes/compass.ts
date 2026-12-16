import * as T from "three";
import { engraving, metal, type Sculpture } from "./studio";

const tau = 2 * Math.PI;

function dial(c: CanvasRenderingContext2D) {
  const glow = c.createRadialGradient(-210, -290, 10, 0, 0, 520);
  glow.addColorStop(0, "#414141");
  glow.addColorStop(0.64, "#191919");
  glow.addColorStop(1, "#090909");
  c.fillStyle = glow;
  c.fillRect(-500, -500, 1000, 1000);
  function ring(r: number, color: string, width = 1) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  for (let i = 0; i < 96; i++) ring(60 + i * 3.12, "#ffffff0b");
  for (const radius of [148, 152, 242, 336, 343, 409, 417, 476, 484]) ring(radius, "#9a9a9a", 1.25);
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (let i = 0; i < 360; i++) {
    c.save();
    c.rotate((i * tau) / 360);
    c.fillStyle = i % 5 ? "#989898" : "#f3f3f3";
    const w = i % 10 ? 1.5 : 3;
    c.fillRect(-w / 2, -469, w, i % 10 === 0 ? 45 : i % 5 === 0 ? 32 : 18);
    if (i % 15 === 0) {
      c.font = "25px monospace";
      c.fillText(i.toString().padStart(3, "0"), 0, -377);
    }
    if (i % 45 === 0) {
      c.font = i % 90 ? "italic 32px Georgia, serif" : "58px Georgia, serif";
      c.fillText(["N", "NE", "E", "SE", "S", "SW", "W", "NW"][i / 45], 0, -293);
    }
    c.restore();
  }
  // Two-tone rose and concentric guilloché.
  for (let i = 0; i < 32; i++) {
    c.rotate(tau / 32);
    const length = i % 8 === 7 ? 255 : i % 4 === 3 ? 218 : i % 2 ? 157 : 116;
    for (const side of [-1, 1]) {
      c.fillStyle = side === 1 ? "#111" : length > 180 ? "#b7b7b7" : "#656565";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(side * length * 0.115, -length * 0.31);
      c.lineTo(0, -length);
      c.closePath();
      c.fill();
      c.strokeStyle = "#cfcfcf";
      c.stroke();
    }
  }
  ring(53, "#ccc");
  ring(58, "#999");
}

export function compass(): Sculpture {
  const group = new T.Group();
  const body = new T.Group();
  group.add(body);
  const silver = metal(0.21, 0.98);
  const gunmetal = metal(0.055, 0.52);
  const edge = (radius: number, thickness: number, z: number, material: T.Material) => {
    const hoop = new T.Mesh(new T.TorusGeometry(radius, thickness, 16, 192), material);
    hoop.position.z = z;
    body.add(hoop);
  };
  const cylinder = (radius: number, height: number, z: number, material: T.Material) => {
    const disk = new T.Mesh(new T.CylinderGeometry(radius, radius, height, 160), material);
    disk.rotation.x = Math.PI / 2;
    disk.position.z = z;
    body.add(disk);
  };
  cylinder(2.09, 0.34, -0.17, gunmetal);
  edge(2, 0.105, 0.01, silver);
  edge(2.07, 0.034, -0.325, silver);
  edge(1.86, 0.023, 0.04, silver);
  edge(1.89, 0.015, 0.04, gunmetal);
  edge(2.1, 0.015, -0.086, silver);
  const teeth = new T.InstancedMesh(new T.BoxGeometry(0.017, 0.025, 0.18), silver, 432);
  const temp = new T.Object3D();
  for (let i = 0; i < teeth.count; i++) {
    const a = (tau * i) / teeth.count;
    temp.rotation.z = a;
    temp.position.set(-2.096 * Math.sin(a), 2.096 * Math.cos(a), -0.2);
    temp.updateMatrix();
    teeth.setMatrixAt(i, temp.matrix);
  }
  body.add(teeth);
  const face = new T.Mesh(new T.CircleGeometry(1.94, 192), engraving(1536, dial));
  face.position.z = 0.018;
  body.add(face);

  const needle = new T.Group();
  body.add(needle);
  for (const d of [-1, 1]) {
    for (const side of [-1, 1]) {
      const tri = new T.BufferGeometry();
      tri.setAttribute(
        "position",
        new T.Float32BufferAttribute([0, 1.64 * d, 0.11, 0, 0, 0.24, side * 0.145, 0, 0.095], 3),
      );
      const shade = d === 1 ? (side === 1 ? 0x999999 : 0xffffff) : side === 1 ? 0x333333 : 0x777777;
      needle.add(new T.Mesh(tri, new T.MeshBasicMaterial({ color: shade, side: T.DoubleSide })));
    }
  }
  cylinder(0.16, 0.23, 0.16, gunmetal);
  edge(0.15, 0.024, 0.27, silver);
  const pivot = new T.Mesh(new T.SphereGeometry(0.113, 32, 24), silver);
  pivot.position.z = 0.255;
  body.add(pivot);
  // Outer scales stay level with the viewport while the case banks.
  for (const r of [2.32, 2.49]) {
    const pts = Array.from(
      { length: 360 },
      (_, i) => new T.Vector3(r * Math.cos((i * tau) / 360), r * Math.sin((i * tau) / 360), -1),
    );
    group.add(
      new T.LineLoop(
        new T.BufferGeometry().setFromPoints(pts),
        new T.LineBasicMaterial({ color: 0x292929 }),
      ),
    );
  }
  return {
    group,
    pose({ progress: p, time, x, y, change }) {
      body.rotation.set(
        0.47 + 0.23 * p + 0.1 * y + 0.033 * Math.sin(time * 0.6),
        -0.35 + 0.5 * p + 0.18 * x,
        0.49 - 0.63 * p + 0.06 * Math.sin(0.54 * time),
      );
      // Initial great-circle bearings from Rainier to Chicago and back.
      needle.rotation.z =
        T.MathUtils.degToRad(-89 + 156 * change) +
        0.035 * Math.sin(time * 1.4) +
        0.18 * x +
        Math.min(p, 0) * 2.5;
      group.scale.setScalar(0.94 + 0.09 * Math.sin(p * 1.8));
    },
  };
}
