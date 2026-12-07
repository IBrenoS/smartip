import { expect, test } from "@playwright/test";

test("7, 8, 9: rotação correta das 4 rodas para Polo e Corolla, preservação de cena no combustível e confirmação ao descartar execução", async ({ page }) => {
  await page.goto("/simulation?diagnostics=1");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => Boolean(window.__smarttrip?.scene))).toBe(true);

  // Polo: validar métricas e rotação das 4 rodas com raio 0.31045 m
  const poloMeta = await page.evaluate(() => ({
    radius: window.__smarttrip!.simulation.current.config.radiusM,
    triangles: window.__smarttrip!.metrics.triangles,
    wheelbase: window.__smarttrip!.metrics.wheelbase,
  }));
  expect(poloMeta.radius).toBeCloseTo(0.31045, 5);
  expect(poloMeta.triangles).toBe(99968);
  expect(poloMeta.wheelbase).toBeCloseTo(2.566, 4);

  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__smarttrip?.simulation.current.simulatedSeconds ?? 0)).toBeGreaterThan(0.25);
  await page.getByRole("button", { name: "Pausar" }).click();
  await page.waitForTimeout(100);
  const poloMove = await page.evaluate(() => {
    const state = window.__smarttrip!;
    const sim = state.simulation.current;
    const distance = Math.min((sim.config.speedKmh / 3.6) * sim.simulatedSeconds, sim.config.totalDistanceM);
    return {
      distance,
      angles: ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"].map((name) => state.scene.getObjectByName(name)!.rotation.z),
    };
  });
  for (const angle of poloMove.angles) {
    expect(Math.sin(angle)).toBeCloseTo(Math.sin(-poloMove.distance / 0.31045), 1);
    expect(Math.cos(angle)).toBeCloseTo(Math.cos(-poloMove.distance / 0.31045), 1);
  }

  // Reiniciar Polo e trocar diretamente para Corolla em /simulation?diagnostics=1
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await page.getByRole("combobox", { name: "Veículo da simulação" }).selectOption("corolla-xei-2025");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => window.__smarttrip?.metrics.triangles)).toBe(86828);

  const corollaMeta = await page.evaluate(() => ({
    radius: window.__smarttrip!.simulation.current.config.radiusM,
    wheelbase: window.__smarttrip!.metrics.wheelbase,
    simulatedSeconds: window.__smarttrip!.simulation.current.simulatedSeconds,
  }));
  expect(corollaMeta.radius).toBeCloseTo(0.3234, 5);
  expect(corollaMeta.wheelbase).toBeCloseTo(2.7, 4);
  expect(corollaMeta.simulatedSeconds).toBe(0);

  // Trocar combustível não recria scene na memória
  await page.evaluate(() => {
    (window as unknown as { __sceneBeforeFuel: unknown }).__sceneBeforeFuel = window.__smarttrip!.scene;
  });
  await page.getByRole("combobox", { name: "Combustível ou energia" }).selectOption("ethanol");
  const sameScene = await page.evaluate(
    () => window.__smarttrip!.scene === (window as unknown as { __sceneBeforeFuel: unknown }).__sceneBeforeFuel,
  );
  expect(sameScene).toBe(true);

  // Corolla: validar rotação das 4 rodas com raio 0.3234 m
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__smarttrip?.simulation.current.simulatedSeconds ?? 0)).toBeGreaterThan(0.25);
  await page.getByRole("button", { name: "Pausar" }).click();
  await page.waitForTimeout(100);
  const corollaMove = await page.evaluate(() => {
    const state = window.__smarttrip!;
    const sim = state.simulation.current;
    const distance = Math.min((sim.config.speedKmh / 3.6) * sim.simulatedSeconds, sim.config.totalDistanceM);
    return {
      distance,
      angles: ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"].map((name) => state.scene.getObjectByName(name)!.rotation.z),
    };
  });
  for (const angle of corollaMove.angles) {
    expect(Math.sin(angle)).toBeCloseTo(Math.sin(-corollaMove.distance / 0.3234), 1);
    expect(Math.cos(angle)).toBeCloseTo(Math.cos(-corollaMove.distance / 0.3234), 1);
  }

  // Enquanto Corolla está pausado, ir a /vehicles e testar confirmação de descarte ao voltar para Polo
  await page.getByRole("link", { name: "Veículos", exact: true }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.locator(".vehicle-studio__catalog article", { hasText: "Volkswagen Polo Highline 2025" }).getByRole("button").click();
  await expect(page.locator(".vehicle-studio__details")).toContainText("Toyota Corolla XEi 2025");

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator(".vehicle-studio__catalog article", { hasText: "Volkswagen Polo Highline 2025" }).getByRole("button").click();
  await expect(page.locator(".vehicle-studio__load")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator(".vehicle-studio__details")).toContainText("Volkswagen Polo Highline 2025");

  await page.getByRole("link", { name: "Simulação", exact: true }).click();
  await expect(page.getByRole("progressbar", { name: "Progresso do percurso" })).toHaveAttribute("aria-valuenow", "0");
});
