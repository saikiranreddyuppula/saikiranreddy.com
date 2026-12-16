import type { Artwork } from "../Chapters";

// Paint the architecture once per resize. Sample it again in narrow bands
// below the shore, with longer waves and larger displacements near the eye.
function city(c: CanvasRenderingContext2D, w: number, h: number) {
  let seed = 60601;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grey = (n: number) => `rgb(${n},${n},${n})`;
  const glow = (x: number, y: number, r: number, intensity: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${intensity})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#000");
  sky.addColorStop(0.5, "#070707");
  sky.addColorStop(1, "#707070");
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const scale = Math.min(h / 600, w / 770);
  const mx = 0.735 * w,
    my = h * (w < h ? 0.56 : 0.44);
  glow(mx, my, 145 * scale, 0.16);
  glow(mx, my, 49 * scale, 0.23);
  c.fillStyle = "#eaeaea";
  c.beginPath();
  c.arc(mx, my, 23 * scale, 0, 2 * Math.PI);
  c.fill();
  for (let i = 0; i < 420; i++) {
    c.fillStyle = grey(random() * 125);
    const r = (0.3 + random()) * scale;
    c.fillRect(random() * w, random() * h, r, r);
  }
  for (let i = 0; i < 80; i++) {
    c.fillStyle = "#ffffff04";
    c.beginPath();
    c.ellipse(
      random() * w,
      h * (0.46 + 0.49 * random()),
      random() * w * 0.31,
      random() * 3 * scale,
      -0.02,
      0,
      Math.PI * 2,
    );
    c.fill();
  }

  c.save();
  c.translate(0, h);
  c.scale(scale, scale);
  const width = w / scale;
  function tower(x: number, tall: number, span: number, shade: number, taper = 0) {
    c.save();
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + taper, -tall);
    c.lineTo(x + span - taper, -tall);
    c.lineTo(x + span, 0);
    c.closePath();
    c.clip();
    c.fillStyle = grey(shade);
    c.fillRect(x, -tall, span, tall);
    const slit = random() * 1.7 + 0.9;
    for (let y = 3; y < tall - 1; y += 4) {
      const intensity = random();
      for (let j = 1; j < span - 1; j += slit + 1.5) {
        if (random() > 0.42) continue;
        c.fillStyle = grey(shade + 12 + intensity * random() * 188);
        c.fillRect(x + j, -y, slit, 1.3);
      }
    }
    c.fillStyle = "#0006";
    c.fillRect(x, -tall, span * 0.36, tall);
    c.fillStyle = "#ffffff40";
    c.fillRect(x, -tall, span, 1.4);
    c.restore();
  }
  function blocks(low: number, high: number, shade: number) {
    for (let x = -30; x < width;) {
      const span = 9 + random() * 35;
      const tall = low + random() * (high - low);
      tower(x, tall, span, shade + random() * 9);
      tower(x + span * 0.32, tall + random() * 10, span * 0.5, shade);
      x += span + random() * 10 - 7;
    }
  }
  blocks(36, 130, 48);
  blocks(21, 93, 27);
  function antenna(x: number, start: number, tip: number) {
    c.fillStyle = "#999";
    c.fillRect(x - 1, -tip, 2, tip - start);
    c.fillStyle = "#fff";
    c.fillRect(x - 1, -tip, 2, 3);
    glow(x, -tip, 7, 0.4);
  }
  // Willis Tower's bundled tubes, the stepped riverfront and Hancock's braces.
  const willis = width * 0.485;
  tower(willis - 29, 133, 58, 14);
  tower(willis - 23, 177, 46, 12);
  tower(willis - 19, 212, 32, 9);
  tower(willis - 10, 250, 23, 7);
  antenna(willis - 7, 250, 310);
  antenna(willis + 10, 250, 306);
  const river = width * 0.63;
  tower(river - 28, 110, 56, 18);
  tower(river - 19, 167, 38, 21);
  tower(river - 13, 193, 26, 23);
  antenna(river, 193, 228);
  const north = width * 0.841;
  tower(north - 25, 190, 50, 6, 10);
  antenna(north - 12, 190, 240);
  antenna(north + 12, 190, 242);
  c.strokeStyle = "#666";
  c.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    const a = 24 - i * 2;
    c.beginPath();
    for (const side of [-1, 1]) {
      c.moveTo(north - a * side, -i * 37);
      c.lineTo(north + (a - 2) * side, -(i + 1) * 37);
    }
    c.stroke();
  }
  blocks(12, 52, 6);
  blocks(2, 17, 1);
  for (let i = 0; i < width; i += random() * 8 + 1) {
    const y = -random() * 5;
    glow(i, y, 8 + random() * 26, 0.19);
    c.fillStyle = grey(95 + random() * 160);
    c.fillRect(i, y, random() * 4, 1.8);
  }
  c.restore();
}

export default function lake(canvas: HTMLCanvasElement): Artwork {
  const ctx = canvas.getContext("2d")!;
  const plate = document.createElement("canvas");
  const sky = plate.getContext("2d")!;
  let w = 0,
    h = 0,
    horizon = 0;
  return {
    resize(width, height) {
      const ratio = Math.min(devicePixelRatio, 1.75, 2048 / Math.max(width, height));
      w = canvas.width = plate.width = Math.round(width * ratio);
      h = canvas.height = Math.round(height * ratio);
      horizon = plate.height = Math.round(0.715 * h);
      city(sky, w, horizon);
    },
    draw({ time, progress, change, x }) {
      const shore = Math.round(horizon + 0.048 * h * progress);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(plate, 0, shore - horizon);
      const amplitude = (1 - change) * (1 + 0.3 * x);
      for (let j = 0; j < h - shore; j += 2) {
        const depth = j / (h - shore);
        const a = Math.sin(514 * depth + time * 1.6);
        const b = Math.sin(93 * depth - time * 1.23 + 2 * a);
        const dx = amplitude * (a + b) * (0.002 + depth * 0.018) * w;
        const dy = amplitude * (b + 0.5 * a) * depth * 32;
        const source = Math.floor(horizon - 2 - j * 1.1 - Math.abs(dy));
        ctx.globalAlpha = (0.56 + 0.16 * b * amplitude) * (1 - depth) ** 1.7;
        ctx.drawImage(plate, 0, source, w, 2, dx, shore + j, w, 2);
      }
      ctx.globalAlpha = 1;
    },
    dispose() {
      plate.width = plate.height = 0;
    },
  };
}
