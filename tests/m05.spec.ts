import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { loadContingencyScenario } from "../lib/navigation/contingency.ts";

test.beforeAll(() => fs.mkdirSync("docs/validation/evidence/m05", { recursive: true }));

test("M05: workspace map-first, contingência, alternativas, trânsito, 4 veículos, tema e mobile", async ({ page }) => {
  const errors: string[] = [];
  let expectSimulated503 = false;
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (expectSimulated503 && text.includes("503")) return;
    errors.push(`console.error: ${text}`);
  });
  page.on("response", (res) => {
    if (res.status() === 404) errors.push(`http404: ${res.url()}`);
  });

  const shopping = loadContingencyScenario("unijorge-salvador-shopping").directions;
  const parque = loadContingencyScenario("unijorge-parque-da-cidade").directions;

  // Simula respostas determinísticas do servidor para não depender de cota/disponibilidade externa na suíte base
  let routeCallCount = 0;
  await page.route("**/api/navigation/route", async (route) => {
    routeCallCount++;
    if (routeCallCount === 1) {
      // Primeira chamada simula resposta obsoleta lenta que deve ser descartada ao disparar nova consulta
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(shopping) });
      return;
    }
    if (routeCallCount === 2) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(parque) });
      return;
    }
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "ORS indisponível no ensaio de falha." }) });
  });

  await page.route("**/api/navigation/traffic-signals", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        available: true,
        signals: [{ osmId: 9001, coordinate: parque.routes[0].coordinates[25] }],
        note: "1 semáforo OSM simulado no corredor de teste.",
      }),
    });
  });

  await page.route("**/api/navigation/geocode*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results: [
          {
            label: "Parque da Cidade",
            address: "Parque da Cidade, Pituba, Salvador, BA",
            coordinates: [-38.4720876, -12.9999617],
            osmRef: "relation/20441303",
            source: "nominatim",
          },
        ],
      }),
    });
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/simulation?mode=planner");

  // Verifica remoção de Navegação POC da barra lateral
  await expect(page.getByRole("link", { name: "Navegação POC" })).toHaveCount(0);
  await expect(page.locator(".nav-planner__map canvas")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("Mapa vetorial 3D de Salvador ativo", {
    timeout: 45_000,
  });
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("Volkswagen Polo Highline 2025 pronto", {
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Vista esquemática 2D" }).click();
  await expect(page.locator(".nav-planner__map")).toHaveAttribute("data-map-view", "schematic");
  await expect(page.locator(".nav-planner__map")).toHaveAttribute(
    "aria-label",
    "Mapa esquemático 2D de planejamento de trajetos em Salvador",
  );
  await page.getByRole("button", { name: "Vista vetorial 3D" }).click();
  await expect(page.locator(".nav-planner__map")).toHaveAttribute("data-map-view", "vector");

  // Pesquisa geocodificada determinística e inversão de origem/destino
  await page.getByPlaceholder("Ex.: Farol da Barra, Itaigara…").fill("Parque");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.locator(".nav-planner__search-results")).toContainText("Parque da Cidade");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await page.getByRole("button", { name: "Inverter origem/destino" }).click();
  await page.getByRole("button", { name: "Inverter origem/destino" }).click();

  // Dispara consulta lenta (obsoleta, shopping 1-2 rotas) seguida imediatamente de nova consulta (parque 3 alternativas)
  const consultBtn = page.getByRole("button", { name: /Consultar rota no ORS|Atualizar consulta ORS/ });
  await consultBtn.click();
  await page.waitForTimeout(80);
  await page.getByRole("combobox", { name: "Destino sugerido" }).selectOption("parque-da-cidade");
  await consultBtn.click();
  await expect(page.locator(".nav-planner__alt-card")).toHaveCount(3, { timeout: 15_000 });
  // Aguarda além dos 600ms da resposta obsoleta para confirmar que não sobrescreve as 3 alternativas
  await page.waitForTimeout(700);
  await expect(page.locator(".nav-planner__alt-card")).toHaveCount(3);
  await expect(page.locator(".nav-planner__alternatives")).toContainText("Mais curta");
  await expect(page.locator(".nav-planner__alternatives")).toContainText("Mais econômica");

  // Falha na chamada #3 preserva a rota válida anterior sem limpar resultados
  const prevDist = await page.locator(".nav-planner__kpis").textContent();
  expectSimulated503 = true;
  await consultBtn.click();
  await expect(page.locator(".nav-planner__error")).toContainText("ORS indisponível no ensaio de falha.");
  expectSimulated503 = false;
  await expect(page.locator(".nav-planner__kpis")).toHaveText(prevDist ?? "");

  // Experimento 1 no navegador: mudança dinâmica de trânsito na mesma rota (sem nova chamada ORS)
  const kpiModerate = await page.locator(".nav-planner__kpis").textContent();
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-moderate-desktop.png" });

  await page.getByRole("radio", { name: "Intenso (pico)" }).click();
  await expect(page.locator(".nav-planner__kpis")).not.toHaveText(kpiModerate ?? "");
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-intense-desktop.png" });

  await page.getByRole("radio", { name: "Livre" }).click();
  await expect(page.locator(".nav-planner__kpis")).not.toHaveText(kpiModerate ?? "");

  // Troca de veículo para BYD Dolphin (elétrico) e verifica energia da rede + GLB
  await page.getByRole("combobox", { name: "Veículo do trajeto" }).selectOption("byd-dolphin-gs-2025");
  await expect(page.getByRole("combobox", { name: "Fonte energética do trajeto" })).toHaveValue("electricity");
  await expect(page.locator(".nav-planner__breakdown")).toContainText("Energia da rede");
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("BYD Dolphin GS 2025 pronto", {
    timeout: 30_000,
  });

  // Preço inválido preserva última avaliação válida
  const kpiBeforeInvalidPrice = await page.locator(".nav-planner__kpis").textContent();
  await page.getByRole("spinbutton", { name: "Preço energético do trajeto" }).fill("-5");
  await expect(page.getByText(/preço finito e não negativo/)).toBeVisible();
  await expect(page.locator(".nav-planner__kpis")).toHaveText(kpiBeforeInvalidPrice ?? "");
  await page.getByRole("spinbutton", { name: "Preço energético do trajeto" }).fill("0.87773");

  // Volta ao Polo e inspeciona abas Trechos, Paradas e 3D/M06
  await page.getByRole("combobox", { name: "Veículo do trajeto" }).selectOption("polo-highline-2025");
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("Volkswagen Polo Highline 2025 pronto", {
    timeout: 30_000,
  });

  await page.getByRole("tab", { name: /Trechos/ }).click();
  await expect(page.locator(".nav-planner__segment-card").first()).toBeVisible();
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-segments.png" });

  await page.getByRole("tab", { name: /Paradas/ }).click();
  await expect(page.locator(".nav-planner__stop-list")).toContainText("Semáforo OSM");

  await page.getByRole("tab", { name: /3D e M06/ }).click();
  await page.getByRole("button", { name: "Meio" }).click();
  await page.getByRole("button", { name: "Aproximar veículo" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Confirmar plano para M06" }).click();
  await expect(page.locator(".nav-planner__notice")).toContainText("Plano confirmado para o M06");
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-3d-vehicle.png" });

  // Recolhe painel no desktop e verifica preservação de canvas na troca de tema
  await page.evaluate(() => {
    (window as unknown as { __m05MapCanvas: Element | null }).__m05MapCanvas =
      document.querySelector(".nav-planner__map canvas");
  });
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await page.waitForTimeout(1000);
  const sameCanvas = await page.evaluate(
    () =>
      document.querySelector(".nav-planner__map canvas") ===
      (window as unknown as { __m05MapCanvas: Element | null }).__m05MapCanvas,
  );
  expect(sameCanvas).toBe(true);
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-dark-desktop.png" });

  // Contingência offline funciona sem rede ORS
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  await page.getByRole("tab", { name: "Planejar" }).click();
  await page.getByRole("combobox", { name: "Contingência offline" }).selectOption("unijorge-salvador-shopping");
  await expect(page.locator(".nav-planner__notice")).toContainText("Contingência offline ativa");

  // Layout mobile sem overflow horizontal
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-mobile.png" });

  // Transfere trecho para o laboratório matemático (/mathematics)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("tab", { name: /Trechos/ }).click();
  await page.getByRole("button", { name: "Estudar trecho no laboratório" }).first().click();
  await expect(page).toHaveURL(/\/mathematics$/);
  await expect(page.locator(".math-lab__route-origin")).toContainText("ORIGEM DO TRECHO NA ROTA");
  await expect(page.locator(".math-lab__route-origin")).toContainText("COMPOSIÇÃO MATEMÁTICA DA VIAGEM");
  await expect(page.locator(".math-graph__plot svg")).toBeVisible();
  await page.screenshot({ path: "docs/validation/evidence/m05/math-segment-transfer.png", fullPage: true });

  expect(errors).toEqual([]);
});

test("M05: proteção contra alterações silenciosas de simulação uniforme em andamento", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/simulation");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect.poll(async () => Number(await page.getByRole("progressbar", { name: "Progresso do percurso" }).getAttribute("aria-valuenow"))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pausar" }).click();

  await page.getByRole("tab", { name: "Planejamento em Salvador" }).click();
  await expect(page.getByText(/Simulação uniforme em andamento\/pausada preservada/)).toBeVisible();
  await page.getByRole("combobox", { name: "Veículo do trajeto" }).selectOption("corolla-xei-2025");

  await page.getByRole("tab", { name: "Simulação uniforme 3D" }).click();
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("polo-highline-2025");
  await expect(page.getByRole("button", { name: "Retomar" })).toBeEnabled();
});

test("M05: modo esquemático offline mantém rota e marcadores visíveis", async ({ page }) => {
  await page.route("**://tiles.openfreemap.org/**", (route) => route.abort());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/simulation?mode=planner");

  await expect(page.locator(".nav-planner__map canvas")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("combobox", { name: "Contingência offline" }).selectOption("unijorge-salvador-shopping");
  await expect(page.locator(".nav-planner__kpis")).toContainText("8,53 km");
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText(
    "Base cartográfica indisponível; exibindo rota e paradas locais",
    { timeout: 30_000 },
  );
  await expect(page.locator(".nav-planner__vehicle-marker")).toBeVisible();
  await expect(page.getByText("Parada simulada", { exact: true })).toBeVisible();

  const mapCanvas = await page.locator(".nav-planner__map canvas").screenshot();
  const visibleMapColors = await page.evaluate(async (imageBase64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${imageBase64}`;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível inspecionar o canvas do mapa.");
    context.drawImage(image, 0, 0);

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const counts = { route: 0, origin: 0, destination: 0, simulatedStop: 0 };
    for (let i = 0; i < pixels.length; i += 4) {
      const red = pixels[i];
      const green = pixels[i + 1];
      const blue = pixels[i + 2];
      const alpha = pixels[i + 3];
      if (alpha <= 180) continue;
      if (red > green * 1.35 && green > 40 && green < 180 && blue < 80) counts.route++;
      if (red < 50 && green > 80 && blue > 70 && blue < 150) counts.origin++;
      if (red > 120 && green < 90 && blue < 90) counts.destination++;
      if (red > 80 && red < 170 && green < 100 && blue > 150) counts.simulatedStop++;
    }
    return counts;
  }, mapCanvas.toString("base64"));

  expect(visibleMapColors.route).toBeGreaterThan(100);
  expect(visibleMapColors.origin).toBeGreaterThan(0);
  expect(visibleMapColors.destination).toBeGreaterThan(0);
  expect(visibleMapColors.simulatedStop).toBeGreaterThan(0);

  await page.getByRole("tab", { name: "3D e M06" }).click();
  await page.getByRole("button", { name: "Aproximar veículo" }).click();
  await expect(page.locator(".nav-planner__vehicle-marker")).toBeHidden();
});
