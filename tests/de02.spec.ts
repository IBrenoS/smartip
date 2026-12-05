import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const evidence = path.join(process.cwd(), "docs", "validation", "evidence", "de02");
test.beforeAll(() => fs.mkdirSync(evidence, { recursive: true }));

test("Overview inicial, rotas diretas, histórico, navegação e estados preparatórios", async ({ page }) => {
  const errors: string[] = [];
  const glbRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("request", (request) => { if (request.url().endsWith(".glb")) glbRequests.push(request.url()); });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
  expect(await page.locator("canvas").count()).toBe(0);
  expect(glbRequests).toEqual([]);
  await expect.poll(() => page.locator(".overview__hero-visual img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("link", { name: /04 Mathematics Lab/ }).click();
  await expect(page).toHaveURL(/\/mathematics$/);
  await expect(page.getByText("Modelo de consumo e otimização ainda não implementado.")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/mathematics$/);
  for (const route of ["vehicles", "physics", "comparison", "presentation"]) {
    await page.goto(`/${route}`);
    await expect(page.getByText("Em preparação")).toBeVisible();
  }
  await page.goto("/design-system");
  await expect(page.getByRole("heading", { name: "Axis Design System Showcase" })).toBeVisible();
  await expect(page.locator(".smarttrip-shell")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("parâmetros científicos permanecem entre rotas e navegação responde ao teclado", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30_000 });
  await page.getByRole("spinbutton", { name: "Velocidade km/h" }).fill("54");
  await page.getByRole("spinbutton", { name: "Distância total m" }).fill("250");
  await page.getByRole("spinbutton", { name: /Massa/ }).fill("2000");
  await page.getByRole("button", { name: "Aplicar cenário" }).click();
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Visão geral" }).click();
  await expect(page.getByText("Cenário ativo: 250 m · 54 km/h")).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Navegação de laboratórios" });
  await navigation.getByRole("link", { name: "Visão geral" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(navigation.getByRole("link", { name: "Física" })).toBeFocused();
  expect(await navigation.getByRole("link", { name: "Física" }).evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/physics$/);
  await navigation.getByRole("link", { name: "Simulação" }).click();
  await expect(page.getByRole("spinbutton", { name: "Velocidade km/h" })).toHaveValue("54");
  await expect(page.getByRole("spinbutton", { name: "Distância total m" })).toHaveValue("250");
  await expect(page.getByRole("spinbutton", { name: /Massa/ })).toHaveValue("2000");
});

test("configuração de inspeção do veículo permanece após sair e voltar", async ({ page }) => {
  await page.route("**/other-vehicle.glb", (route) => route.fulfill({ path: "public/smarttrip-vehicle.glb", contentType: "model/gltf-binary" }));
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30_000 });
  await page.getByRole("textbox", { name: "URL do GLB" }).fill("/other-vehicle.glb");
  await page.getByRole("button", { name: "Carregar URL" }).click();
  await expect(page.locator(".asset-warning")).toBeVisible();
  await page.getByRole("slider", { name: "Ângulo Wheel_FL" }).fill("90");
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Visão geral" }).click();
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Simulação" }).click();
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30_000 });
  await expect(page.locator(".asset-warning")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "URL do GLB" })).toHaveValue("/other-vehicle.glb");
  await expect(page.getByRole("slider", { name: "Ângulo Wheel_FL" })).toHaveValue("90");
});

test("sidebar, tema e exemplos separados do cenário ativo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Cenário ativo: 100 m · 36 km/h")).toBeVisible();
  await expect(page.getByText("100 km", { exact: true })).toBeVisible();
  const collapse = page.getByRole("button", { name: "Recolher navegação" });
  await collapse.click();
  await expect(page.getByRole("button", { name: "Expandir navegação" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(page.getByRole("button", { name: "Expandir navegação" })).toBeVisible();
  await page.getByRole("button", { name: "Expandir navegação" }).click();
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /Selecionar e abrir simulação/ }).click();
  await expect(page).toHaveURL(/\/simulation$/);
  await expect(page.getByRole("spinbutton", { name: "Velocidade km/h" })).toHaveValue("72");
  await expect(page.getByRole("spinbutton", { name: "Distância total m" })).toHaveValue("100");
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Visão geral" }).click();
  await expect(page.getByText("Cenário ativo: 100 m · 72 km/h")).toBeVisible();
  await expect(page.getByText("100 km", { exact: true })).toBeVisible();
});

test("simulação pausa na saída, conserva distância e só retoma por ação", async ({ page }) => {
  await page.goto("/simulation?diagnostics=1");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30_000 });
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__smarttrip?.simulation.current.simulatedSeconds ?? 0)).toBeGreaterThan(0.1);
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Visão geral" }).click();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.waitForTimeout(350);
  await page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Simulação" }).click();
  await expect(page.getByRole("button", { name: "Retomar" })).toBeEnabled();
  const paused = await page.locator(".viewportfooter").textContent();
  await page.waitForTimeout(400);
  await expect(page.locator(".viewportfooter")).toHaveText(paused ?? "");
  await page.getByRole("button", { name: "Retomar" }).click();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeEnabled();
});

test("capturas e overflow da Overview em ambos os temas e larguras", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    for (const width of [390, 834, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: innerWidth }));
      expect(dimensions.scroll, `${theme} ${width}px`).toBeLessThanOrEqual(dimensions.viewport);
      await page.screenshot({ path: path.join(evidence, `overview-${theme}-${width}.png`), fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Recolher navegação" }).click();
  await page.screenshot({ path: path.join(evidence, "sidebar-collapsed-dark-1440.png"), fullPage: true });
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30_000 });
  await page.screenshot({ path: path.join(evidence, "simulation-dark-1440.png"), fullPage: true });
});
