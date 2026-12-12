import { expect, test } from "@playwright/test";

// Run against a local Next server with npm run test:e2e.
const url = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test("the tunnel resumes after a direct round trip through Contact", async ({ page }) => {
  // Check what Three actually sends to WebGL. A moving camera can hide a
  // disconnected material that is still showing the last frame's flare.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const lookup = gl.getUniformLocation;
    const write = gl.uniform1f;
    const names = new WeakMap<WebGLUniformLocation, string>();
    gl.getUniformLocation = function (program, name) {
      const location = lookup.call(this, program, name);
      if (location) names.set(location, name);
      return location;
    };
    gl.uniform1f = function (location, value) {
      const key = location && names.get(location);
      if ((key === "uTime" || key === "uScrollProgress") && this.canvas instanceof HTMLCanvasElement) {
        this.canvas.dataset[key] = String(value);
      }
      write.call(this, location, value);
    };
  });
  await page.setViewportSize({ width: 960, height: 600 });
  await page.goto(url);
  await expect(page.locator(".loader-container")).toHaveCount(0, { timeout: 15000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("Find the light within");
  const canvas = page.locator("#hero canvas");
  const progress = async () => Number((await canvas.getAttribute("data-u-scroll-progress")) ?? NaN);
  await expect.poll(progress).toBeLessThan(0.01);
  await page.evaluate(() => scrollTo(0, innerHeight / 2));
  await expect.poll(progress).toBeCloseTo(0.5, 2);
  await page.getByRole("button", { name: "Navigate to Contact" }).click();
  await expect(page.locator("#contact")).toBeInViewport({ ratio: 0.6 });
  await expect(page.locator("#hero")).toHaveAttribute("data-active", "false");
  const time = await canvas.getAttribute("data-u-time");
  await page.getByRole("link", { name: "Back to Top" }).click();
  await expect.poll(progress).toBeLessThan(0.01);
  await expect.poll(() => canvas.getAttribute("data-u-time")).not.toBe(time);
  await expect(page.locator(".hero-text")).toHaveCSS("opacity", "1");
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("legacy links, ascent and social destinations", async ({ page }) => {
    await page.goto(url + "/#industries");
    await expect(page.locator("#about")).toBeInViewport({ ratio: 0.8, timeout: 15000 });
    await expect(page.locator("#industries")).toHaveCount(0);
    await expect(page.locator(".navbar-dot")).toHaveCount(4);
    await page.getByRole("button", { name: "Navigate to Journey" }).tap();
    await expect(page.locator(".mountain-header")).toHaveCSS("opacity", "1");
    await expect(page.locator("#journey canvas")).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/lenis-scrolling/);
    await expect.poll(() => page.locator("#journey").evaluate(el =>
      Math.round(el.getBoundingClientRect().top))).toBe(0);
    await page.evaluate(() => scrollBy(0, innerHeight * 1.5));
    await expect(page.locator(".altitude")).toContainText("5024m");
    await page.getByRole("button", { name: "Navigate to Contact" }).tap();
    await expect(page.locator(".footer-nav")).toBeInViewport();
    await expect(page.locator(".navbar-dot[aria-current]")).toHaveAccessibleName("Navigate to Contact");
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
