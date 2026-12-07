import { expect, test } from "@playwright/test";

test("M01: rodas acompanham distância, pausa e reinício na cena 3D com raio homologado", async ({ page }) => {
  await page.goto("/simulation?mode=uniform&diagnostics=1");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled({ timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => Boolean(window.__smarttrip?.scene.getObjectByName("Wheel_FL")))).toBe(true);
  const initialRadius = await page.evaluate(() => window.__smarttrip!.simulation.current.config.radiusM);
  expect(initialRadius).toBeCloseTo(0.31045, 5);

  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__smarttrip?.simulation.current.simulatedSeconds ?? 0)).toBeGreaterThan(0.25);
  await page.getByRole("button", { name: "Pausar" }).click();
  await page.waitForTimeout(100);
  const moving = await page.evaluate(() => {
    const state = window.__smarttrip!;
    const names = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];
    const simulation = state.simulation.current;
    return {
      radiusM: simulation.config.radiusM,
      distance: Math.min((simulation.config.speedKmh / 3.6) * simulation.simulatedSeconds, simulation.config.totalDistanceM),
      angles: names.map((name) => state.scene.getObjectByName(name)!.rotation.z),
    };
  });
  expect(moving.distance).toBeGreaterThan(0);
  for (const angle of moving.angles) {
    expect(Math.sin(angle)).toBeCloseTo(Math.sin(-moving.distance / moving.radiusM), 1);
    expect(Math.cos(angle)).toBeCloseTo(Math.cos(-moving.distance / moving.radiusM), 1);
  }
  const paused = await page.evaluate(() => window.__smarttrip!.simulation.current.simulatedSeconds);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__smarttrip!.simulation.current.simulatedSeconds)).toBeCloseTo(paused, 4);
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await expect.poll(() => page.evaluate(() => window.__smarttrip!.simulation.current.simulatedSeconds)).toBe(0);
  for (const angle of await page.evaluate(() => ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"].map((name) => window.__smarttrip!.scene.getObjectByName(name)!.rotation.z)))
    expect(angle).toBeCloseTo(0, 4);
});
