import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const evidence = "docs/validation/evidence/vehicle-homologation";

test.beforeAll(() => {
  fs.mkdirSync(evidence, { recursive: true });
});

test("1-4, 8, 9, 12, 13: inicialização Polo, troca dinâmica Polo ↔ Corolla, sincronia e ausência do hatchback experimental", async ({
  page,
}) => {
  const errors: string[] = [];
  const glbRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (url.endsWith(".glb")) glbRequests.push(new URL(url).pathname);
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("body")).toContainText("Volkswagen Polo Highline 2025");
  await expect(page.locator("body")).not.toContainText(/Hatchback experimental|GLB experimental|smarttrip-vehicle/i);

  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles$/);
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".vehicle-studio__details")).toContainText("Volkswagen Polo Highline 2025");
  await expect(page.locator("body")).not.toContainText(/Hatchback experimental|GLB experimental|smarttrip-vehicle/i);
  expect(glbRequests).toContain("/vehicles/polo-highline-2025.glb");
  expect(glbRequests).not.toContain("/smarttrip-vehicle.glb");

  const catalog = page.locator(".vehicle-studio__catalog");
  await expect(catalog).toContainText("BYD Dolphin GS 2025");
  await expect(catalog).toContainText("Toyota Hilux SRX 2025");
  await expect(catalog.getByRole("button", { name: /Explorar modelo|Selecionado/ })).toHaveCount(4);

  const corollaCard = catalog.locator("article", { hasText: "Toyota Corolla XEi 2025" });
  await corollaCard.getByRole("button", { name: "Explorar modelo" }).click();
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".vehicle-studio__details")).toContainText("Toyota Corolla XEi 2025");
  expect(glbRequests).toContain("/vehicles/corolla-xei-2025.glb");

  // Usar na viagem aplica Corolla no planejamento em Salvador
  await page.getByRole("button", { name: "Usar na viagem" }).click();
  await expect(page).toHaveURL(/\/simulation$/);
  await expect(page.getByRole("combobox", { name: "Veículo do trajeto" })).toHaveValue("corolla-xei-2025");

  // No experimento complementar uniforme, troca entre gasolina e etanol não recarrega o GLB
  await page.getByRole("tab", { name: "Experimento de movimento uniforme" }).click();
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  const simVehicleSelect = page.getByRole("combobox", { name: "Veículo da simulação" });
  await simVehicleSelect.selectOption("corolla-xei-2025");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(".energy-results")).toContainText("Toyota Corolla XEi 2025");

  const glbCountBeforeFuel = glbRequests.length;
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("ethanol");
  await expect(page.locator(".energy-results")).toContainText("Etanol hidratado");
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("gasoline-c");
  await expect(page.locator(".energy-results")).toContainText("Gasolina C comum");
  expect(glbRequests.length).toBe(glbCountBeforeFuel);

  await expect(simVehicleSelect.locator('option[value="byd-dolphin-gs-2025"]')).toBeEnabled();
  await expect(simVehicleSelect.locator('option[value="hilux-srx-2025"]')).toBeEnabled();

  await simVehicleSelect.selectOption("polo-highline-2025");
  await simVehicleSelect.selectOption("corolla-xei-2025");
  await simVehicleSelect.selectOption("polo-highline-2025");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(".energy-results")).toContainText("Volkswagen Polo Highline 2025");
  await expect(page.locator(".simulation-hud")).toContainText("Volkswagen Polo Highline 2025");

  expect(glbRequests).not.toContain("/smarttrip-vehicle.glb");
  expect(errors).toEqual([]);
});

test("5 & 13: transferência do experimento uniforme ativa os quatro GLBs compatíveis", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/simulation?mode=uniform");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  for (const [vehicleId, expectedSource] of [
    ["byd-dolphin-gs-2025", "electricity"],
    ["hilux-srx-2025", "diesel-b-s10"],
    ["corolla-xei-2025", "ethanol"],
  ] as const) {
    await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption(vehicleId);
    if (expectedSource === "ethanol") {
      await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("ethanol");
    }
    await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue(expectedSource);
  }
  await expect(page.locator(".energy-results")).toContainText("Toyota Corolla XEi 2025");
  await expect(page.locator(".energy-results")).toContainText("Etanol hidratado");

  expect(errors).toEqual([]);
});

test("10a: falha de rede ao carregar GLB bloqueia simulação uniforme e exibe recuperação", async ({ page }) => {
  await page.route("**/vehicles/corolla-xei-2025.glb", (route) => route.abort("failed"));
  await page.goto("/simulation?mode=uniform");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });

  await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
  await expect(page.locator(".overlay")).toContainText("Falha ao carregar", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeDisabled();
});

test("10b: GLB incompatível com o veículo selecionado bloqueia simulação uniforme", async ({ page }) => {
  const poloBytes = fs.readFileSync(path.join(process.cwd(), "public/vehicles/polo-highline-2025.glb"));
  await page.route("**/vehicles/corolla-xei-2025.glb", async (route) => {
    await route.fulfill({ status: 200, contentType: "model/gltf-binary", body: poloBytes });
  });
  await page.goto("/simulation?mode=uniform");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });

  await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
  await expect(page.locator(".asset-warning")).toContainText("não é compatível com Toyota Corolla XEi 2025", {
    timeout: 15_000,
  });
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeDisabled();
});

test("auditoria visual no navegador: Polo e Corolla em catálogo e simulação, temas claro e escuro", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/vehicles");
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await page.waitForTimeout(300);

  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);

    await page.locator(".vehicle-studio__catalog article", { hasText: "Volkswagen Polo Highline 2025" }).getByRole("button").click();
    await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
    for (const [viewLabel, viewKey] of [
      ["Orbital", "orbital"],
      ["Frontal", "front"],
      ["Lateral", "side"],
    ] as const) {
      await page.getByRole("button", { name: viewLabel, exact: true }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${evidence}/catalog-polo-${theme}-${viewKey}.png` });
    }

    await page.locator(".vehicle-studio__catalog article", { hasText: "Toyota Corolla XEi 2025" }).getByRole("button").click();
    await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
    for (const [viewLabel, viewKey] of [
      ["Orbital", "orbital"],
      ["Frontal", "front"],
      ["Lateral", "side"],
    ] as const) {
      await page.getByRole("button", { name: viewLabel, exact: true }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${evidence}/catalog-corolla-${theme}-${viewKey}.png` });
    }
  }

  await page.goto("/simulation?mode=uniform");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });

  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);

    await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("polo-highline-2025");
    await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
    await page.getByRole("button", { name: "Frontal ¾", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${evidence}/simulation-polo-${theme}-3q.png`, fullPage: true });

    await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
    await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
    await page.getByRole("button", { name: "Frontal ¾", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${evidence}/simulation-corolla-${theme}-3q.png`, fullPage: true });
  }
});
