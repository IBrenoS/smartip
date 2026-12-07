import { expect, test } from "@playwright/test";
import { loadContingencyScenario } from "../lib/navigation/contingency.ts";
import fs from "node:fs";

const directions = loadContingencyScenario("unijorge-salvador-shopping").directions;

test("M05: condições, resultados e curva aparecem juntos no desktop; gráfico cabe no mobile", async ({ page }) => {
  fs.mkdirSync("docs/validation/evidence/m05", { recursive: true });
  for (const [width, height] of [[1440, 900], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/mathematics");
    const config = await page.locator(".math-lab__config").boundingBox();
    const results = await page.locator(".math-lab__solution-main").boundingBox();
    const graph = await page.locator(".math-lab__graph-section svg").boundingBox();
    console.log(`M05 layout ${width}x${height}: config=${JSON.stringify(config)} results=${JSON.stringify(results)} graph=${JSON.stringify(graph)}`);
    await page.screenshot({ path: `docs/validation/evidence/m05/final-light-${width}-viewport.png` });
    expect(config && results && graph).toBeTruthy();
    expect(config!.x + config!.width).toBeLessThan(results!.x);
    expect(graph!.y).toBeLessThan(height);
    expect(graph!.y + graph!.height).toBeLessThanOrEqual(height);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mathematics");
  await expect(page.locator(".math-lab__graph-section svg")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "docs/validation/evidence/m05/final-light-390-full.png", fullPage: true });
});

test("M05: resumos não transformam percentual indisponível em zero nem isolam ótimo constante", async ({ page }) => {
  await page.goto("/mathematics");
  await page.getByRole("spinbutton", { name: "Distância da viagem" }).fill("0");
  await page.getByRole("link", { name: "Visão geral", exact: true }).click();
  await expect(page.locator(".overview__curve-metrics")).toContainText("Toda a faixa admissível");
  await expect(page.locator(".overview__curve-metrics")).toContainText("Indisponível");
  await expect(page.locator(".overview__curve-metrics")).not.toContainText("0%");
  await page.getByRole("link", { name: "Comparação", exact: true }).click();
  await expect(page.locator(".overview__scenario").first()).toContainText("Toda a faixa admissível");
});

for (const change of ["veículo", "combustível", "trânsito", "preço"] as const) {
  test(`M05: resposta ORS atrasada usa ${change} atualizado`, async ({ page }) => {
    let releaseRoute!: () => void;
    const routeGate = new Promise<void>((resolve) => { releaseRoute = resolve; });
    let routeStarted!: () => void;
    const started = new Promise<void>((resolve) => { routeStarted = resolve; });
    await page.route("**/api/navigation/route", async (route) => {
      routeStarted();
      await routeGate;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(directions) });
    });
    await page.route("**/api/navigation/traffic-signals", (route) => route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ available: true, signals: [], note: "Nenhum semáforo OSM; paradas simuladas." }),
    }));
    await page.goto("/simulation");
    await page.getByRole("button", { name: "Buscar trajetos" }).click();
    await started;
    if (change === "veículo") {
      await page.getByRole("combobox", { name: "Veículo do trajeto" }).selectOption("byd-dolphin-gs-2025");
      await expect(page.getByRole("combobox", { name: "Combustível ou energia do trajeto" })).toHaveValue("electricity");
    } else if (change === "combustível") {
      await page.getByRole("combobox", { name: "Combustível ou energia do trajeto" }).selectOption("ethanol");
    } else if (change === "trânsito") {
      await page.getByRole("radio", { name: /Intenso|Pico/ }).click();
    } else {
      await page.getByRole("spinbutton", { name: "Preço energético do trajeto" }).fill("0");
    }
    releaseRoute();
    await expect(page.locator(".nav-planner__kpis")).toBeVisible();
    await page.getByRole("tab", { name: "Explorar trajeto" }).click();
    await expect(page.getByRole("button", { name: "Confirmar plano da viagem" })).toBeEnabled();
    await page.getByRole("button", { name: "Confirmar plano da viagem" }).click();
    await expect(page.locator(".nav-planner__notice")).toContainText("Plano da viagem confirmado");
    await page.getByRole("link", { name: "Comparação", exact: true }).click();
    if (change === "veículo") await expect(page.locator("body")).toContainText("BYD Dolphin");
    if (change === "combustível") await expect(page.locator("body")).toContainText("Etanol");
    if (change === "trânsito") await expect(page.locator("body")).toContainText("Trânsito intenso · pico");
    if (change === "preço") await expect(page.locator("body")).toContainText("R$ 0,00 → R$ 0,00");
  });
}

test("M05: combinação nova incalculável mantém o último trajeto válido", async ({ page }) => {
  const oversized = structuredClone(directions);
  oversized.routes[0].distanceM = 1e100;
  let releaseRoute!: () => void;
  const gate = new Promise<void>((resolve) => { releaseRoute = resolve; });
  let routeStarted!: () => void;
  const started = new Promise<void>((resolve) => { routeStarted = resolve; });
  await page.route("**/api/navigation/route", async (route) => {
    routeStarted();
    await gate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(oversized) });
  });
  await page.goto("/simulation");
  await page.getByRole("combobox", { name: "Contingência offline" }).selectOption("unijorge-salvador-shopping");
  await expect(page.locator(".nav-planner__route-identity")).toContainText("Unijorge · Campus Paralela → Salvador Shopping");
  const before = await page.locator(".nav-planner__route-identity").textContent();
  await page.getByRole("button", { name: "Buscar trajetos" }).click();
  await started;
  await page.getByRole("spinbutton", { name: "Preço energético do trajeto" }).fill("1e213");
  releaseRoute();
  await expect(page.locator(".nav-planner__error").first()).toContainText("A nova rota não pode ser calculada");
  await expect(page.locator(".nav-planner__route-identity")).toHaveText(before ?? "");
});

for (const signals of ["atrasados", "indisponíveis", "ausentes"] as const) {
  test(`M05: semáforos ${signals} consolidam antes da confirmação`, async ({ page }) => {
    let releaseSignals!: () => void;
    const gate = new Promise<void>((resolve) => { releaseSignals = resolve; });
    await page.route("**/api/navigation/route", (route) => route.fulfill({
      status: 200, contentType: "application/json", body: JSON.stringify(directions),
    }));
    await page.route("**/api/navigation/traffic-signals", async (route) => {
      await gate;
      if (signals === "indisponíveis") {
        await route.fulfill({ status: 503, body: "indisponível" });
      } else {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
          available: true,
          signals: signals === "ausentes" ? [] : [{ osmId: 9051, coordinate: directions.routes[0].coordinates[25] }],
          note: signals === "ausentes" ? "Nenhum semáforo OSM; utilizando paradas simuladas." : "Semáforos OSM consolidados.",
        }) });
      }
    });
    await page.goto("/simulation");
    await page.getByRole("button", { name: "Buscar trajetos" }).click();
    await expect(page.locator(".nav-planner__kpis")).toBeVisible();
    await page.getByRole("tab", { name: "Explorar trajeto" }).click();
    await expect(page.getByRole("button", { name: "Confirmar plano da viagem" })).toBeDisabled();
    await expect(page.getByText(/Carregando semáforos e consolidando paradas/)).toBeVisible();
    releaseSignals();
    await expect(page.getByRole("button", { name: "Confirmar plano da viagem" })).toBeEnabled();
    if (signals !== "atrasados") {
      await page.getByRole("tab", { name: "Paradas" }).click();
      await expect(page.locator(".nav-planner__section")).toContainText("paradas simuladas");
      await page.getByRole("tab", { name: "Explorar trajeto" }).click();
    }
    await page.getByRole("button", { name: "Confirmar plano da viagem" }).click();
    await expect(page.locator(".nav-planner__notice")).toContainText("Plano da viagem confirmado");
  });
}

test("M05: substituição de rota descarta semáforos antigos e preserva plano confirmado", async ({ page }) => {
  const other = loadContingencyScenario("unijorge-parque-da-cidade").directions;
  let routeCalls = 0;
  let signalCalls = 0;
  let releaseOld!: () => void;
  const oldGate = new Promise<void>((resolve) => { releaseOld = resolve; });
  await page.route("**/api/navigation/route", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify(++routeCalls === 1 ? directions : other),
  }));
  await page.route("**/api/navigation/traffic-signals", async (route) => {
    const call = ++signalCalls;
    if (call === 2) await oldGate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      available: true,
      signals: call === 2 ? [{ osmId: 1111, coordinate: directions.routes[0].coordinates[25] }] : [],
      note: call === 2 ? "Semáforo da rota antiga" : "Nenhum semáforo OSM; paradas simuladas.",
    }) });
  });
  await page.goto("/simulation");
  await page.getByRole("button", { name: "Buscar trajetos" }).click();
  await page.getByRole("tab", { name: "Explorar trajeto" }).click();
  await expect(page.getByRole("button", { name: "Confirmar plano da viagem" })).toBeEnabled();
  await page.getByRole("button", { name: "Confirmar plano da viagem" }).click();
  await page.getByRole("tab", { name: "Planejar" }).click();
  await page.getByRole("button", { name: "Buscar trajetos" }).click();
  await expect(page.locator(".nav-planner__kpis")).toBeVisible();
  await page.getByRole("button", { name: "Buscar trajetos" }).click();
  releaseOld();
  await page.getByRole("tab", { name: "Paradas" }).click();
  await expect(page.locator(".nav-planner__section")).not.toContainText("Semáforo da rota antiga");
  await page.getByRole("link", { name: "Comparação", exact: true }).click();
  await expect(page.locator("body")).toContainText("Viagem confirmada");
  await expect(page.locator("body")).toContainText("Unijorge · Campus Paralela");
});
