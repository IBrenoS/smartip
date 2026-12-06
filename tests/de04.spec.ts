import { expect, test } from "@playwright/test";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";

const evidence = process.env.DE04_EVIDENCE_DIR ?? "docs/validation/evidence/de04";
test.use({ video: "on" });

test("DE-04: modos, parâmetros, análise, camadas e cenário compartilhado", async ({ page }) => {
  mkdirSync(evidence, { recursive: true });
  await page.goto("/physics");
  await expect(page.getByRole("heading", { name: "Fenômenos físicos" })).toBeVisible();
  await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
  const speed = page.getByRole("textbox", { name: "Velocidade precisa" });
  await speed.fill("72"); await speed.press("Enter");
  await expect(page.locator(".physics-lab__metrics")).toContainText("156,00");
  const mass = page.getByRole("textbox", { name: "Massa" });
  await mass.fill("2000"); await mass.press("Enter");
  await expect(page.locator(".physics-lab__metrics")).toContainText("196,20");
  await page.screenshot({ path: `${evidence}/mass-2000.png`, fullPage: true });
  await mass.fill("1e308"); await mass.press("Enter");
  await expect(mass).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Resultados físicos excedem a faixa numérica finita")).toBeVisible();
  await expect(page.locator(".physics-lab__metrics")).toContainText("196,20");
  await mass.fill("1500"); await mass.press("Enter");
  const airflow = page.getByRole("switch", { name: "Fluxo de ar ilustrativo" });
  await expect(airflow).toHaveAttribute("aria-checked", "true");
  const canvas = page.locator(".physics-lab__scene canvas");
  const airflowFrame = await canvas.screenshot();
  await airflow.click(); await expect(airflow).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await canvas.screenshot()).equals(airflowFrame)).toBe(false);
  await page.screenshot({ path: `${evidence}/airflow-off.png`, fullPage: true });
  await airflow.click();
  await page.getByRole("button", { name: "Forças", exact: true }).click();
  await expect(page.getByLabel("Legenda dos vetores de força")).toContainText("303,15 N · +X");
  await page.getByRole("switch", { name: "Vetores de força" }).click();
  await expect(page.getByLabel("Legenda dos vetores de força")).toHaveCount(0);
  await expect(page.locator(".physics-lab__metrics")).toContainText("303,15");
  await page.getByRole("switch", { name: "Vetores de força" }).click();
  await page.screenshot({ path: `${evidence}/forces-active.png`, fullPage: true });
  await expect(page.getByText("Equilíbrio longitudinal", { exact: true })).toBeVisible();
  await expect(page.locator(".physics-lab__metrics")).toContainText("303,15");
  await page.getByRole("button", { name: "Potência", exact: true }).click();
  await expect(page.locator(".physics-lab__power-overlay")).toContainText("6,063 kW");
  await expect(page.locator(".physics-lab__metrics")).toContainText("30,315kJ");
  await page.getByRole("button", { name: "Ver cálculos e gráficos" }).click();
  await page.screenshot({ path: `${evidence}/analysis-selected-72.png`, fullPage: true });
  await expect(page.getByRole("heading", { name: "Cálculos e gráficos" })).toBeVisible();
  await expect(page.getByText("30,315 kJ", { exact: true })).toBeVisible();
  await expect(page.locator(".axis-scientific-chart")).toHaveCount(3);
  await page.getByRole("button", { name: "Voltar ao laboratório" }).click();
  await expect(page.locator(".physics-lab__power-overlay")).toContainText("6,063 kW");
  await page.getByRole("link", { name: "Veículos" }).click();
  await expect(page.getByRole("heading", { name: "Vehicle Studio" })).toBeVisible();
  await page.getByRole("link", { name: "Física", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Velocidade precisa" })).toHaveValue("72");
  await page.screenshot({ path: `${evidence}/scenario-preserved.png`, fullPage: true });
  await speed.fill("0"); await speed.press("Enter");
  await expect(page.getByText("Veículo parado")).toBeVisible();
  await expect(page.locator(".physics-lab__metrics")).toHaveCount(0);
  await page.screenshot({ path: `${evidence}/zero-speed.png`, fullPage: true });
  await page.close();
  const video = await page.video()?.path();
  if (video) copyFileSync(video, `${evidence}/de04-flow.webm`);
});

test("DE-04: temas e layouts reais", async ({ page }) => {
  mkdirSync(evidence, { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    for (const width of [390, 834, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/physics");
      await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
      await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);
      await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
      const speed = page.getByRole("textbox", { name: "Velocidade precisa" });
      await speed.fill("72"); await speed.press("Enter");
      await expect(page.locator(".physics-lab__metrics")).toContainText("303,15");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `${evidence}/aerodynamics-${theme}-${width}.png`, fullPage: true });
      if (width === 1440) {
        for (const [mode, name] of [["Forças", "forces"], ["Potência", "power"]] as const) {
          await page.getByRole("button", { name: mode, exact: true }).click();
          await page.screenshot({ path: `${evidence}/${name}-${theme}-1440.png`, fullPage: true });
        }
        await page.getByRole("button", { name: "Ver cálculos e gráficos" }).click();
        await page.screenshot({ path: `${evidence}/analysis-${theme}-1440.png`, fullPage: true });
      }
    }
  }
});

test("DE-04: falha do GLB mantém laboratório utilizável", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30000 });
  await page.getByRole("textbox", { name: "URL do GLB" }).fill("/unavailable.glb");
  await page.getByRole("button", { name: "Carregar URL" }).click();
  await page.getByRole("link", { name: "Física", exact: true }).click();
  await expect(page.locator(".physics-lab__load")).toContainText("Falha ao carregar", { timeout: 30000 });
  await expect(page.getByRole("heading", { name: "Parâmetros físicos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
});

test("DE-04: WebGL indisponível mantém controles e resultados", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: function(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      if (type === "webgl" || type === "webgl2") return null;
      return Reflect.apply(original, this, [type, ...args]);
    } });
  });
  await page.goto("/physics");
  await expect(page.getByText("WebGL indisponível neste navegador.")).toBeVisible();
  await expect(page.locator(".physics-lab__scene canvas")).toHaveCount(0);
  await expect(page.locator(".physics-lab__metrics")).toContainText("186,15");
  await expect(page.getByRole("textbox", { name: "Massa" })).toBeEnabled();
});

test("DE-04: diagnóstico do renderer e ciclo de vida", async ({ page }) => {
  mkdirSync(evidence, { recursive: true });
  await page.goto("/physics?diagnostics=1");
  await expect(page.locator(".physics-lab__load")).toHaveCount(0, { timeout: 30000 });
  const canvas = page.locator(".physics-lab__scene canvas");
  const read = async () => canvas.evaluate((element) => ({ frames: Number(element.dataset.renderFrames), drawCalls: Number(element.dataset.drawCalls), triangles: Number(element.dataset.triangles) }));
  await expect.poll(async () => (await read()).drawCalls).toBeGreaterThan(0);
  const before = await read();
  await page.waitForTimeout(1000);
  const idle = await read();
  await page.getByRole("button", { name: "Forças", exact: true }).click();
  await expect.poll(async () => (await read()).frames).toBeGreaterThan(idle.frames);
  const afterMode = await read();
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  await expect.poll(async () => (await read()).frames).toBeGreaterThan(afterMode.frames);
  const afterTheme = await read();
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await expect(canvas).toHaveCount(0);
  writeFileSync(`${evidence}/performance.json`, JSON.stringify({ method: "Chrome headless, build de produção, 1600x900 DPR 1; WebGLRenderer.info amostrado a cada 250 ms. Frames ociosos em janela de 1 s; não mede tempo GPU nem primeira apresentação.", before, idle, idleFramesInOneSecond: idle.frames - before.frames, afterMode, afterTheme, canvasUnmounted: true }, null, 2));
});
