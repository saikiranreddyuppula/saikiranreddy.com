import { expect, test, type Page } from "@playwright/test";

// Run against a local Next server with npm run test:e2e.
const url = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

type Sample = { at: number; flow: number };
declare global {
  interface Window {
    flowSamples: Sample[];
  }
}

// Observe real uniform submissions without changing timestamps, shaders or
// random inputs. A moving camera alone can disguise a stalled material.
async function observeTunnel(page: Page) {
  await page.addInitScript(() => {
    const samples: Sample[] = [];
    window.flowSamples = samples;
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElementsInstanced;
    gl.drawElementsInstanced = function (...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest("#hero")) {
        this.canvas.dataset.rays = String(args[4]);
      }
      draw.apply(this, args);
    };
    const lookup = gl.getUniformLocation;
    const write = gl.uniform1f;
    const matrix = gl.uniformMatrix4fv;
    const names = new WeakMap<WebGLUniformLocation, string>();
    gl.getUniformLocation = function (program, name) {
      const location = lookup.call(this, program, name);
      if (location) names.set(location, name);
      return location;
    };
    gl.uniformMatrix4fv = function (...args) {
      const [location, , data] = args;
      if (location && names.get(location) === "projectionMatrix" &&
          (data instanceof Float32Array || Array.isArray(data)) && this.canvas instanceof HTMLCanvasElement) {
        this.canvas.dataset.lens = String(data[5]);
      }
      matrix.apply(this, args);
    };
    gl.uniform1f = function (location, value) {
      const key = location && names.get(location);
      // During the turn both materials receive the same flow in one frame.
      // Group those submissions by the browser's animation timestamp.
      if (key === "uFlow") samples.push({ at: Number(document.timeline.currentTime), flow: value });
      if ((key === "uTime" || key === "uScrollProgress") && this.canvas instanceof HTMLCanvasElement) {
        this.canvas.dataset[key] = String(value);
      }
      write.call(this, location, value);
    };
  });
}

async function sampleRate(page: Page) {
  return page.evaluate(async () => {
    const samples = window.flowSamples;
    const start = samples.length;
    await new Promise(resolve => setTimeout(resolve, 1200));
    const frames = samples.slice(start).filter((sample, i, writes) => {
      if (!i || sample.at !== writes[i - 1].at) return true;
      if (sample.flow !== writes[i - 1].flow) throw new Error("Ray phases diverged within a frame");
      return false;
    });
    if (frames.length < 3) throw new Error("Tunnel flow stopped");
    // The median frame rate of change excludes occasional stalls during
    // shader compilation. The separate peak-step check includes every stall.
    const rates = frames.slice(1).map((frame, i) =>
      (frame.flow - frames[i].flow) * 1000 / (frame.at - frames[i].at)
    ).sort((a, b) => a - b);
    return rates[Math.floor(rates.length / 2)];
  });
}

test("the tunnel glides at a bounded real-time rate through scroll and re-entry", async ({ page }) => {
  await observeTunnel(page);
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto(url);
  await expect(page.locator(".loader-container")).toHaveCount(0, { timeout: 15000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("Find the light within");
  const canvas = page.locator("#hero canvas");
  const progress = async () => Number((await canvas.getAttribute("data-u-scroll-progress")) ?? NaN);
  await expect.poll(progress).toBeLessThan(0.01);
  await page.mouse.move(135, 200);
  const idle = await sampleRate(page);
  expect(idle).toBeGreaterThan(0.03);
  expect(idle).toBeLessThan(0.12);
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, 3);
    await page.waitForTimeout(45);
  }
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(15);
  await expect(page.locator("html")).not.toHaveClass(/lenis-scrolling/);
  await page.evaluate(() => scrollTo(0, innerHeight * 0.65));
  await expect.poll(progress).toBeCloseTo(0.65, 2);
  const midway = await sampleRate(page);
  expect(midway).toBeGreaterThan(idle);
  expect(midway).toBeLessThan(0.18);
  // Read the composited image where the flare used to obscure the turns.
  await page.evaluate(() => scrollTo(0, innerHeight * 0.96));
  await expect.poll(progress).toBeCloseTo(0.96, 2);
  const center = await page.screenshot({ clip: { x: 250, y: 150, width: 300, height: 200 } });
  const light = await page.evaluate(async png => {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data, width } = context.getImageData(0, 0, canvas.width, canvas.height);
    const halo = [], streak = [];
    let white = 0, peak = 0;
    for (let i = 0; i < data.length / 4; i++) {
      const value = data[i * 4];
      const x = Math.abs(i % width - 150);
      const y = Math.abs(Math.floor(i / width) - 100);
      const distance = Math.hypot(x, y);
      if (distance < 5) peak = Math.max(peak, value);
      if (x < 50 && y < 50 && value >= 248) white++;
      if (distance >= 30 && distance < 70) halo.push(value);
      if (x >= 45 && x < 135 && y <= 2) streak.push(value);
    }
    // Medians ignore individual bright filaments crossing either sample.
    const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
    return { clipped: white / 10000, peak, halo: median(halo), streak: median(streak) };
  }, center.toString("base64"));
  expect(light.peak).toBeGreaterThan(180);
  expect(light.clipped).toBeLessThan(0.25);
  expect(light.halo).toBeLessThan(25);
  expect(light.streak).toBeLessThan(25);
  await page.getByRole("button", { name: "Navigate to Contact" }).click();
  await expect(page.locator("#contact")).toBeInViewport({ ratio: 0.6 });
  await expect(page.locator("#hero")).toHaveAttribute("data-active", "false");
  const time = await canvas.getAttribute("data-u-time");
  await page.waitForTimeout(650);
  await expect(canvas).toHaveAttribute("data-u-time", time!);
  await page.getByRole("link", { name: "Back to Top" }).click();
  await expect.poll(progress).toBeLessThan(0.01);
  await expect.poll(() => canvas.getAttribute("data-u-time")).not.toBe(time);
  await expect(page.locator(".hero-text")).toHaveCSS("opacity", "1");
  expect(await sampleRate(page)).toBeCloseTo(idle, 1);
  // No catch-up burst, even on the first draw after a pause at full scroll.
  const peakStep = await page.evaluate(() => {
    const samples = window.flowSamples;
    return Math.max(...samples.slice(1).map((frame, i) => frame.flow - samples[i].flow));
  });
  expect(peakStep).toBeLessThan(0.025);
});

// Check the shader output too. A multiplier inside fract() can make the
// highlights race even when the CPU submits perfectly steady clock values.
test("outer rays drift between real frames after the loader", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto(url);
  await expect(page.locator(".app-content--hidden")).toHaveCount(0, { timeout: 15000 });
  const change = await page.locator("#hero canvas").evaluate(async element => {
    const gl = (element as HTMLCanvasElement).getContext("webgl2")!;
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const draw = gl.drawElementsInstanced;
    const changes: number[] = [];
    let previous: Uint8Array | undefined;
    let last = 0;
    gl.drawElementsInstanced = function (...args) {
      draw.apply(this, args);
      const now = performance.now();
      if (now - last < 90) return;
      const pixels = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (previous && now - last < 180) {
        let difference = 0;
        let light = 0;
        // Exclude the central glow. Normalize by the light above #030303
        // so different random arrangements of the threads are comparable.
        for (let y = 0; y < h; y += 2) {
          for (let x = 0; x < w; x += 2) {
            if ((x - w / 2) ** 2 + (y - h / 2) ** 2 < 0.08 * h * h) continue;
            const i = (x + y * w) * 4;
            difference += Math.abs(pixels[i] - previous[i]);
            light += Math.abs(pixels[i] - 3) + Math.abs(previous[i] - 3);
          }
        }
        changes.push(difference / Math.max(light, 1));
      }
      last = now;
      previous = pixels;
    };
    await new Promise(resolve => setTimeout(resolve, 2000));
    gl.drawElementsInstanced = draw;
    if (changes.length < 5) throw new Error("Too few consecutive frames");
    return changes.sort((a, b) => a - b)[Math.floor(changes.length / 2)];
  });
  expect(change).toBeGreaterThan(0.01);
  expect(change).toBeLessThan(0.6);
});

test("the centered spiral accelerates into a full-screen intro and retraces its path", async ({ page }) => {
  await observeTunnel(page);
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto(url);
  await expect(page.locator(".loader-container")).toHaveCount(0, { timeout: 15000 });
  const canvas = page.locator("#hero canvas");
  const layer = page.locator(".hero-frame");
  const rays = async () => Number(await canvas.getAttribute("data-rays"));
  const openingRays = 144;
  await expect.poll(rays).toBe(openingRays);
  const lens = () => canvas.evaluate(el => Number((el as HTMLElement).dataset.lens));
  const scroll = async (y: number) => {
    await page.evaluate(top => scrollTo(0, top), y);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  };
  const arrival = await page.locator("#about").evaluate(el => (el as HTMLElement).offsetTop);
  const full = { x: 0, y: 0, width: 800, height: 500 };
  await scroll(500);
  await expect.poll(lens).toBeCloseTo(1.19, 2);
  const start = await lens();
  expect(await rays()).toBe(openingRays);
  await scroll(555);
  await expect.poll(lens).toBeGreaterThan(start);
  const early = await lens();
  // At this position the previous layout exposed a horizontal seam.
  await scroll(605);
  await expect.poll(lens).toBeGreaterThan(early);
  const middle = await lens();
  const midwayRays = await rays();
  expect(midwayRays).toBeLessThan(openingRays);
  expect(await canvas.boundingBox()).toEqual(full);
  await expect(layer).toHaveCSS("mask-image", "none");
  await scroll(655);
  await expect.poll(lens).toBeGreaterThan(middle + (middle - early));
  const closeRays = await rays();
  expect(closeRays).toBe(98);
  expect(closeRays).toBeLessThan(midwayRays);
  await scroll(arrival - 10);
  await expect(layer).toHaveCSS("mask-image", /radial-gradient/);
  expect(await canvas.boundingBox()).toEqual(full);
  expect(await page.locator("#about .frame").boundingBox()).toEqual(full);
  expect(await page.locator("#about .intro").boundingBox()).toEqual(full);
  await scroll(arrival);
  await expect(layer).toBeHidden();
  await expect(page.locator("#about .portrait")).toHaveCSS("opacity", "1");
  expect(await page.locator("#about .portrait > *").evaluateAll(elements =>
    elements.every(el => getComputedStyle(el).opacity === "1" && !el.getAnimations().length)
  )).toBe(true);
  await scroll(605);
  await expect(layer).toBeVisible();
  await expect.poll(lens).toBeCloseTo(middle, 3);
  expect(await rays()).toBe(midwayRays);
  await scroll(500);
  await expect.poll(rays).toBe(openingRays);
  expect(await canvas.boundingBox()).toEqual(full);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await scroll(arrival - 10);
  await expect(layer).toHaveCSS("mask-image", "none");
  await expect.poll(lens).toBeLessThan(1.3);
  expect(await rays()).toBe(openingRays);
  await scroll(arrival);
  await expect(layer).toBeHidden();
});

test("Engineering responds to the first wheel delta and preserves the Adventure reveal", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto(url + "/#about");
  await expect(page.locator(".app-content--hidden")).toHaveCount(0, { timeout: 15000 });
  const frame = page.locator("#about .frame");
  const mountain = page.locator(".mountain-section");
  const go = (progress: number) => page.evaluate(p => {
    const journey = document.getElementById("journey")!;
    scrollTo(0, journey.offsetTop - (1 - p) * innerHeight);
  }, progress);
  const top = (selector: string) => page.locator(selector).evaluate(el =>
    Math.round(el.getBoundingClientRect().top));
  await expect(page.locator("#about canvas")).toBeVisible({ timeout: 15000 });
  await expect.poll(() => top("#about")).toBe(0);
  const intro = page.locator("#about .portrait");
  const details = page.locator(".journey-details");
  const hero = page.locator("#hero");
  const opacity = () => intro.evaluate(el => Number(getComputedStyle(el).opacity));
  await expect(hero).toHaveAttribute("data-active", "false");
  await expect(intro).toHaveCSS("opacity", "1");
  await expect(details).toHaveCSS("opacity", "0");
  const restingTop = await top("#about .portrait");
  await page.mouse.wheel(0, 3);
  await expect.poll(() => top("#about")).toBe(-3);
  await expect.poll(opacity).toBeLessThan(1);
  await expect.poll(() => top("#about .portrait")).toBeLessThan(restingTop);
  await expect(page.locator("html")).not.toHaveClass(/lenis-scrolling/);
  await page.mouse.wheel(0, -3);
  await expect.poll(() => top("#about")).toBe(0);
  await expect.poll(opacity).toBe(1);
  await expect(page.locator("html")).not.toHaveClass(/lenis-scrolling/);

  for (const progress of [0, 0.4, 0.78, 1, 0.78, 0.4, 0]) {
    await go(progress);
    await expect.poll(() => top("#journey")).toBe(Math.round(500 * (1 - progress)));
    if (progress === 1) {
      await expect(frame).toBeHidden();
      await expect(page.locator(".journey-details")).toHaveCSS("opacity", "1");
    } else {
      await expect(frame).toBeVisible();
      await expect.poll(() => top("#about .frame")).toBe(0);
      await expect(frame).toHaveCSS("mask-image", progress > 0.62 ? /radial-gradient/ : "none");
      await expect(intro).toHaveCSS("opacity", progress ? "0" : "1");
      await expect(details).toHaveCSS("opacity", "0");
    }
    await expect.poll(() => top(".mountain-section")).toBe(0);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => scrollBy(0, 3));
  await expect.poll(() => top("#about .portrait")).toBe(restingTop - 3);
  await go(0.75);
  await expect(frame).toHaveCSS("mask-image", "none");
  await expect.poll(() => top(".mountain-section")).toBe(125);
  await expect(mountain).toBeInViewport();
  await expect(page.locator("#about .portrait")).toHaveCSS("opacity", "1");
});

test("the full mountain renders before the opening clears during continuous scroll", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 500 });
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElements;
    gl.drawElements = function (mode, count, type, offset) {
      draw.call(this, mode, count, type, offset);
      if (count === 256 * 256 * 6 && this.canvas instanceof HTMLCanvasElement) {
        this.canvas.dataset.terrainFrames = String(Number(this.canvas.dataset.terrainFrames || 0) + 1);
      }
    };
  });
  await page.goto(url);
  await expect(page.locator(".app-content--hidden")).toHaveCount(0, { timeout: 15000 });
  const canvas = page.locator("#journey canvas");
  await expect(canvas).toHaveCount(0);
  const rendered = await page.evaluate(async () => {
    const end = document.querySelector<HTMLElement>("#journey")!.offsetTop;
    const start = end - innerHeight * 1.85;
    const until = end - innerHeight * 0.45;
    const time = performance.now();
    while (performance.now() - time < 2000) {
      scrollTo(0, start + (until - start) * (performance.now() - time) / 2000);
      await new Promise(requestAnimationFrame);
      if (document.querySelector("#journey canvas[data-terrain-frames]")) return true;
    }
    return false;
  });
  expect(rendered).toBe(true);
  await page.evaluate(() => scrollTo(0, document.querySelector<HTMLElement>("#journey")!.offsetTop));
  await expect.poll(async () => Number(await canvas.getAttribute("data-terrain-frames"))).toBeGreaterThan(3);
});

test("Contact keeps keyboard actions visible and offers a manual copy fallback", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 844, height: 390 });
  // Exercise the button without touching the system clipboard or opening mail.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      async writeText(value: string) {
        if (document.body.dataset.written) throw new Error("Clipboard unavailable");
        document.body.dataset.written = value;
      },
    } });
  });
  await page.goto(url + "/#contact");
  await expect(page.locator(".app-content--hidden")).toHaveCount(0, { timeout: 15000 });
  const section = page.locator("#contact");
  const email = "hello@saikiranreddy.com";
  const link = section.getByRole("link", { name: email, exact: true });
  await expect(link).toHaveText(email);
  await expect(link).toBeInViewport({ ratio: 1 });
  const copy = section.getByRole("button", { name: "Copy email address" });
  await expect(section).toHaveAccessibleName("Let's build something extraordinary.");
  await expect(link).toHaveAttribute("href", "mailto:" + email);
  await expect(section.getByRole("link", { name: "Back to Top" })).toBeInViewport({ ratio: 1 });
  expect(await section.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  await link.focus();
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(section.getByRole("status")).toHaveText("Email address copied");
  await expect(page.locator("body")).toHaveAttribute("data-written", email);
  await page.keyboard.press("Space");
  await expect(section.getByRole("status")).toContainText("manually");
  const fallback = section.getByRole("textbox", { name: "Email address to copy" });
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue(email);
  expect(await fallback.evaluate(el => {
    const field = el as HTMLInputElement;
    return field.value.slice(field.selectionStart!, field.selectionEnd!);
  })).toBe(email);
  await page.keyboard.press("Escape");
  await expect(copy).toBeFocused();
  await expect(fallback).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(section.getByRole("link", { name: "LinkedIn" })).toBeFocused();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(copy).toBeInViewport({ ratio: 1 });
  const address = await link.getByText(email, { exact: true }).boundingBox();
  const button = await copy.boundingBox();
  expect(address!.height).toBeLessThan(24);
  expect(address!.x + address!.width).toBeLessThan(button!.x);
  expect(button!.width).toBeGreaterThanOrEqual(44);
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("legacy links, Rainier and social destinations", async ({ page }) => {
    await page.goto(url + "/#industries");
    await expect(page.locator(".app-content--hidden")).toHaveCount(0, { timeout: 15000 });
    await expect(page.locator("#about .intro")).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator("#about .portrait")).toHaveCSS("opacity", "1");
    await expect(page.locator("#journey")).not.toBeInViewport();
    await expect(page.locator("#industries")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "I’m Sai." })).toBeInViewport();
    await expect(page.locator("#about canvas")).toBeVisible();
    await expect(page.locator("#about")).toContainText("software architect");
    const copy = page.locator("#about .portrait");
    await page.evaluate(() => scrollBy(0, 3));
    await expect.poll(() => copy.evaluate(el => Number(getComputedStyle(el).opacity))).toBeLessThan(1);
    await page.evaluate(() => scrollBy(0, -3));
    await expect(copy).toHaveCSS("opacity", "1");
    await expect(page.locator(".navbar-dot")).toHaveCount(8);
    await page.getByRole("button", { name: "Navigate to Adventure" }).tap();
    await expect(page.locator(".mountain-header")).toHaveCSS("opacity", "1");
    await expect(page.locator("#journey canvas")).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/lenis-scrolling/);
    await expect.poll(() => page.locator("#journey").evaluate(el =>
      Math.round(el.getBoundingClientRect().top))).toBe(0);
    await page.evaluate(() => scrollBy(0, innerHeight * 1.5));
    await expect(page.locator(".altitude")).toContainText("14,410 ft");
    await page.getByRole("button", { name: "Navigate to Contact" }).tap();
    await expect(page.locator(".footer-nav")).toBeInViewport();
    await expect(page.locator(".navbar-dot[aria-current]")).toHaveAccessibleName("Navigate to Contact");
    const email = "hello@saikiranreddy.com";
    const mail = page.getByRole("link", { name: email, exact: true });
    await expect(mail).toHaveText(email);
    await expect(mail).toHaveAttribute("href", "mailto:" + email);
    await expect(mail).toBeInViewport({ ratio: 1 });
    const copyAddress = page.getByRole("button", { name: "Copy email address" });
    await expect(copyAddress).toBeInViewport({ ratio: 1 });
    expect((await copyAddress.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    const profiles = {
      LinkedIn: "https://www.linkedin.com/in/saisk73/",
      GitHub: "https://github.com/saikiranreddyuppula",
      X: "https://x.com/saikiranreddy_u",
    };
    for (const [name, href] of Object.entries(profiles)) {
      const link = page.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      await page.context().route(href, (route) => route.fulfill({ body: "profile" }));
      const popup = page.waitForEvent("popup");
      await link.tap();
      const profile = await popup;
      await expect(profile).toHaveURL(href);
      await profile.close();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});

const chapters = ["travel", "tools", "leadership", "chicago"];
async function jump(page: Page, id: string) {
  await page.evaluate(key => document.getElementById(key)!.scrollIntoView(), id);
  await expect(page.locator("#"+id)).toHaveAttribute("data-active", "true");
  await expect(page.locator("#"+id+" h2")).toBeInViewport({ ratio: 1 });
}

test("new chapters retrace fast jumps and idle WebGL scenes stop drawing", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 640 });
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElements;
    gl.drawElements = function (...args) {
      draw.apply(this, args);
      const canvas = this.canvas as HTMLCanvasElement;
      canvas.dataset.frames = String(Number(canvas.dataset.frames || 0) + 1);
    };
  });
  await page.goto(url + "/#travel");
  await expect(page.locator(".app-content--hidden")).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator("main .chapter span:first-child").filter({hasText: /^0\d$/}))
    .toHaveText(["01","02","03","04","05","06","07"]);
  const compass = page.locator("#travel canvas");
  const reads = async () => Number(await compass.getAttribute("data-frames"));
  await expect.poll(reads).toBeGreaterThan(8);
  await jump(page, "chicago");
  await expect(page.locator("#chicago time")).toHaveText(/\d\d:\d\d [AP]M/);
  await expect(page.locator("#travel")).toHaveAttribute("data-active", "false");
  const stopped = await reads();
  await jump(page, "leadership");
  await jump(page, "tools");
  await expect(page.locator("#tools a")).toHaveAttribute("href","https://www.openutilitytools.com/");
  await expect(page.locator("#tools canvas")).toHaveAttribute("data-frames", /[1-9]/);
  expect(await reads()).toBe(stopped);
  await jump(page, "travel");
  await expect.poll(reads).toBeGreaterThan(stopped);
  expect(errors).toEqual([]);
});

test("keyboard actions, anchor navigation and static reduced-motion views", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({width: 844, height: 390});
  await page.goto(url + "/#tools");
  await expect(page.locator(".app-content--hidden")).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator("#tools h2")).toBeInViewport({ratio:1});
  await page.locator("#tools a").focus();
  await page.keyboard.press("Tab");
  const control = page.locator("#tools button");
  await expect(control).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(control).toHaveText("Explode");
  await page.keyboard.press("Space");
  await expect(control).toHaveText("Assemble");
  await page.keyboard.press("Tab");
  await expect(page.locator("#leadership button")).toBeFocused();
  const travel = page.getByRole("button", {name: "Navigate to Travel"});
  await travel.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#travel$/);
  await expect(page.locator("#travel h2")).toBeInViewport({ratio:1});
  await expect(page.locator("#travel")).toHaveCSS("height","390px");
  const image = page.locator("#travel canvas");
  await expect.poll(() => image.evaluate(c => (c as HTMLCanvasElement).width)).toBeGreaterThan(300);
  const still = await image.screenshot();
  await page.waitForTimeout(300);
  expect((await image.screenshot()).toString("base64") === still.toString("base64")).toBe(true);
  await page.locator("#travel button").press("Enter");
  await expect(page.locator("#travel button")).toHaveText("Point to Chicago");
  expect((await image.screenshot()).toString("base64") === still.toString("base64")).toBe(false);
});

test.describe("new chapters on a phone", () => {
  test.use({ viewport: {width:390, height:844}, hasTouch:true, isMobile:true });
  test("each scene fits, responds to touch and supports direct hash changes", async ({page}) => {
    await page.goto(url + "/#leadership");
    await expect(page.locator(".app-content--hidden")).toHaveCount(0, {timeout:15000});
    await expect(page.locator("#leadership h2")).toBeInViewport({ ratio:1 });
    for (const id of chapters) {
      await page.evaluate(key => location.hash = key,id);
      const root = page.locator("#"+id);
      await expect(root).toHaveAttribute("data-active","true");
      await expect(root.locator("h2")).toBeInViewport({ratio:1});
      const button = root.getByRole("button");
      await expect(button).toBeInViewport({ratio:1});
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const before = await button.innerText();
      await button.tap();
      await expect.poll(() => button.innerText()).not.toEqual(before);
      await button.tap();
      await expect.poll(() => button.innerText()).toEqual(before);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});
