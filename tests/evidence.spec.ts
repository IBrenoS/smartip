import { expect, test } from "@playwright/test";
import { writeFileSync } from "node:fs";

test.use({ video: "on" });

test("capturas reais e desempenho estático/interativo", async ({ page }) => {
  const warnings: string[] = [];
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "warning") warnings.push(message.text()); if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  const navigationStart = Date.now();
  await page.goto("/");
  await expect(page.locator(".topstatus")).toContainText("PRONTO", { timeout: 30_000 });
  const readyAt = Date.now();
  await page.waitForTimeout(1200);
  const snapshot = async (name: string) => page.screenshot({ path: `evidence/${name}.png`, fullPage: true });
  await snapshot("01-interface-completa");
  await snapshot("02-frontal-tres-quartos");
  await page.getByRole("button", { name: "Traseira ¾" }).click(); await page.waitForTimeout(400); await snapshot("03-traseira-tres-quartos");
  await page.getByRole("button", { name: "Lateral" }).click(); await page.waitForTimeout(400); await snapshot("04-lateral");
  await page.getByRole("button", { name: "Superior" }).click(); await page.waitForTimeout(400); await snapshot("05-superior");
  await page.getByRole("button", { name: "Frontal ¾" }).click();
  await page.evaluate(() => { const api = window.__smarttrip!; const wheel = api.scene.getObjectByName("Wheel_FL")!; const target = wheel.getWorldPosition(api.controls!.target.clone()); api.controls!.target.copy(target); api.camera.position.set(target.x + 1.1, target.y + 0.55, target.z - 1.2); api.controls!.update(); });
  await page.waitForTimeout(400); await snapshot("06-detalhe-roda");
  await page.getByRole("slider", { name: "Ângulo Wheel_FL" }).fill("45"); await page.waitForTimeout(200); await snapshot("07-roda-45graus");
  await page.getByRole("slider", { name: "Ângulo Wheel_FL" }).fill("180"); await page.waitForTimeout(200); await snapshot("08-roda-180graus");
  await page.getByRole("button", { name: "Restaurar câmera" }).click();
  await page.getByRole("checkbox", { name: "Wireframe" }).check(); await page.waitForTimeout(250); await snapshot("09-wireframe");
  await page.getByRole("checkbox", { name: "Wireframe" }).uncheck();
  await page.getByRole("checkbox", { name: "Eixos XYZ" }).check();
  await page.getByRole("checkbox", { name: "Bounding box" }).check(); await page.waitForTimeout(250); await snapshot("10-eixos-bounding-box");
  await page.getByRole("checkbox", { name: "Eixos XYZ" }).uncheck();
  await page.getByRole("checkbox", { name: "Bounding box" }).uncheck();
  await page.locator(".inspector").screenshot({ path: "evidence/11-painel-inspecao.png" });
  const sample = async (milliseconds: number) => page.evaluate((duration) => new Promise<number[]>((resolve) => {
    const start = performance.now(); const times: number[] = []; let previous = 0;
    function frame(now: number) { if (previous) times.push(now - previous); previous = now; if (now - start < duration) requestAnimationFrame(frame); else resolve(times); }
    requestAnimationFrame(frame);
  }), milliseconds);
  const staticFrames = await sample(6000);
  const canvas = page.locator("canvas"); const box = await canvas.boundingBox(); expect(box).not.toBeNull();
  const movingFramesPromise = sample(6000);
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2); await page.mouse.down();
  for (let i = 0; i < 32; i++) { await page.mouse.move(box!.x + box!.width / 2 + Math.sin(i / 3) * 130, box!.y + box!.height / 2 + Math.cos(i / 4) * 55, { steps: 2 }); await page.waitForTimeout(120); }
  await page.mouse.up();
  const movingFrames = await movingFramesPromise;
  const browserData = await page.evaluate(() => {
    const api = window.__smarttrip!;
    const gl = api.renderer.getContext();
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    const resource = performance.getEntriesByType("resource").find((entry) => entry.name.endsWith("/smarttrip-vehicle.glb")) as PerformanceResourceTiming | undefined;
    const readyMark = performance.getEntriesByName("spk04-asset-ready").at(0);
    return { userAgent: navigator.userAgent, platform: navigator.platform, viewport: { width: innerWidth, height: innerHeight }, dpr: devicePixelRatio, gpu: debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null, webglVersion: api.renderer.capabilities.isWebGL2 ? 2 : 1, glb: resource ? { durationMs: resource.duration, downloadMs: resource.responseEnd - resource.responseStart, transferSize: resource.transferSize, loadAndProcessMs: readyMark ? readyMark.startTime - resource.startTime : null, processAfterDownloadMs: readyMark ? readyMark.startTime - resource.responseEnd : null } : null, drawCalls: api.renderer.info.render.calls, renderedTriangles: api.renderer.info.render.triangles, sceneTriangles: api.metrics.triangles };
  });
  function summarize(values: number[]) { const sorted = [...values].sort((a, b) => a - b); const average = values.reduce((a, b) => a + b, 0) / values.length; return { sampleCount: values.length, durationMs: values.reduce((a, b) => a + b, 0), avgFrameMs: average, avgFps: 1000 / average, minMs: sorted[0], medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.floor(sorted.length * 0.95)], maxMs: sorted.at(-1), bucketsMs: { under16_7: values.filter((v) => v <= 16.7).length, from16_7to33_3: values.filter((v) => v > 16.7 && v <= 33.3).length, over33_3: values.filter((v) => v > 33.3).length } }; }
  const report = { methodology: "Chrome real, Playwright, viewport 1600x900, DPR 1; build de produção; Canvas frameloop=always; rAF da página por 6 s em repouso e 6 s durante arrasto orbital; amostras incluem agendamento e carga da página, não tempo exclusivo da GPU.", browserData, load: { pageToReadyWallMs: readyAt - navigationStart, glbDownloadMs: browserData.glb?.downloadMs ?? null, loadAndProcessMs: browserData.glb?.loadAndProcessMs ?? null, processingAfterDownloadMs: browserData.glb?.processAfterDownloadMs ?? null, firstRenderMs: null, firstRenderStatus: "BLOCKED: não há marcador confiável de apresentação do primeiro frame pela GPU" }, static: summarize(staticFrames), interaction: summarize(movingFrames), console: { warnings, errors } };
  writeFileSync("performance-report.json", JSON.stringify(report, null, 2));
});
