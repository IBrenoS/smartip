import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { loadContingencyScenario } from "../lib/navigation/contingency.ts";

test.beforeAll(() => fs.mkdirSync("docs/validation/evidence/m05", { recursive: true }));

test("M05: experiência consolidada map-first, integridade de rota, persistência, unidade elétrica e responsividade", async ({
  page,
}) => {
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
    if (res.status() === 404 && !res.url().includes("/presentation")) {
      errors.push(`http404: ${res.url()}`);
    }
  });

  const shopping = loadContingencyScenario("unijorge-salvador-shopping").directions;
  const parque = loadContingencyScenario("unijorge-parque-da-cidade").directions;

  let routeCallCount = 0;
  await page.route("**/api/navigation/route", async (route) => {
    routeCallCount++;
    if (routeCallCount === 1) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(shopping) });
      return;
    }
    if (routeCallCount === 2) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(parque) });
      return;
    }
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "ORS indisponível no ensaio de falha." }),
    });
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
  // Simulação abre diretamente em Planejamento em Salvador (sem precisar de ?mode=planner)
  await page.goto("/simulation");

  // Sem referências a milestones, POC ou Apresentação na interface pública
  await expect(page.getByRole("link", { name: "Apresentação" })).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/\bM05\b|\bM06\b|\bPOC\b/);

  await expect(page.locator(".nav-planner__map canvas")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("Mapa vetorial 3D de Salvador ativo", {
    timeout: 45_000,
  });
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("Volkswagen Polo Highline 2025 pronto", {
    timeout: 30_000,
  });

  await page.getByRole("button", { name: "Vista esquemática 2D" }).click();
  await expect(page.locator(".nav-planner__map")).toHaveAttribute("data-map-view", "schematic");
  await page.getByRole("button", { name: "Vista vetorial 3D" }).click();
  await expect(page.locator(".nav-planner__map")).toHaveAttribute("data-map-view", "vector");

  // Pesquisa geocodificada determinística e inversão de origem/destino
  await page.getByPlaceholder("Ex.: Farol da Barra, Itaigara…").fill("Parque");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.locator(".nav-planner__search-results")).toContainText("Parque da Cidade");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await page.getByRole("button", { name: "Inverter origem/destino" }).click();
  await page.getByRole("button", { name: "Inverter origem/destino" }).click();

  // Resposta obsoleta #1 descartada ao alterar destino durante consulta e disparar consulta #2
  const consultBtn = page.getByRole("button", { name: /Buscar trajetos|Buscando trajetos/ });
  await consultBtn.click();
  await page.waitForTimeout(80);
  await page.getByRole("combobox", { name: "Destino sugerido" }).selectOption("parque-da-cidade");
  // Alterar destino durante consulta cancela a requisição em andamento
  await consultBtn.click();
  await expect(page.locator(".nav-planner__alt-card")).toHaveCount(3, { timeout: 15_000 });
  await page.waitForTimeout(700);
  await expect(page.locator(".nav-planner__alt-card")).toHaveCount(3);
  await expect(page.locator(".nav-planner__alternatives")).toContainText("Mais curta");
  await expect(page.locator(".nav-planner__alternatives")).toContainText("Mais econômica");
  await expect(page.locator(".nav-planner__route-identity")).toContainText(
    "Unijorge · Campus Paralela → Parque da Cidade",
  );

  // Integridade das rotas: alterar destino em edição SEM consultar mantém identidade, snap distances e bloqueia confirmação
  const snapTextBefore = await page.getByText(/Acesso viário/).textContent();
  await page.getByRole("combobox", { name: "Destino sugerido" }).selectOption("mercado-modelo");
  await expect(page.locator(".nav-planner__route-identity--stale")).toContainText(
    "Trajeto exibido: Unijorge · Campus Paralela → Parque da Cidade",
  );
  await expect(page.locator(".nav-planner__route-identity--stale")).toContainText("Mercado Modelo");
  await expect(page.getByText(/Acesso viário/)).toHaveText(snapTextBefore ?? "");

  await page.getByRole("tab", { name: "Explorar trajeto" }).click();
  await expect(page.getByRole("button", { name: "Confirmar plano da viagem" })).toBeDisabled();
  await expect(page.getByText(/Origem ou destino alterados/)).toBeVisible();

  // Restaura o destino correspondente à rota exibida e verifica que confirmação reabilita
  await page.getByRole("tab", { name: "Planejar" }).click();
  await page.getByRole("combobox", { name: "Destino sugerido" }).selectOption("parque-da-cidade");
  await expect(page.locator(".nav-planner__route-identity--stale")).toHaveCount(0);

  // Falha na chamada #3 preserva a rota válida anterior sem limpar resultados
  const prevDist = await page.locator(".nav-planner__kpis").textContent();
  expectSimulated503 = true;
  await consultBtn.click();
  await expect(page.locator(".nav-planner__error")).toContainText("ORS indisponível no ensaio de falha.");
  expectSimulated503 = false;
  await expect(page.locator(".nav-planner__kpis")).toHaveText(prevDist ?? "");

  // Mudança dinâmica de trânsito na mesma rota (sem nova chamada ORS)
  const kpiModerate = await page.locator(".nav-planner__kpis").textContent();
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-moderate-desktop.png" });
  await page.getByRole("radio", { name: "Intenso (pico)" }).click();
  await expect(page.locator(".nav-planner__kpis")).not.toHaveText(kpiModerate ?? "");
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-intense-desktop.png" });

  // Troca de veículo para BYD Dolphin (elétrico) + seleção de alternativa #2 + validação de preço extremo
  await page.locator(".nav-planner__alt-card").nth(1).click();
  await page.getByRole("combobox", { name: "Veículo do trajeto" }).selectOption("byd-dolphin-gs-2025");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia do trajeto" })).toHaveValue("electricity");
  await expect(page.locator(".nav-planner__breakdown")).toContainText("Energia da rede");
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("BYD Dolphin GS 2025 pronto", {
    timeout: 30_000,
  });

  // Preço extremo 1.5e308 e negativo -5 no planejador preservam última avaliação válida sem exceção em useMemo
  const kpiBeforeInvalidPrice = await page.locator(".nav-planner__kpis").textContent();
  await page.getByRole("spinbutton", { name: "Preço energético do trajeto" }).fill("1.5e308");
  await expect(page.getByText(/fora da faixa numérica calculável/)).toBeVisible();
  await expect(page.locator(".nav-planner__kpis")).toHaveText(kpiBeforeInvalidPrice ?? "");

  await page.getByRole("spinbutton", { name: "Preço energético do trajeto" }).fill("-5");
  await expect(page.getByText(/preço finito e não negativo/)).toBeVisible();
  await expect(page.locator(".nav-planner__kpis")).toHaveText(kpiBeforeInvalidPrice ?? "");
  await page.getByRole("spinbutton", { name: "Preço energético do trajeto" }).fill("0.87773");

  // Confirma viagem elétrica (kWh) na aba Explorar trajeto
  await page.getByRole("tab", { name: "Explorar trajeto" }).click();
  await page.getByRole("button", { name: "Confirmar plano da viagem" }).click();
  await expect(page.locator(".nav-planner__notice")).toContainText("Plano da viagem confirmado");
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-3d-vehicle.png" });

  // Preservação da viagem ao navegar entre páginas e verificação de unidade elétrica em /mathematics com estudo de combustão
  const kpiSnapshot = await page.locator(".nav-planner__kpis").textContent();
  await page.getByRole("link", { name: "Visão geral", exact: true }).click();
  await expect(page.locator(".overview__scenario").first()).toContainText("BYD Dolphin GS 2025");
  await expect(page.locator(".overview__scenario").first()).toContainText("kWh");

  await page.getByRole("link", { name: "Comparação", exact: true }).click();
  await expect(page.locator("body")).toContainText("Viagem confirmada");
  await expect(page.locator("body")).toContainText("kWh");

  await page.getByRole("link", { name: "Matemática", exact: true }).click();
  // Estudo atual está no Polo (gasolina, L), mas o resumo do plano confirmado DEVE mostrar kWh (nunca L!)
  await expect(page.locator(".math-lab__statement")).toContainText("Polo");
  await expect(page.locator(".math-lab__route-origin")).toContainText("Plano da viagem confirmado");
  await expect(page.locator(".math-lab__route-origin")).toContainText("kWh");
  await expect(page.locator(".math-lab__route-origin")).not.toContainText(/\d\s*L\b/);

  // Volta para Simulação e confirma preservação integral da viagem, alternativa e veículo
  await page.getByRole("link", { name: "Simulação", exact: true }).click();
  await expect(page.locator(".nav-planner__kpis")).toHaveText(kpiSnapshot ?? "");
  await expect(page.getByRole("combobox", { name: "Veículo do trajeto" })).toHaveValue("byd-dolphin-gs-2025");
  await expect(page.locator(".nav-planner__alt-card").nth(1)).toHaveClass(/nav-planner__alt-card--active/);

  // Continuidade mapa -> estudo de trecho -> variação do trecho -> voltar à viagem
  await page.getByRole("tab", { name: /Trechos/ }).click();
  await expect(page.locator(".nav-planner__segment-card").first()).toBeVisible();
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-segments.png" });
  await page.getByRole("button", { name: "Estudar trecho no laboratório" }).first().click();
  await expect(page).toHaveURL(/\/mathematics$/);
  await expect(page.locator(".math-lab__route-origin")).toContainText("ORIGEM DO TRECHO NA ROTA");
  await expect(page.locator(".math-lab__route-origin")).toContainText("COMPOSIÇÃO ENERGÉTICA DA VIAGEM COMPLETA");
  await page.screenshot({ path: "docs/validation/evidence/m05/math-segment-transfer.png", fullPage: true });

  // Editar um parâmetro no estudo importado identifica-o como variação do trecho original
  await page.getByRole("spinbutton", { name: "Distância da viagem" }).fill("50");
  await expect(page.locator(".math-lab__route-origin")).toContainText("VARIAÇÃO DO TRECHO ORIGINAL");
  await expect(page.locator(".math-lab__route-origin")).toContainText("Parâmetros modificados");
  await page.getByRole("button", { name: "Voltar à viagem" }).first().click();
  await expect(page).toHaveURL(/\/simulation$/);
  await expect(page.locator(".nav-planner__kpis")).toHaveText(kpiSnapshot ?? "");

  // Volta ao Polo e inspeciona tema escuro + preservação de canvas + mobile 390 + 1920x1080
  await page.getByRole("tab", { name: "Planejar" }).click();
  await page.getByRole("combobox", { name: "Veículo do trajeto" }).selectOption("polo-highline-2025");
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("Volkswagen Polo Highline 2025 pronto", {
    timeout: 30_000,
  });

  await page.evaluate(() => {
    (window as unknown as { __m05MapCanvas: Element | null }).__m05MapCanvas =
      document.querySelector(".nav-planner__map canvas");
  });
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await page.waitForTimeout(800);
  const sameCanvas = await page.evaluate(
    () =>
      document.querySelector(".nav-planner__map canvas") ===
      (window as unknown as { __m05MapCanvas: Element | null }).__m05MapCanvas,
  );
  expect(sameCanvas).toBe(true);
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-dark-desktop.png" });

  // Verifica 1920x1080 sem overflow
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1920);

  // Verifica 390x844 mobile sem overflow
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "docs/validation/evidence/m05/planner-mobile.png" });

  expect(errors).toEqual([]);
});

test("M05: independência entre planejamento em Salvador e execução em andamento no experimento uniforme", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/simulation?mode=uniform");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect
    .poll(async () => Number(await page.getByRole("progressbar", { name: "Progresso do percurso" }).getAttribute("aria-valuenow")))
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pausar" }).click();

  await page.getByRole("tab", { name: "Planejamento em Salvador" }).click();
  await page.getByRole("combobox", { name: "Veículo do trajeto" }).selectOption("corolla-xei-2025");

  await page.getByRole("tab", { name: "Experimento de movimento uniforme" }).click();
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("polo-highline-2025");
  await expect(page.getByRole("button", { name: "Retomar" })).toBeEnabled();
});

test("M05: modo esquemático offline mantém rota e marcadores visíveis", async ({ page }) => {
  await page.route("**://tiles.openfreemap.org/**", (route) => route.abort());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/simulation");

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

  await page.getByRole("tab", { name: "Explorar trajeto" }).click();
  await page.getByRole("button", { name: "Aproximar veículo" }).click();
  await expect(page.locator(".nav-planner__vehicle-marker")).toBeHidden();
});
