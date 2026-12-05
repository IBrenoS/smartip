import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const evidence = path.join(process.cwd(), "docs", "validation", "evidence", "de03");
test.beforeAll(() => fs.mkdirSync(evidence, { recursive: true }));

test("rota, GLB real, catálogo, câmera e tema", async ({ page }) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("request", (request) => { if (request.url().endsWith(".glb")) requests.push(request.url()); });
  await page.goto("/vehicles");
  await expect(page.getByRole("heading", { name: "Vehicle Studio" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Carregando modelo 3D");
  await expect(page.getByRole("status")).toHaveCount(0, { timeout: 30_000 });
  expect(requests.filter((url) => url.endsWith("/smarttrip-vehicle.glb"))).toHaveLength(1);
  await expect(page.getByText("4,23 m")).toBeVisible();
  await expect(page.getByText("Perfil experimental · não calibrado")).toBeVisible();
  await expect(page.getByText("Em planejamento · asset indisponível")).toHaveCount(3);
  const canvas = page.locator(".vehicle-studio__scene canvas");
  await expect(canvas).toBeVisible();
  const originalFrame = await canvas.screenshot();
  await page.getByRole("button", { name: "Frontal" }).click();
  await expect(page.getByRole("button", { name: "Frontal" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await canvas.screenshot()).equals(originalFrame)).toBe(false);
  const frontalFrame = await canvas.screenshot();
  await page.getByRole("button", { name: "Aproximar câmera" }).click();
  await expect.poll(async () => (await canvas.screenshot()).equals(frontalFrame)).toBe(false);
  await page.getByRole("button", { name: "Restaurar" }).click();
  await expect(page.getByRole("button", { name: "Orbital" })).toHaveAttribute("aria-pressed", "true");
  const canvasHandle = await canvas.elementHandle();
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");
  const lightFrame = await canvas.screenshot();
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await expect.poll(async () => (await canvas.screenshot()).equals(lightFrame)).toBe(false);
  await expect(canvas).toBeVisible();
  expect(await canvasHandle?.evaluate((element) => element.isConnected)).toBe(true);
  expect(errors).toEqual([]);
});

test("cenário preservado entre rotas e asset incompatível sinalizado", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30_000 });
  await page.getByRole("spinbutton", { name: "Velocidade km/h" }).fill("54");
  await page.getByRole("button", { name: "Aplicar cenário" }).click();
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Veículos" }).click();
  await expect(page.getByRole("heading", { name: "Vehicle Studio" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0, { timeout: 30_000 });
  await page.getByRole("link", { name: "Inspeção avançada" }).click();
  await expect(page.getByRole("spinbutton", { name: "Velocidade km/h" })).toHaveValue("54");
  await page.getByRole("textbox", { name: "URL do GLB" }).fill("/unavailable.glb");
  await page.getByRole("button", { name: "Carregar URL" }).click();
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Veículos" }).click();
  await expect(page.getByRole("status")).toContainText("Falha ao carregar", { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Selecionado" }).click();
  await expect(page.getByRole("status")).toHaveCount(0, { timeout: 30_000 });
  await page.getByRole("link", { name: "Inspeção avançada" }).click();
  await expect(page.getByRole("textbox", { name: "URL do GLB" })).toHaveValue("/smarttrip-vehicle.glb");
  await expect(page.getByRole("spinbutton", { name: "Velocidade km/h" })).toHaveValue("72");
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Veículos" }).click();
  await expect(page.locator(".vehicle-studio__scene canvas")).toHaveCount(1);
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Visão geral" }).click();
  await expect(page.locator("canvas")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [390, 834, 1440, 1920]) {
    test(`visual ${theme} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.addInitScript((value) => localStorage.setItem("smarttrip-axis-theme", value), theme);
      await page.goto("/vehicles");
      await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);
      await expect(page.getByRole("status")).toHaveCount(0, { timeout: 30_000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(page.locator(".vehicle-studio__scene canvas")).toBeVisible();
      await page.screenshot({ path: path.join(evidence, `vehicle-${theme}-${width}.png`), fullPage: true });
    });
  }
}
