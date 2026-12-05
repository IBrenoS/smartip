import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.join(process.cwd(), "docs", "validation", "evidence", "axis");

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test("catálogo /design-system renderiza sem erros de hidratação, persiste temas e aplica tokens semânticos", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/design-system");

  await expect(page.getByRole("heading", { name: "Axis Design System Showcase" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");
  await expect(page.locator(".axis-showcase")).toHaveCSS("background-color", "rgb(245, 247, 249)");

  // Alterna para Dark explícito e valida persistência imediata no reload sem flash
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await expect(page.locator(".axis-showcase")).toHaveCSS("background-color", "rgb(16, 20, 25)");

  const storedDark = await page.evaluate(() => window.localStorage.getItem("smarttrip-axis-theme"));
  expect(storedDark).toBe("dark");

  // Registra mudanças do atributo data-axis-theme via MutationObserver para confirmar atuação antes do <body>
  await page.addInitScript(() => {
    const events: Array<{ attr: string | null; hasBody: boolean }> = [];
    const obs = new MutationObserver(() => {
      const root = document.documentElement;
      if (root) {
        events.push({
          attr: root.getAttribute("data-axis-theme"),
          hasBody: Boolean(document.body),
        });
      }
    });
    obs.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-axis-theme"],
    });
    (window as unknown as { __axisThemeEvents: typeof events }).__axisThemeEvents = events;
  });
  await page.reload();
  const darkBeforeBody = await page.evaluate(() => {
    const events = (window as unknown as { __axisThemeEvents?: Array<{ attr: string | null; hasBody: boolean }> })
      .__axisThemeEvents ?? [];
    return events.some((e) => e.attr === "dark" && !e.hasBody);
  });
  expect(darkBeforeBody).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await expect(page.locator(".axis-showcase")).toHaveCSS("background-color", "rgb(16, 20, 25)");

  // Alterna para Sistema e segue mudança de prefers-color-scheme
  await page.getByRole("button", { name: "Sistema", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-axis-preference", "system");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");

  // Retorna para Light explícito para limpar preferências de teste
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("navegação por teclado, focus-visible, controles interativos, reduced-motion e semântica acessível", async ({
  page,
}) => {
  await page.goto("/design-system");

  // ContextTabs via teclado (ArrowRight)
  const firstTab = page.getByRole("tab", { name: "Aerodinâmica" });
  const secondTab = page.getByRole("tab", { name: "Forças" });
  await firstTab.focus();
  const focusOutline = await firstTab.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(focusOutline).not.toBe("none");

  await page.keyboard.press("ArrowRight");
  await expect(secondTab).toHaveAttribute("aria-selected", "true");
  await expect(firstTab).toHaveAttribute("aria-selected", "false");

  // Switch via teclado (Space)
  const airflowSwitch = page.getByRole("switch", { name: "Fluxo ilustrativo" });
  await expect(airflowSwitch).toHaveAttribute("aria-checked", "true");
  await airflowSwitch.focus();
  await page.keyboard.press("Space");
  await expect(airflowSwitch).toHaveAttribute("aria-checked", "false");

  // Checkbox via teclado (Space)
  const dragCheckbox = page.getByRole("checkbox", { name: "Resistência aerodinâmica" });
  await expect(dragCheckbox).not.toBeChecked();
  await dragCheckbox.focus();
  await page.keyboard.press("Space");
  await expect(dragCheckbox).toBeChecked();

  // ScientificNumberInput com erro associado via aria-invalid e aria-describedby
  const invalidField = page.getByLabel("Massa fora da faixa (Error)");
  await expect(invalidField).toHaveAttribute("aria-invalid", "true");
  await invalidField.fill("1400");
  await expect(invalidField).not.toHaveAttribute("aria-invalid", "true");

  // ParameterSlider atualiza marcador prop-driven em ScientificChart
  const slider = page.getByRole("slider", { name: "Velocidade" });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Velocidade selecionada no catálogo: 74 km/h")).toBeVisible();

  // Reduced motion reduz variáveis e transições de duração para zero (0s / 0ms)
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedMotion = await page.evaluate(() => {
    const varVal = getComputedStyle(document.documentElement)
      .getPropertyValue("--axis-motion-fast")
      .trim();
    const btn = document.querySelector(".axis-button");
    const transitionDur = btn ? getComputedStyle(btn).transitionDuration : "";
    return { varVal, transitionDur };
  });
  expect(["0ms", "0s"]).toContain(reducedMotion.varVal);
  expect(reducedMotion.transitionDur).toContain("0s");
});

test("troca de tema do Axis não remonta viewport 3D nem reinicializa simulação existente na rota /", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");

  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO");
  await page.getByLabel("Velocidade km/h").fill("54");
  await page.getByRole("button", { name: "Aplicar cenário" }).click();

  // Guarda referência exata do nó canvas WebGL antes da mudança de tema
  await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    (window as unknown as { __axisCanvasBefore: Element | null }).__axisCanvasBefore = canvas;
  });

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");

  const sameCanvasAndState = await page.evaluate(() => {
    const canvasNow = document.querySelector("canvas");
    const ref = (window as unknown as { __axisCanvasBefore: Element | null }).__axisCanvasBefore;
    return canvasNow !== null && canvasNow === ref;
  });

  expect(sameCanvasAndState).toBe(true);
  await expect(page.getByLabel("Velocidade km/h")).toHaveValue("54");
});

test("responsividade sem overflow horizontal e registro visual em Light/Dark (390, 834, 1440 e 1920 px)", async ({
  page,
}) => {
  const viewports = [
    { name: "1440", width: 1440, height: 900 },
    { name: "834", width: 834, height: 1194 },
    { name: "390", width: 390, height: 844 },
    { name: "1920", width: 1920, height: 1080 },
  ] as const;

  await page.goto("/design-system");

  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("button", { name: theme === "light" ? "Light" : "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-axis-theme", theme);

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Overflow horizontal inesperado em ${vp.name} (${theme})`,
      ).toBeLessThanOrEqual(overflow.innerWidth);

      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `design-system-${vp.name}-${theme}.png`),
        fullPage: false,
      });

      if (vp.name === "1440") {
        await page.locator("#primitives").scrollIntoViewIfNeeded();
        await page.waitForTimeout(100);
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `design-system-1440-components-${theme}.png`),
          fullPage: false,
        });

        await page.locator("#scientific").scrollIntoViewIfNeeded();
        await page.waitForTimeout(100);
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `design-system-1440-scientific-${theme}.png`),
          fullPage: false,
        });

        await page.evaluate(() => window.scrollTo(0, 0));
      }
    }
  }
});
