import { expect, test } from "@playwright/test";
import { COMMERCIAL_PROFILES, MARKET_PRICES } from "../lib/scientific-market-data.ts";
import { evaluateStudy } from "../lib/math-study.ts";

type Page = import("@playwright/test").Page;
const field = (page: Page, name: string) => page.getByRole("spinbutton", { name });
const summary = (page: Page) => page.locator(".math-lab__solution");
const superDigits: Readonly<Record<string, string>> = { "-": "⁻", "+": "⁺", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const number = (value: number, digits = 4) => value !== 0 && (Math.abs(value) < .001 || Math.abs(value) >= 1e6)
  ? value.toExponential(3).replace(/^([^e]+)e([+-]?\d+)$/, (_, mantissa: string, exponent: string) => `${Number(mantissa).toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} × 10${[...exponent].map((digit) => superDigits[digit] ?? digit).join("")}`)
  : value.toLocaleString("pt-BR", { maximumFractionDigits: digits });

for (const profile of COMMERCIAL_PROFILES) for (const source of profile.sources) {
  test(`M03: presets preservam ${profile.id} / ${source}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/mathematics");
    await page.getByRole("combobox", { name: "Modelo do veículo" }).selectOption(profile.id);
    await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption(source);
    await field(page, "Distância da viagem").fill("123");
    await page.getByText("Preço e origem dos dados").click();
    await field(page, source === "electricity" ? "Tarifa elétrica" : "Preço do combustível").fill("2.75");
    for (const [button, expectedText] of [["Mínimo no interior", "Ponto crítico interior"], ["Mínimo na fronteira inferior", "fronteira inferior"], ["Mínimo na fronteira superior", "fronteira superior"]]) {
      await page.getByRole("button", { name: button }).click();
      await expect(summary(page)).toContainText(expectedText);
      await expect(page.getByRole("combobox", { name: "Modelo do veículo" })).toHaveValue(profile.id);
      await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue(source);
      await expect(field(page, "Distância da viagem")).toHaveValue("123");
      await expect(field(page, source === "electricity" ? "Tarifa elétrica" : "Preço do combustível")).toHaveValue("2.75");
      const expected = evaluateStudy({ profileId: profile.id, source, distanceKm: 123, price: 2.75,
        referenceKmh: Number(await field(page, "Velocidade de comparação").inputValue()),
        minKmh: Number(await field(page, "Velocidade mínima").inputValue()), maxKmh: Number(await field(page, "Velocidade máxima").inputValue()) });
      await expect(summary(page)).toContainText(number(expected.minimum.speedKmh, 2));
    }
    expect(errors).toEqual([]);
  });
}

test("M03: rascunho inválido preserva veículo, fonte, unidade e números confirmados", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/mathematics");
  const original = await summary(page).textContent();
  await field(page, "Distância da viagem").fill("");
  await expect(field(page, "Distância da viagem")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Informe uma distância finita e não negativa.")).toBeVisible();
  await page.getByRole("combobox", { name: "Modelo do veículo" }).selectOption("byd-dolphin-gs-2025");
  await expect(page.locator(".math-lab__header")).toContainText("Polo");
  await expect(page.locator(".math-lab__header")).not.toContainText("BYD");
  await expect(page.locator("#math-formulation")).toContainText("Polo");
  await expect(page.locator(".math-lab__chart-top")).toContainText("L");
  await expect(summary(page)).toHaveText(original ?? "");
  await page.getByRole("button", { name: "Mínimo no interior" }).click();
  await expect(page.getByText(/Nenhum valor foi descartado/)).toBeVisible();
  await expect(field(page, "Distância da viagem")).toHaveValue("");
  await field(page, "Distância da viagem").fill("100");
  await expect(page.locator(".math-lab__header")).toContainText("BYD Dolphin");
  await expect(page.locator("#math-formulation")).toContainText("BYD Dolphin");
  await expect(page.locator(".math-lab__chart-top")).toContainText("kWh");
  await expect(summary(page)).toContainText("kWh");
  await expect(field(page, "Distância da viagem")).toBeFocused();
  expect(errors).toEqual([]);
});

test("M03: erros específicos, atualização imediata e resolução numérica", async ({ page }) => {
  await page.goto("/mathematics");
  const initial = await summary(page).textContent();
  await field(page, "Distância da viagem").fill("200");
  await expect(summary(page)).not.toHaveText(initial ?? "");
  await field(page, "Velocidade de comparação").fill("0");
  await expect(page.getByText("Informe uma velocidade de comparação positiva.")).toBeVisible();
  await field(page, "Velocidade de comparação").fill("200");
  await expect(page.getByText("A velocidade de comparação deve estar dentro da faixa analisada.")).toBeVisible();
  await field(page, "Velocidade de comparação").fill("80");
  await field(page, "Velocidade mínima").fill("200");
  await expect(page.getByText("A velocidade mínima não pode superar a máxima.")).toBeVisible();
  await field(page, "Velocidade mínima").fill("20");
  await page.getByText("Preço e origem dos dados").click();
  await field(page, "Preço do combustível").fill("-1");
  await expect(page.getByText("Informe um preço finito e não negativo.")).toBeVisible();
  await field(page, "Preço do combustível").fill("1e308");
  await expect(page.locator(".math-lab__error")).toContainText("fora da faixa numérica calculável");
  await expect(field(page, "Preço do combustível")).toHaveAttribute("aria-invalid", "true");
  await field(page, "Preço do combustível").fill("6");
  const expected = evaluateStudy({ profileId: COMMERCIAL_PROFILES[0].id, source: COMMERCIAL_PROFILES[0].sources[0], distanceKm: 200, referenceKmh: 80, minKmh: 20, maxKmh: 140, price: 6 });
  await expect(page.locator("#math-derivative")).toContainText(number(expected.reference.first.total, 8));
  await expect(page.locator("#math-second")).toContainText(number(expected.critical.mathematicalSpeedKmh === null ? 0 : expected.distanceKm * (2 * expected.coefficients.b + 2 * expected.coefficients.c / expected.critical.mathematicalSpeedKmh ** 3), 8));
  await expect(page.locator("#math-extremes table tbody tr")).toHaveCount(3);
});

test("M03: seis perspectivas, consulta do motor e casos especiais", async ({ page }) => {
  await page.goto("/mathematics");
  const expected = evaluateStudy({ profileId: COMMERCIAL_PROFILES[0].id, source: COMMERCIAL_PROFILES[0].sources[0], distanceKm: 100, referenceKmh: 80, minKmh: 20, maxKmh: 140, price: MARKET_PRICES[COMMERCIAL_PROFILES[0].sources[0]].value });
  const probes = [
    ["Consumo", "Consumo total Q(v)", "Q representa", expected.reference.totalQuantity],
    ["Consumo", "Consumo por quilômetro q(v)", "q mede", expected.reference.specificQuantity],
    ["Derivadas", "Primeira derivada Q′(v)", "Q′ negativo", expected.reference.first.total],
    ["Derivadas", "Segunda derivada Q″(v)", "Q″ positivo", expected.reference.second.total],
    ["Tempo e custo", "Tempo T(v)", "T(v) = d/v", expected.reference.durationH],
    ["Tempo e custo", "Custo K(v)", "K(v) = pQ(v)", expected.reference.cost],
  ] as const;
  for (const [group, option, explanation, value] of probes) {
    await page.getByRole("group", { name: "Grupos de funções" }).getByRole("button", { name: group }).click();
    await page.getByRole("button", { name: option }).click();
    await expect(page.locator(".math-lab__behavior")).toContainText(explanation);
    await expect(page.locator(".math-graph__readout")).toContainText(number(value, 6));
  }
  await page.getByRole("slider", { name: /Velocidade consultada/ }).fill("100");
  await expect(page.locator(".math-graph__readout")).toContainText("100 km/h");
  await page.getByRole("button", { name: "Voltar à comparação" }).click();
  await expect(page.locator(".math-graph__readout")).toContainText("80 km/h");
  await field(page, "Distância da viagem").fill("0");
  await expect(page.locator("#math-critical")).toContainText("q ainda possui ponto crítico próprio");
  await expect(page.locator("#math-model")).toContainText("q(v) continua variável");
  await field(page, "Velocidade de comparação").fill("20");
  await field(page, "Velocidade máxima").fill("20");
  await expect(summary(page)).toContainText("Única velocidade admissível; Q é constante no domínio, sem ótimo isolado.");
  await expect(page.locator(".math-graph__markers")).not.toContainText("Ótimo energético");
  await expect(page.locator("#math-result")).toContainText("não há velocidade ótima isolada");
  await field(page, "Velocidade máxima").fill("140");
  await field(page, "Velocidade de comparação").fill("80");
  await page.getByText("Preço e origem dos dados").click();
  await field(page, "Preço do combustível").fill("0");
  await expect(page.locator(".math-lab__result-grid")).toContainText("Indisponível");
  await expect(page.locator(".math-lab__behavior")).toContainText("preço zero");
  await field(page, "Distância da viagem").fill("100");
  await field(page, "Velocidade de comparação").fill("20");
  await field(page, "Velocidade máxima").fill("20");
  await expect(page.locator("#math-second")).toContainText("mínimo e máximo restritos");
  await expect(page.locator(".math-graph__plot polyline")).toHaveCount(1);
  await expect(page.getByRole("slider", { name: /Velocidade consultada/ })).toBeDisabled();
  await expect(page.locator(".math-graph__plot text").filter({ hasText: "20" })).toHaveCount(1);
  await expect(page.locator(".math-graph__markers")).toContainText("Fronteira inferior");
  await expect(page.locator(".math-graph__markers")).toContainText("Ótimo energético");
  await expect(summary(page)).toContainText("Única velocidade admissível");
});

test("M03: importação e aplicação explícitas respeitam execução pausada", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mathematics");
  await page.getByRole("button", { name: "Importar configuração da simulação" }).click();
  await expect(page.locator(".math-lab__transfer [role=status]")).toContainText("importada para o estudo confirmado");
  await expect(field(page, "Velocidade de comparação")).toHaveValue("36");
  await page.getByRole("button", { name: "Restaurar cenário inicial" }).click();
  await page.getByRole("button", { name: "Aplicar comparação à simulação" }).click();
  await expect(page).toHaveURL(/simulation/);
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue(COMMERCIAL_PROFILES[0].id);
  await expect(field(page, "Velocidade de deslocamento km/h")).toHaveValue("80");
  await expect(field(page, "Distância da viagem m")).toHaveValue("100000");
  await page.getByRole("link", { name: "Matemática", exact: true }).click();
  await page.getByRole("button", { name: "Aplicar condição ótima à simulação" }).click();
  await expect(page).toHaveURL(/simulation/);
  expect(Number(await field(page, "Velocidade de deslocamento km/h").inputValue())).toBeCloseTo(evaluateStudy({ profileId: COMMERCIAL_PROFILES[0].id, source: COMMERCIAL_PROFILES[0].sources[0], distanceKm: 100, referenceKmh: 80, minKmh: 20, maxKmh: 140, price: MARKET_PRICES[COMMERCIAL_PROFILES[0].sources[0]].value }).minimum.speedKmh, 10);
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await page.screenshot({ path: "docs/validation/evidence/m03/final-transfer-simulation-1440.png" });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect.poll(async () => Number.parseFloat(await page.locator(".progress > div").evaluate((element) => (element as HTMLElement).style.width))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pausar" }).click();
  const progress = Number.parseFloat(await page.locator(".progress > div").evaluate((element) => (element as HTMLElement).style.width));
  await page.getByRole("link", { name: "Matemática", exact: true }).click();
  await page.getByRole("button", { name: "Aplicar comparação à simulação" }).click();
  await expect(page.getByText(/Reinicie-a explicitamente/)).toBeVisible();
  await page.getByRole("link", { name: "Simulação", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retomar" })).toBeEnabled();
  expect(Number.parseFloat(await page.locator(".progress > div").evaluate((element) => (element as HTMLElement).style.width))).toBeGreaterThanOrEqual(progress);
  await page.getByRole("link", { name: "Matemática", exact: true }).click();
  await page.getByRole("button", { name: "Importar configuração da simulação" }).click();
  await expect(page.getByText(/importada para o estudo confirmado/)).toBeVisible();
});

test("M03: energia elétrica, teclado, derivadas e evidências de estados", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mathematics");
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  await expect(page.getByRole("combobox", { name: "Tema" })).toHaveValue("light");
  await field(page, "Distância da viagem").fill("");
  await page.getByRole("combobox", { name: "Modelo do veículo" }).selectOption("byd-dolphin-gs-2025");
  await page.screenshot({ path: "docs/validation/evidence/m03/final-invalid-confirmed-1440.png" });
  await field(page, "Distância da viagem").fill("100");
  const expected = evaluateStudy({ profileId: "byd-dolphin-gs-2025", source: "electricity", distanceKm: 100, referenceKmh: 80, minKmh: 20, maxKmh: 140, price: MARKET_PRICES.electricity.value });
  await expect(page.locator("#math-result")).toContainText("energia consumida pela bateria");
  await expect(page.locator("#math-result")).toContainText("rede fornece Q/ηrecarga");
  await expect(page.locator(".math-lab__result-grid")).toContainText(expected.reference.cost.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  await page.screenshot({ path: "docs/validation/evidence/m03/final-electric-1440.png" });
  const derivativeGroup = page.getByRole("group", { name: "Grupos de funções" }).getByRole("button", { name: "Derivadas" });
  await derivativeGroup.focus();
  await page.keyboard.press("Enter");
  await expect(derivativeGroup).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".math-graph__plot")).toContainText("zero");
  await page.screenshot({ path: "docs/validation/evidence/m03/final-derivative-1440.png" });
  await page.getByRole("button", { name: "Mínimo na fronteira inferior" }).click();
  await expect(summary(page)).toContainText("fronteira inferior");
  await page.screenshot({ path: "docs/validation/evidence/m03/final-boundary-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "docs/validation/evidence/m03/final-boundary-390-full.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("M03: evidências desktop e mobile em temas claro e escuro", async ({ page }) => {
  await page.goto("/mathematics");
  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    await expect(page.getByRole("combobox", { name: "Tema" })).toHaveValue(theme);
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(page.locator(".math-graph__plot svg")).toBeVisible();
      await page.screenshot({ path: `docs/validation/evidence/m03/final-${theme}-${width}-viewport.png` });
      await page.screenshot({ path: `docs/validation/evidence/m03/final-${theme}-${width}-full.png`, fullPage: true });
    }
  }
});

test("M03: custo extremo conserva SVG finito e notação pt-BR", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mathematics");
  await page.getByText("Preço e origem dos dados").click();
  await field(page, "Preço do combustível").fill("1.1e307");
  await expect(page.locator(".math-lab__error")).toHaveCount(0);
  await page.getByRole("group", { name: "Grupos de funções" }).getByRole("button", { name: "Tempo e custo" }).click();
  await page.getByRole("button", { name: "Custo K(v)" }).click();
  await expect(page.locator(".math-graph__plot svg")).toBeVisible();
  await expect(page.locator(".math-graph__plot polyline")).toHaveCount(1);
  const coordinates = await page.locator(".math-graph__plot svg").evaluate((svg) => Array.from(svg.querySelectorAll("[points], [x], [y], [x1], [x2], [y1], [y2], [cx], [cy]"))
    .flatMap((element) => ["points", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy"].map((name) => element.getAttribute(name)).filter((value): value is string => value !== null)));
  expect(coordinates.length).toBeGreaterThan(20);
  expect((await page.locator(".math-graph__plot polyline").getAttribute("points"))?.split(" ").length).toBeGreaterThan(100);
  expect(coordinates.every((value) => !/NaN|Infinity/.test(value))).toBe(true);
  await expect(page.locator(".math-graph__readout")).toContainText(/\d,\d{3} × 10/);
  await page.screenshot({ path: "docs/validation/evidence/m03/closing-extreme-price-1440.png", fullPage: true });
  await field(page, "Preço do combustível").fill("1e-300");
  await expect(page.locator(".math-lab__error")).toHaveCount(0);
  await expect(page.locator(".math-graph__plot svg")).toBeVisible();
  expect(await page.locator(".math-graph__plot svg").evaluate((svg) => !/NaN|Infinity/.test(svg.outerHTML))).toBe(true);
  await expect(page.locator("#math-formulation")).toContainText("1,000 × 10⁻³⁰⁰");
  expect(errors).toEqual([]);
});

test("M03: resumo, monotonia numérica e mínimo próprio de q", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mathematics");
  await expect(summary(page).locator(".math-lab__solution-main > div")).toHaveCount(3);
  await expect(summary(page)).toContainText("CONSUMO MÍNIMO");
  await expect(summary(page)).toContainText("ECONOMIA FRENTE À COMPARAÇÃO");
  const expected = evaluateStudy({ profileId: COMMERCIAL_PROFILES[0].id, source: COMMERCIAL_PROFILES[0].sources[0], distanceKm: 100,
    referenceKmh: 80, minKmh: 20, maxKmh: 140, price: MARKET_PRICES[COMMERCIAL_PROFILES[0].sources[0]].value });
  await expect(summary(page).locator(".math-lab__solution-main > div").nth(1)).toContainText(`${number(expected.minimum.totalQuantity)} ${expected.unit}`);
  await expect(page.locator(".math-lab__behavior")).toContainText(/Decresce de \d+ até/);
  await expect(page.locator(".math-lab__behavior")).toContainText(/Cresce de [\d,]+ até/);
  await field(page, "Distância da viagem").fill("0");
  await expect(summary(page)).toContainText("não há mínimo isolado");
  await page.getByRole("button", { name: "Consumo por quilômetro q(v)" }).click();
  await expect(page.locator(".math-graph__markers")).toContainText("Mínimo de q");
  await expect(page.locator(".math-graph__plot circle[stroke-dasharray] ")).toHaveCount(1);
  await expect(page.locator(".math-graph__context")).toContainText("referem-se a Q");
});

test("M03: tabela de candidatos cabe no mobile com leitura na ordem visual", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mathematics");
  await expect(page.locator("#math-extremes table tbody tr")).toHaveCount(3);
  const metrics = await page.evaluate(() => {
    const solution = document.querySelector(".math-lab__solution")!.getBoundingClientRect();
    const config = document.querySelector(".math-lab__config")!.getBoundingClientRect();
    const table = document.querySelector("#math-extremes table")!.getBoundingClientRect();
    return { solutionTop: solution.top, configTop: config.top, tableWidth: table.width, viewportWidth: innerWidth,
      domOrder: document.querySelector(".math-lab__workspace > section")?.className ?? "" };
  });
  expect(metrics.solutionTop).toBeLessThan(metrics.configTop);
  expect(metrics.domOrder).toContain("math-lab__solution");
  expect(metrics.tableWidth).toBeLessThanOrEqual(metrics.viewportWidth);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("combobox", { name: "Modelo do veículo" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toBeFocused();
  await page.screenshot({ path: "docs/validation/evidence/m03/closing-candidates-390.png", fullPage: true });
});
