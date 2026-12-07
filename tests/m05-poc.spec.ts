import { expect, test } from "@playwright/test";
import fs from "node:fs";

test.beforeAll(() => fs.mkdirSync("docs/validation/evidence/m05-poc", { recursive: true }));

test("M05.POC: mapa de Salvador, rota real ORS, Polo 3D em 3+ posições, matemática e mobile", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto("/navigation-poc");
  const mapStatus = page.locator(".navigation-poc__map-status");
  await expect(mapStatus).toContainText("Mapa vetorial carregado", { timeout: 45_000 });
  await expect(mapStatus).toContainText("GLB do Polo validado", { timeout: 30_000 });
  await page.waitForTimeout(1000);

  await page.getByRole("button", { name: "Consultar rota real" }).click();
  await expect(page.getByRole("status").filter({ hasText: /trajeto\(s\) recebido\(s\) do ORS/ })).toBeVisible({
    timeout: 30_000,
  });

  await expect(page.locator(".navigation-poc__metrics")).toHaveCount(2);
  await expect(page.getByText("Distância ORS")).toBeVisible();
  await expect(page.getByText("Duração ORS (provedor)")).toBeVisible();
  await expect(page.getByText("Tempo SmartTrip (v ótima)")).toBeVisible();
  await expect(page.getByText("Ótima por derivadas")).toBeVisible();
  await expect(page.getByText("Economia energética")).toBeVisible();
  await expect(page.getByText(/Instruções ORS \(/)).toBeVisible();

  await page.waitForTimeout(1500);
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/salvador-route-overview.png" });

  await page.getByRole("button", { name: "Início" }).click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/vehicle-pos-start.png" });

  await page.getByRole("button", { name: "Meio" }).click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/vehicle-pos-middle.png" });

  await page.getByRole("button", { name: "Aproximar veículo" }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/vehicle-pos-middle-closeup.png" });

  await page.getByRole("button", { name: "Afastar câmera" }).click();
  await page.getByRole("button", { name: "Fim" }).click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/vehicle-pos-end.png" });

  await page.getByRole("button", { name: "Percorrer rota" }).click();
  await page.waitForTimeout(900);
  await expect(page.getByRole("button", { name: "Pausar veículo" })).toBeVisible();
  await page.getByRole("button", { name: "Pausar veículo" }).click();

  await page.locator(".navigation-poc__steps summary").click();
  await page.locator(".navigation-poc__details").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/salvador-math-and-steps.png" });
  await page.locator(".navigation-poc__steps summary").click();
  await page.evaluate(() => window.scrollTo(0, 0));

  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await expect(mapStatus).toContainText("Mapa vetorial carregado", { timeout: 45_000 });
  await expect(mapStatus).toContainText("GLB do Polo validado", { timeout: 30_000 });
  await page.getByRole("button", { name: "Fim" }).click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/salvador-dark-theme.png" });

  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");
  await expect(mapStatus).toContainText("Mapa vetorial carregado", { timeout: 45_000 });
  await expect(mapStatus).toContainText("GLB do Polo validado", { timeout: 30_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Meio" }).click();
  await page.waitForTimeout(1800);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "docs/validation/evidence/m05-poc/salvador-mobile.png", fullPage: true });

  expect(errors).toEqual([]);
});
