import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const evidence = "docs/validation/evidence/vehicle-homologation";

test.beforeAll(() => {
  fs.mkdirSync(evidence, { recursive: true });
});

test("1-4, 8, 9, 12, 13: inicialização Polo, troca dinâmica Polo ↔ Corolla, sincronia, combustível sem recarregar GLB e ausência do hatchback experimental", async ({ page }) => {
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

  // 1 & 12: Inicialização na Visão Geral com Polo e ausência de referências ao hatchback experimental
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("body")).toContainText("Volkswagen Polo Highline 2025");
  await expect(page.locator("body")).not.toContainText(/Hatchback experimental|GLB experimental|smarttrip-vehicle/i);

  // 1, 2, 3 & 13: Catálogo /vehicles inicia no Polo, troca para Corolla e volta para Polo
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await expect(page).toHaveURL(/\/vehicles$/);
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".vehicle-studio__details")).toContainText("Volkswagen Polo Highline 2025");
  await expect(page.locator(".vehicle-studio__details")).toContainText("4,075 m");
  await expect(page.locator(".vehicle-studio__details")).toContainText("2,566 m");
  await expect(page.locator(".vehicle-studio__details")).toContainText("0,31045 m");
  await expect(page.locator("body")).not.toContainText(/Hatchback experimental|GLB experimental|smarttrip-vehicle/i);
  expect(glbRequests).toContain("/vehicles/polo-highline-2025.glb");
  expect(glbRequests).not.toContain("/smarttrip-vehicle.glb");

  // Os quatro perfis possuem asset; Dolphin e Hilux são aproximações declaradas.
  const catalog = page.locator(".vehicle-studio__catalog");
  await expect(catalog).toContainText("BYD Dolphin GS 2025");
  await expect(catalog).toContainText("Toyota Hilux SRX 2025");
  await expect(catalog).toContainText("REPRESENTAÇÃO APROXIMADA");
  await expect(catalog.getByRole("button", { name: /Explorar modelo|Selecionado para explorar/ })).toHaveCount(4);

  // 2: Selecionar Toyota Corolla XEi 2025 carrega corolla-xei-2025.glb e atualiza contrato/geometria
  const corollaCard = catalog.locator("article", { hasText: "Toyota Corolla XEi 2025" });
  await corollaCard.getByRole("button", { name: "Explorar modelo" }).click();
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".vehicle-studio__details")).toContainText("Toyota Corolla XEi 2025");
  await expect(page.locator(".vehicle-studio__details")).toContainText("4,630 m");
  await expect(page.locator(".vehicle-studio__details")).toContainText("2,700 m");
  await expect(page.locator(".vehicle-studio__details")).toContainText("0,32340 m");
  expect(glbRequests).toContain("/vehicles/corolla-xei-2025.glb");

  // Ação explícita catálogo -> simulação aplica Corolla.
  await page.getByRole("button", { name: "Usar na simulação" }).click();
  await expect(page).toHaveURL(/\/simulation$/);
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("corolla-xei-2025");
  await expect(page.locator(".energy-results")).toContainText("Toyota Corolla XEi 2025");
  await expect(page.locator(".simulation-hud")).toContainText("Toyota Corolla XEi 2025");

  // 8: Troca entre gasolina e etanol não recarrega o GLB
  const glbCountBeforeFuel = glbRequests.length;
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("ethanol");
  await expect(page.locator(".energy-results")).toContainText("Etanol hidratado");
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("gasoline-c");
  await expect(page.locator(".energy-results")).toContainText("Gasolina C comum");
  expect(glbRequests.length).toBe(glbCountBeforeFuel);

  // Os dois assets aproximados permanecem selecionáveis na simulação.
  const simVehicleSelect = page.getByRole("combobox", { name: "Veículo da simulação" });
  await expect(simVehicleSelect.locator('option[value="byd-dolphin-gs-2025"]')).toBeEnabled();
  await expect(simVehicleSelect.locator('option[value="hilux-srx-2025"]')).toBeEnabled();

  // 3 & 9: Trocas consecutivas Corolla -> Polo -> Corolla -> Polo sem inconsistência de estado
  await simVehicleSelect.selectOption("polo-highline-2025");
  await simVehicleSelect.selectOption("corolla-xei-2025");
  await simVehicleSelect.selectOption("polo-highline-2025");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(".energy-results")).toContainText("Volkswagen Polo Highline 2025");
  await expect(page.locator(".simulation-hud")).toContainText("Volkswagen Polo Highline 2025");

  // Seleção direta na simulação acompanha o catálogo, sem alterar o estudo confirmado.
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".vehicle-studio__details")).toContainText("Volkswagen Polo Highline 2025");

  expect(glbRequests).not.toContain("/smarttrip-vehicle.glb");
  expect(errors).toEqual([]);
});

test("5 & 13: transferência do laboratório matemático ativa os quatro GLBs compatíveis", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/mathematics");
  // Dolphin tem modelo aproximado, mas geometria e perfil elétrico são associados.
  await page.getByRole("combobox", { name: "Modelo do veículo" }).selectOption("byd-dolphin-gs-2025");
  await expect(page.locator(".math-lab__transfer")).toContainText("geometria é aproximada");
  await page.getByRole("button", { name: "Aplicar comparação à simulação" }).click();
  await expect(page).toHaveURL(/\/simulation$/);
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("byd-dolphin-gs-2025");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("electricity");

  // Hilux diesel transfere da mesma forma.
  await page.getByRole("link", { name: "Matemática", exact: true }).click();
  await page.getByRole("combobox", { name: "Modelo do veículo" }).selectOption("hilux-srx-2025");
  await page.getByRole("button", { name: "Aplicar condição ótima à simulação" }).click();
  await expect(page).toHaveURL(/\/simulation$/);
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("hilux-srx-2025");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("diesel-b-s10");

  // Corolla XEi preserva etanol.
  await page.getByRole("link", { name: "Matemática", exact: true }).click();
  await page.getByRole("combobox", { name: "Modelo do veículo" }).selectOption("corolla-xei-2025");
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("ethanol");
  await page.getByRole("button", { name: "Aplicar comparação à simulação" }).click();
  await expect(page).toHaveURL(/\/simulation$/);
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("corolla-xei-2025");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("ethanol");
  await expect(page.locator(".energy-results")).toContainText("Toyota Corolla XEi 2025");
  await expect(page.locator(".energy-results")).toContainText("Etanol hidratado");

  expect(errors).toEqual([]);
});

test("10a: falha de rede ao carregar GLB bloqueia simulação e exibe recuperação", async ({ page }) => {
  await page.route("**/vehicles/corolla-xei-2025.glb", (route) => route.abort("failed"));
  await page.goto("/simulation");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });

  await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
  await expect(page.locator(".overlay")).toContainText("Falha ao carregar", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeDisabled();
});

test("10b: GLB incompatível com o contrato do veículo selecionado bloqueia simulação", async ({ page }) => {
  const poloBytes = fs.readFileSync(path.join(process.cwd(), "public/vehicles/polo-highline-2025.glb"));
  await page.route("**/vehicles/corolla-xei-2025.glb", async (route) => {
    await route.fulfill({ status: 200, contentType: "model/gltf-binary", body: poloBytes });
  });
  await page.goto("/simulation");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });

  await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
  await expect(page.locator(".asset-warning")).toContainText("não corresponde ao contrato de Toyota Corolla XEi 2025", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeDisabled();
});

test("auditoria visual no navegador: Polo e Corolla em catálogo e simulação, temas claro e escuro e múltiplos ângulos", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/vehicles");
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await page.waitForTimeout(300);

  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);

    // Polo no catálogo: orbital, frontal e lateral
    await page.locator(".vehicle-studio__catalog article", { hasText: "Volkswagen Polo Highline 2025" }).getByRole("button").click();
    await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
    for (const [viewLabel, viewKey] of [["Orbital", "orbital"], ["Frontal", "front"], ["Lateral", "side"]] as const) {
      await page.getByRole("button", { name: viewLabel, exact: true }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${evidence}/catalog-polo-${theme}-${viewKey}.png` });
    }

    // Corolla no catálogo: orbital, frontal e lateral
    await page.locator(".vehicle-studio__catalog article", { hasText: "Toyota Corolla XEi 2025" }).getByRole("button").click();
    await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
    for (const [viewLabel, viewKey] of [["Orbital", "orbital"], ["Frontal", "front"], ["Lateral", "side"]] as const) {
      await page.getByRole("button", { name: viewLabel, exact: true }).click();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${evidence}/catalog-corolla-${theme}-${viewKey}.png` });
    }
  }

  // Simulação em ambos os temas e ângulos para Polo e Corolla
  await page.getByRole("link", { name: "Simulação", exact: true }).click();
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
    await page.getByRole("button", { name: "Traseira ¾", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${evidence}/simulation-polo-${theme}-rear.png`, fullPage: true });

    await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
    await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
    await page.getByRole("button", { name: "Frontal ¾", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${evidence}/simulation-corolla-${theme}-3q.png`, fullPage: true });
    await page.getByRole("button", { name: "Traseira ¾", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${evidence}/simulation-corolla-${theme}-rear.png`, fullPage: true });
  }
});
