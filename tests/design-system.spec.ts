import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.join(process.cwd(), "test-results", "axis");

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
  await expect(secondTab).toHaveAttribute("aria-controls", "axis-showcase-panel-forcas");
  await expect(page.getByRole("tabpanel", { name: "Forças" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Forças" })).toHaveAttribute("aria-labelledby", "axis-showcase-tab-forcas");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Potência" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(firstTab).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Potência" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Energia (futuro)" })).toBeDisabled();
  const viewGroup = page.getByRole("group", { name: "Visualização sem painel" });
  const summaryView = viewGroup.getByRole("button", { name: "Resumo" });
  await expect(summaryView).toHaveAttribute("tabindex", "0");
  await expect(summaryView).toHaveAttribute("aria-pressed", "false");
  await summaryView.focus();
  await page.keyboard.press("ArrowRight");
  await expect(viewGroup.getByRole("button", { name: "Detalhes" })).toHaveAttribute("aria-pressed", "true");
  await expect(viewGroup.getByRole("button", { name: "Futuro" })).toBeDisabled();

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

test("falhas de leitura e escrita do storage preservam tema da sessão e preferência do sistema", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    Object.defineProperty(Storage.prototype, "getItem", { configurable: true, value: () => { throw new Error("read blocked"); } });
    Object.defineProperty(Storage.prototype, "setItem", { configurable: true, value: () => { throw new Error("write blocked"); } });
  });
  await page.goto("/design-system");
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-axis-preference", "system");
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");
  await page.emulateMedia({ colorScheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "light");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-axis-theme", "dark");
});

test("botão destrutivo mantém texto opaco e contraste efetivo em três superfícies e dois temas", async ({ page }) => {
  await page.goto("/design-system");
  const ratios: Record<string, number> = {};
  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("button", { name: theme === "light" ? "Light" : "Dark", exact: true }).click();
    for (const surface of ["background", "surface", "surface-elevated"] as const) {
      await page.evaluate((name) => {
        document.querySelector("#axis-contrast-probe")?.remove();
        const wrapper = document.createElement("div");
        wrapper.id = "axis-contrast-probe";
        wrapper.style.cssText = `position:fixed;top:80px;left:20px;z-index:9999;padding:16px;background:var(--axis-${name})`;
        const button = document.createElement("button");
        button.className = "axis-button axis-button--destructive axis-button--medium";
        button.textContent = "Probe destructive";
        wrapper.append(button);
        document.body.append(wrapper);
      }, surface);
      const button = page.getByRole("button", { name: "Probe destructive" });
      await page.mouse.move(0, 0);
      for (const state of ["default", "hover", "active"] as const) {
        if (state === "hover") await button.hover();
        if (state === "active") {
          const box = await button.boundingBox();
          expect(box).not.toBeNull();
          await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
          await page.mouse.down();
        }
        await page.waitForTimeout(180);
        const result = await button.evaluate((element) => {
          const style = getComputedStyle(element);
          const channels = (color: string) => {
            const values = color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [];
            return color.startsWith("color(srgb") ? values.map((value) => value * 255) : values;
          };
          const luminance = (color: string) => channels(color).map((value) => {
            const s = value / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
          const a = luminance(style.color);
          const b = luminance(style.backgroundColor);
          return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), opacity: style.opacity };
        });
        expect(result.opacity).toBe("1");
        expect(result.ratio, `${theme}/${surface}/${state}`).toBeGreaterThanOrEqual(4.5);
        ratios[`${theme}/${surface}/${state}`] = Number(result.ratio.toFixed(3));
        if (surface === "surface" && state === "active") {
          await page.locator("#axis-contrast-probe").screenshot({ path: path.join(SCREENSHOT_DIR, `de01-destructive-${theme}.png`) });
        }
        if (state === "active") await page.mouse.up();
      }
    }
  }
  console.log("Axis destructive contrast:", JSON.stringify(ratios));
});

test("troca de tema do Axis não remonta viewport 3D nem reinicializa simulação existente na rota /", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/simulation?mode=uniform");

  await expect(page.locator(".viewport canvas")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Tema" })).toBeEnabled();
  await page.getByLabel("Velocidade de deslocamento km/h").fill("54");
  await expect(page.getByLabel("Velocidade de deslocamento km/h")).toHaveValue("54");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();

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
  await expect(page.getByLabel("Velocidade de deslocamento km/h")).toHaveValue("54");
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

      const viewportCapture = path.join(SCREENSHOT_DIR, `design-system-${vp.name}-${theme}.png`);
      if (!fs.existsSync(viewportCapture)) await page.screenshot({ path: viewportCapture, fullPage: false });

      if (vp.name === "1440") {
        await page.locator("#primitives").scrollIntoViewIfNeeded();
        await page.waitForTimeout(100);
        const componentsCapture = path.join(SCREENSHOT_DIR, `design-system-1440-components-${theme}.png`);
        if (!fs.existsSync(componentsCapture)) await page.screenshot({ path: componentsCapture, fullPage: false });

        await page.locator("#scientific").scrollIntoViewIfNeeded();
        await page.waitForTimeout(100);
        const scientificCapture = path.join(SCREENSHOT_DIR, `design-system-1440-scientific-${theme}.png`);
        if (!fs.existsSync(scientificCapture)) await page.screenshot({ path: scientificCapture, fullPage: false });

        await page.evaluate(() => window.scrollTo(0, 0));
      }
    }
  }
});
