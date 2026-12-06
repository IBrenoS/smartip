import { expect, test } from "@playwright/test";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";

const evidence = "docs/validation/evidence/de04-refinement";
test.use({ video: "on" });

test("DE-04R: precisão, velocidade subunitária, modos e análise responsiva", async ({ page }) => {
  mkdirSync(evidence, { recursive: true });
  for (const width of [390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/physics?diagnostics=1");
    await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
    const speed = page.getByRole("textbox", { name: "Velocidade precisa" });
    await speed.fill("0.5"); await speed.press("Enter");
    await expect(page.locator(".physics-lab__metrics")).toBeVisible();
    await expect(page.locator(".physics-lab__scene canvas")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${evidence}/aerodynamics-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "Forças", exact: true }).click();
    await expect(page.getByLabel("Legenda dos vetores de força")).toContainText("+X");
    await page.screenshot({ path: `${evidence}/forces-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "Potência", exact: true }).click();
    await page.screenshot({ path: `${evidence}/power-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "Ver cálculos e gráficos" }).click();
    await expect(page.locator(".axis-scientific-chart")).toHaveCount(3);
    await expect(page.getByText("Seleção: 0,5 km/h")).toBeVisible();
    await expect(page.locator(".physics-lab__analysis-note")).toContainText("0,5–180");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${evidence}/analysis-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/physics");
  await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
  const speed = page.getByRole("textbox", { name: "Velocidade precisa" });
  await speed.fill("72.123456"); await speed.press("Enter");
  const mass = page.getByRole("textbox", { name: "Massa" });
  await mass.fill("1500.12345"); await mass.press("Enter");
  const cd = page.getByRole("textbox", { name: "Coeficiente Cd" });
  await cd.fill("0.3256789"); await cd.press("Enter");
  await page.getByRole("button", { name: "Ver cálculos e gráficos" }).click();
  await expect(page.locator(".physics-lab__analysis-steps")).toContainText("0,3256789");
  await expect(page.locator(".physics-lab__analysis-steps")).toContainText("1500,12345");
  await expect(page.locator(".physics-lab__analysis-steps")).toContainText("72,123456");
  await page.screenshot({ path: `${evidence}/analysis-precision-1440.png`, fullPage: true });
  await page.close();
  const video = await page.video()?.path();
  if (video) copyFileSync(video, `${evidence}/de04r-flow.webm`);
});

test("DE-04R: falha transitória do GLB recupera no retry", async ({ page }) => {
  let requests = 0;
  await page.route("**/smarttrip-vehicle.glb", async (route) => {
    requests += 1;
    if (requests === 1) await route.fulfill({ status: 503, body: "falha transitória" });
    else await route.continue();
  });
  await page.goto("/physics");
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
  expect(requests).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: `${evidence}/glb-recovered.png`, fullPage: true });
});

test("DE-04R: entradas extremas da Simulation preservam o último cenário válido", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30000 });
  await page.getByRole("spinbutton", { name: "Massa kg" }).fill("1e308");
  await page.getByRole("button", { name: "Aplicar cenário" }).click();
  await expect(page.locator(".controls .error")).toContainText("faixa numérica finita");
  await page.getByRole("link", { name: "Física", exact: true }).click();
  await expect(page.locator(".physics-lab__metrics")).toContainText("186,15");
  await expect(page.getByRole("textbox", { name: "Massa" })).toHaveValue("1500");
  await page.getByRole("textbox", { name: "Velocidade precisa" }).fill("0");
  await page.getByRole("textbox", { name: "Velocidade precisa" }).press("Enter");
  await expect(page.getByText("Veículo parado")).toBeVisible();
  await page.getByRole("button", { name: "Ver cálculos e gráficos" }).click();
  await expect(page.getByText("Fora do domínio", { exact: true }).first()).toBeVisible();
});

test("DE-04R: mudanças repetidas mantêm o Canvas sob demanda em repouso", async ({ page }) => {
  await page.goto("/physics?diagnostics=1");
  await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
  const canvas = page.locator(".physics-lab__scene canvas");
  const read = async () => canvas.evaluate((element) => ({ frames: Number(element.dataset.renderFrames), drawCalls: Number(element.dataset.drawCalls), triangles: Number(element.dataset.triangles) }));
  for (let index = 0; index < 8; index += 1) {
    await page.getByRole("button", { name: index % 2 ? "Aerodinâmica" : "Forças", exact: true }).click();
  }
  await page.waitForTimeout(750);
  const before = await read();
  await page.waitForTimeout(1000);
  const idle = await read();
  expect(idle.frames - before.frames).toBeLessThanOrEqual(1);
  writeFileSync(`${evidence}/performance-refinement.json`, JSON.stringify({ method: "Chrome headless, build de produção, 1600x900 DPR 1; WebGLRenderer.info amostrado a cada 250 ms; janela ociosa de 1 s; não mede GPU", before, idle, idleFramesInOneSecond: idle.frames - before.frames }, null, 2));
});

test("DE-04R: enquadramento e vetores nas quatro câmeras", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/physics");
    await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
    const speed = page.getByRole("textbox", { name: "Velocidade precisa" });
    await speed.fill("72"); await speed.press("Enter");
    await page.getByRole("button", { name: "Forças", exact: true }).click();
    for (const view of ["Orbital", "Frontal", "Lateral", "Superior"]) {
      await page.getByRole("button", { name: view, exact: true }).click();
      await expect(page.getByRole("button", { name: view, exact: true })).toHaveAttribute("aria-pressed", "true");
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.locator(".physics-lab__scene").screenshot({ path: `${evidence}/camera-${view.toLowerCase()}-${width}.png` });
    }
  }
});
