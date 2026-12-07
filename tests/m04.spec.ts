import { expect, test } from "@playwright/test";
import fs from "node:fs";

test.beforeAll(() => fs.mkdirSync("docs/validation/evidence/m04", { recursive: true }));

const vehicles = [
  { id: "polo-highline-2025", title: "Volkswagen Polo Highline 2025" },
  { id: "corolla-xei-2025", title: "Toyota Corolla XEi 2025" },
  { id: "byd-dolphin-gs-2025", title: "BYD Dolphin GS 2025" },
  { id: "hilux-srx-2025", title: "Toyota Hilux SRX 2025" },
] as const;

async function explore(page: import("@playwright/test").Page, title: string) {
  const card = page.locator(".vehicle-studio__catalog-item").filter({ hasText: title });
  await card.getByRole("button", { name: "Explorar modelo" }).click();
  await expect(page.locator(".vehicle-studio__scene")).toHaveAttribute("aria-label", new RegExp(title));
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
}

test("M04: quatro modelos 3D carregam no catálogo em claro e escuro", async ({ page }) => {
  await page.goto("/vehicles");
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);
    await page.waitForTimeout(250);
    for (const vehicle of vehicles) {
      if (vehicle.id !== "polo-highline-2025" || theme === "dark") await explore(page, vehicle.title);
      await expect(page.getByRole("heading", { name: vehicle.title }).first()).toBeVisible();
      await page.screenshot({ path: `docs/validation/evidence/m04/catalog-${vehicle.id}-${theme}.png` });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: `docs/validation/evidence/m04/catalog-hilux-mobile-${theme}.png`, fullPage: true });
  }
});

test("M04: exploração preserva estudo e simulação; ações explícitas transferem o veículo", async ({ page }) => {
  await page.goto("/vehicles");
  await explore(page, "BYD Dolphin GS 2025");
  await page.getByRole("link", { name: "Visão geral" }).click();
  await expect(page.locator(".overview__scenario").first()).toContainText("Volkswagen Polo Highline 2025");
  await expect(page.locator(".overview__scenario").nth(1)).toContainText("Volkswagen Polo Highline");
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await page.getByRole("button", { name: "Usar no estudo matemático" }).click();
  await expect(page).toHaveURL(/mathematics/);
  await expect(page.getByRole("combobox", { name: "Modelo do veículo" })).toHaveValue("byd-dolphin-gs-2025");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("electricity");
  await expect(page.locator(".math-lab__transfer")).toContainText("fonte alterada para Eletricidade");
  await page.screenshot({ path: "docs/validation/evidence/m04/study-dolphin.png" });
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await page.getByRole("button", { name: "Usar na simulação" }).click();
  await expect(page).toHaveURL(/simulation/);
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("byd-dolphin-gs-2025");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("electricity");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await page.screenshot({ path: "docs/validation/evidence/m04/simulation-dolphin.png" });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await explore(page, "Toyota Hilux SRX 2025");
  await page.getByRole("button", { name: "Usar na simulação" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Reinicie-a antes" })).toBeVisible();
  await page.getByRole("link", { name: "Simulação", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("byd-dolphin-gs-2025");
  await expect(page.getByRole("button", { name: "Retomar" })).toBeEnabled();
});

test("M04: fonte compatível é preservada; fonte incompatível é trocada com aviso", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  const vehicle = page.getByRole("combobox", { name: "Veículo da simulação" });
  const source = page.getByRole("combobox", { name: "Combustível ou energia" });
  await source.selectOption("ethanol");
  await vehicle.selectOption("corolla-xei-2025");
  await expect(source).toHaveValue("ethanol");
  await vehicle.selectOption("hilux-srx-2025");
  await expect(source).toHaveValue("diesel-b-s10");
  await expect(page.getByRole("status").filter({ hasText: "Fonte alterada para Diesel B S10" })).toBeVisible();
  await vehicle.selectOption("byd-dolphin-gs-2025");
  await expect(source).toHaveValue("electricity");
  await expect(page.getByRole("status").filter({ hasText: "Fonte alterada para Eletricidade" })).toBeVisible();
});
