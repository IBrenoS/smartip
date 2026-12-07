import { expect, test } from "@playwright/test";

const evidence = "docs/validation/evidence/m01";

test("M01: navegação consolidada (5 ambientes), GLB, perfil, fonte, preço, reprodução e cenário compartilhado", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  for (const [label, route] of [
    ["Visão geral", "/"],
    ["Veículos", "/vehicles"],
    ["Simulação", "/simulation"],
    ["Matemática", "/mathematics"],
    ["Comparação", "/comparison"],
  ] as const) {
    await expect(page.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", route);
  }
  await expect(page.getByRole("link", { name: "Apresentação", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Física", exact: true })).toHaveCount(0);

  await page.goto("/vehicles");
  await expect(page.locator(".vehicle-studio__scene canvas")).toBeVisible();
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("body")).not.toContainText(/SHA-256|VE-04B-R2|contrato/i);
  await page.getByRole("link", { name: "Ir para planejamento da viagem" }).click();
  await expect(page).toHaveURL(/\/simulation$/);

  await page.goto("/simulation?mode=uniform&diagnostics=1");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  expect(await page.evaluate(() => window.__smarttrip)).toBeUndefined();
  await expect(page.getByRole("textbox", { name: "URL do GLB" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Wireframe" })).toHaveCount(0);
  await expect(page.getByRole("spinbutton", { name: "Massa kg" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("gasoline-c");
  await expect(page.locator(".energy-results")).toContainText("Consumo previsto");
  const before = await page.locator(".energy-results").textContent();
  await page.getByRole("spinbutton", { name: "Preço energético" }).fill("2");
  await page.getByRole("spinbutton", { name: "Preço energético" }).blur();
  await expect(page.locator(".energy-results")).not.toHaveText(before ?? "");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect
    .poll(async () => Number(await page.getByRole("progressbar", { name: "Progresso do percurso" }).getAttribute("aria-valuenow")))
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pausar" }).click();
  const paused = await page.getByRole("progressbar", { name: "Progresso do percurso" }).getAttribute("aria-valuenow");
  await page.waitForTimeout(250);
  await expect(page.getByRole("progressbar", { name: "Progresso do percurso" })).toHaveAttribute("aria-valuenow", paused ?? "");
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  await page.getByRole("link", { name: "Simulação", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Veículo da simulação" })).toHaveValue("corolla-xei-2025");
  await expect(page.getByRole("button", { name: "Retomar" })).toBeEnabled();
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await expect(page.getByRole("progressbar", { name: "Progresso do percurso" })).toHaveAttribute("aria-valuenow", "0");
  expect(errors).toEqual([]);
});

test("M01: temas e visual renderizado em desktop e mobile", async ({ page }) => {
  await page.goto("/simulation?mode=uniform");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator(".viewport canvas")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `${evidence}/simulation-${theme}-${width}.png`, fullPage: true });
    }
  }
  await page.goto("/vehicles");
  await expect(page.locator(".vehicle-studio__scene canvas")).toBeVisible();
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await page.screenshot({ path: `${evidence}/vehicles-dark-390.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.screenshot({ path: `${evidence}/overview-dark-1440.png`, fullPage: true });
});

test("M01: rejeita preço extremo e entradas inválidas sem perder o cenário válido", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/simulation?mode=uniform");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("polo-highline-2025");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("gasoline-c");
  const speed = page.getByRole("spinbutton", { name: "Velocidade de deslocamento km/h" });
  const distance = page.getByRole("spinbutton", { name: "Distância da viagem m" });
  const price = page.getByRole("spinbutton", { name: "Preço energético" });
  await speed.fill("36");
  await distance.fill("100000");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await price.fill("7");
  await price.blur();
  await expect(page.locator(".energy-results")).toContainText("Custo previsto");
  const validResults = await page.locator(".energy-results").textContent();
  await price.fill("1e308");
  await price.blur();
  await expect(page.locator(".energy-config .error")).toContainText("custo fora da faixa numérica calculável");
  await expect(page.locator(".energy-results")).toHaveText(validResults ?? "");
  await price.fill("-1");
  await price.blur();
  await expect(page.locator(".energy-config .error")).toContainText("Preço deve ser finito e não negativo");
  await expect(page.locator(".energy-results")).toHaveText(validResults ?? "");
  await price.fill("0");
  await price.blur();
  await expect(page.locator(".energy-config .error")).toHaveCount(0);
  await expect(page.getByText("Custo previsto").locator("..").locator("strong")).toHaveText("R$ 0");
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("ethanol");
  await expect(page.getByRole("combobox", { name: "Combustível ou energia" })).toHaveValue("ethanol");
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("gasoline-c");
  await expect(price).toHaveValue("0");
  expect(errors).toEqual([]);
});
