import { expect, test } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";

test.use({ video: "on" });

test("capturas e vídeo: início, deslocamento, pausa, retomada e conclusão", async ({
  page,
}) => {
  await page.goto("/?diagnostics=1");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", {
    timeout: 30_000,
  });
  await page.screenshot({ path: "evidence/01-pronto.png", fullPage: true });
  await page.getByRole("spinbutton", { name: "Distância total m" }).fill("60");
  await page
    .getByRole("combobox", { name: "Escala temporal" })
    .selectOption("2");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.waitForTimeout(850);
  await expect(page.locator(".inspector")).toContainText("EM EXECUÇÃO");
  await page.screenshot({
    path: "evidence/02-deslocamento.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Pausar" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "evidence/03-pausa.png", fullPage: true });
  await page.getByRole("button", { name: "Retomar" }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "evidence/04-retomada.png", fullPage: true });
  await expect
    .poll(
      async () =>
        page.evaluate(() => window.__smarttrip!.simulation.current.status),
      { timeout: 6000 },
    )
    .toBe("completed");
  await page.screenshot({ path: "evidence/05-conclusao.png", fullPage: true });
  await page
    .locator(".inspector")
    .screenshot({ path: "evidence/06-matematica-e-inspecao.png" });
  await page.locator(".inspector").evaluate((element) => {
    element.scrollTop = 320;
  });
  await page
    .locator(".inspector")
    .screenshot({ path: "evidence/06b-formulas-completas.png" });
  await page.locator(".inspector").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.getByRole("checkbox", { name: "Wireframe" }).check();
  await page.getByRole("checkbox", { name: "Eixos XYZ" }).check();
  await page.getByRole("checkbox", { name: "Bounding box" }).check();
  await page.screenshot({
    path: "evidence/07-diagnostico.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Superior" }).click();
  await page.screenshot({
    path: "evidence/08-superior-ortografica.png",
    fullPage: true,
  });
});

test("desempenho em repouso, simulação e interação orbital", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const warnings: string[] = [];
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  const navigationStart = Date.now();
  await page.goto("/?diagnostics=1");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", {
    timeout: 30_000,
  });
  const readyAt = Date.now();
  const sampleFrames = (duration: number) =>
    page.evaluate(
      (ms) =>
        new Promise<number[]>((resolve) => {
          const start = performance.now();
          const samples: number[] = [];
          let last = 0;
          function frame(now: number) {
            if (last) samples.push(now - last);
            last = now;
            if (now - start < ms) requestAnimationFrame(frame);
            else resolve(samples);
          }
          requestAnimationFrame(frame);
        }),
      duration,
    );
  const staticFrames = await sampleFrames(5000);
  const staticRenderer = await page.evaluate(() => ({
    calls: window.__smarttrip!.renderer.info.render.calls,
    triangles: window.__smarttrip!.renderer.info.render.triangles,
  }));
  await page
    .getByRole("spinbutton", { name: "Distância total m" })
    .fill("1000");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  const runningFrames = await sampleFrames(5000);
  const runningRenderer = await page.evaluate(() => ({
    calls: window.__smarttrip!.renderer.info.render.calls,
    triangles: window.__smarttrip!.renderer.info.render.triangles,
  }));
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const cameraFramesPromise = sampleFrames(5000);
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  for (let i = 0; i < 32; i++) {
    await page.mouse.move(
      box!.x + box!.width / 2 + Math.sin(i / 3) * 130,
      box!.y + box!.height / 2 + Math.cos(i / 4) * 55,
      { steps: 2 },
    );
    await page.waitForTimeout(100);
  }
  await page.mouse.up();
  const cameraFrames = await cameraFramesPromise;
  const cameraRenderer = await page.evaluate(() => ({
    calls: window.__smarttrip!.renderer.info.render.calls,
    triangles: window.__smarttrip!.renderer.info.render.triangles,
  }));
  const browser = await page.evaluate(() => {
    const api = window.__smarttrip!;
    const gl = api.renderer.getContext();
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const resource = performance
      .getEntriesByType("resource")
      .find((entry) => entry.name.endsWith("/smarttrip-vehicle.glb")) as
      PerformanceResourceTiming | undefined;
    const ready = performance.getEntriesByName("simulation-lab-asset-ready").at(0);
    return {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      viewport: { width: innerWidth, height: innerHeight },
      dpr: devicePixelRatio,
      gpu: debug
        ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
        : null,
      webglVersion: api.renderer.capabilities.isWebGL2 ? 2 : 1,
      glb: resource
        ? {
            durationMs: resource.duration,
            downloadMs: resource.responseEnd - resource.responseStart,
            transferSize: resource.transferSize,
            loadAndProcessMs: ready
              ? ready.startTime - resource.startTime
              : null,
            processingAfterDownloadMs: ready
              ? ready.startTime - resource.responseEnd
              : null,
          }
        : null,
      sceneTriangles: api.metrics.triangles,
    };
  });
  function summarize(
    values: number[],
    renderer: { calls: number; triangles: number },
  ) {
    const sorted = [...values].sort((a, b) => a - b);
    const average = values.reduce((a, b) => a + b, 0) / values.length;
    return {
      samples: values.length,
      durationMs: values.reduce((a, b) => a + b, 0),
      meanMs: average,
      meanFps: 1000 / average,
      medianMs: sorted[Math.floor(sorted.length / 2)],
      p95Ms: sorted[Math.floor(sorted.length * 0.95)],
      maxMs: sorted.at(-1),
      above33_3Ms: values.filter((value) => value > 33.3).length,
      drawCalls: renderer.calls,
      renderedTriangles: renderer.triangles,
    };
  }
  const baseline = JSON.parse(
    readFileSync("../docs/technical-research/04-web-integration/performance-report.json", "utf8"),
  ) as {
    static: { avgFps: number };
    interaction: { avgFps: number };
    browserData: { drawCalls: number; renderedTriangles: number };
  };
  const report = {
    methodology:
      "Chrome real, build de produção, viewport 1600x900 DPR 1, Canvas contínuo; três janelas de rAF de 5 s: repouso, simulação 36 km/h e arrasto orbital durante simulação. Intervalos rAF não são tempo exclusivo da GPU nem apresentação de frame.",
    browser,
    load: {
      navigationToReadyWallMs: readyAt - navigationStart,
      firstPresentedFrameMs: null,
      firstPresentedFrameStatus: "BLOCKED",
    },
    static: summarize(staticFrames, staticRenderer),
    running: summarize(runningFrames, runningRenderer),
    cameraInteraction: summarize(cameraFrames, cameraRenderer),
    spk04Baseline: {
      staticFps: baseline.static.avgFps,
      cameraFps: baseline.interaction.avgFps,
      drawCalls: baseline.browserData.drawCalls,
      renderedTriangles: baseline.browserData.renderedTriangles,
    },
    console: { warnings, errors },
  };
  writeFileSync("performance-report.json", JSON.stringify(report, null, 2));
});
