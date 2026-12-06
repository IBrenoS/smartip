import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const evidence = path.join(process.cwd(), "docs", "validation", "evidence", "de02-refinement");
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
  await page.goto("/vehicles");
  await expect(page.getByRole("heading", { name: "Vehicle Studio" })).toBeVisible();
  await page.goto("/physics");
  await expect(page.getByRole("heading", { name: "Fenômenos físicos" })).toBeVisible();
  for (const route of ["comparison", "presentation"]) {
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
  await expect(page.getByRole("button", { name: "Expandir navegação" }).locator('[data-workspace-icon="expand"]')).toBeVisible();
  const collapsedNav = page.getByRole("navigation", { name: "Navegação de laboratórios" });
  for (const [name, icon] of [["Visão geral", "overview"], ["Veículos", "vehicles"], ["Física", "physics"], ["Simulação", "simulation"], ["Matemática", "mathematics"], ["Comparação", "comparison"]] as const) {
    const link = collapsedNav.getByRole("link", { name });
    await expect(link).toHaveAttribute("title", name);
    await expect(link.locator(`[data-workspace-icon="${icon}"]`)).toBeVisible();
    await expect(link).not.toContainText(/^(VG|VE|FI|SI|MA|CO)$/);
  }
  await collapsedNav.getByRole("link", { name: "Veículos" }).focus();
  await page.keyboard.press("Tab");
  const physicsLink = collapsedNav.getByRole("link", { name: "Física" });
  await expect(physicsLink).toBeFocused();
  expect(await physicsLink.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
  await physicsLink.hover();
  await expect.poll(() => physicsLink.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  await physicsLink.click();
  await expect(page).toHaveURL(/\/physics$/);
  await expect(physicsLink).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(page.getByRole("button", { name: "Expandir navegação" })).toBeVisible();
  await page.getByRole("button", { name: "Expandir navegação" }).click();
  await expect(page.getByRole("button", { name: "Recolher navegação" }).locator('[data-workspace-icon="collapse"]')).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navegação de laboratórios" }).getByRole("link", { name: "Visão geral" }).locator('[data-workspace-icon="overview"]')).toBeVisible();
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
  const image = page.locator(".overview__hero-visual img");
  const imageWidthByLayout = new Map<string, number>();
  for (const theme of ["light", "dark"] as const) {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Tema" }).selectOption(theme);
    for (const width of [390, 834, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((node) => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0)).toBe(true);
      const source = await image.getAttribute("src");
      expect(decodeURIComponent(source ?? "")).toContain("/images/overview-automotive-concept.png");
      await expect(page.getByText("Imagem conceitual · não é o GLB atual")).toBeVisible();
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: innerWidth }));
      expect(dimensions.scroll, `${theme} ${width}px`).toBeLessThanOrEqual(dimensions.viewport);
      const geometry = await page.evaluate(() => {
        const bounds = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const copy = bounds(".overview__hero-copy");
        const visual = bounds(".overview__hero-visual");
        const photo = bounds(".overview__hero-visual img");
        const caption = bounds(".overview__disclosure");
        const labs = bounds(".overview__laboratories");
        const content = Array.from(document.querySelector(".overview__hero-copy")!.children).map((element) => element.getBoundingClientRect());
        return { copy: { top: copy.top, bottom: copy.bottom }, visual: { top: visual.top, bottom: visual.bottom, width: visual.width, height: visual.height }, photo: { top: photo.top, bottom: photo.bottom, width: photo.width, height: photo.height }, caption: { top: caption.top, bottom: caption.bottom }, labsTop: labs.top, contentInside: content.every((rect) => rect.top >= copy.top && rect.bottom <= copy.bottom) };
      });
      expect(geometry.visual.width, `${theme} ${width}px: largura da imagem`).toBeGreaterThan(100);
      expect(geometry.visual.height, `${theme} ${width}px: altura da imagem`).toBeGreaterThan(150);
      expect(geometry.photo.width).toBeGreaterThan(100);
      expect(geometry.photo.height).toBeGreaterThan(150);
      expect(geometry.contentInside, `${theme} ${width}px: texto contido no hero`).toBe(true);
      if (width === 390) {
        expect(geometry.visual.top).toBeGreaterThanOrEqual(geometry.copy.bottom);
        expect(geometry.photo.top).toBeGreaterThanOrEqual(geometry.copy.bottom);
        expect(geometry.caption.top).toBeGreaterThanOrEqual(geometry.photo.bottom);
        expect(geometry.labsTop).toBeGreaterThan(geometry.visual.bottom);
      }
      if (width >= 1440) imageWidthByLayout.set(`${theme}-${width}`, geometry.visual.width);
      await page.screenshot({ path: path.join(evidence, `overview-${theme}-${width}.png`), fullPage: true });
    }
  }
  for (const theme of ["light", "dark"] as const) {
    expect(imageWidthByLayout.get(`${theme}-1920`)! - imageWidthByLayout.get(`${theme}-1440`)! ).toBeLessThanOrEqual(35);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Recolher navegação" }).click();
  await expect(page.getByRole("navigation", { name: "Navegação de laboratórios" }).locator("[data-workspace-icon]")).toHaveCount(6);
  const collapsedImageWidth = await page.locator(".overview__hero-visual").evaluate((element) => element.getBoundingClientRect().width);
  expect(collapsedImageWidth - imageWidthByLayout.get("dark-1440")!).toBeLessThanOrEqual(35);
  await page.screenshot({ path: path.join(evidence, "sidebar-collapsed-dark-1440.png"), fullPage: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: path.join(evidence, "sidebar-collapsed-dark-1920.png"), fullPage: true });
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", { timeout: 30_000 });
  await page.screenshot({ path: path.join(evidence, "simulation-dark-1440.png"), fullPage: true });
});
