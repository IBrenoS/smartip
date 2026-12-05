import { expect, test } from "@playwright/test";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";

test.use({ video: "on" });
test("Physics Lab compartilha cenário, cena 3D, equações e gráfico", async ({ page }) => {
  mkdirSync("docs/validation/evidence", { recursive: true });
  await page.goto("/simulation?diagnostics=1");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO");
  const physics = page.locator(".inspector");
  await expect(physics).toContainText("186,15 N");
  await expect(physics).toContainText("1.861,50 W");
  const before = await page.evaluate(() => {
    const root = window.__smarttrip!.scene.parent!;
    return ["Force_Aerodynamic", "Force_Rolling_Resultant", "Force_Traction"].map((name) => {
      const object = root.getObjectByName(name)!;
      return { name, forceN: Number(object.userData.forceN), directionX: Number(object.userData.directionX),
        visualLengthM: Number(object.userData.visualLengthM), x: object.position.x };
    });
  });
  expect(before.map((item) => item.forceN)).toEqual([39, 147.15, 186.15]);
  expect(before.map((item) => item.directionX)).toEqual([-1, -1, 1]);
  expect(before.map((item) => item.visualLengthM)).toEqual([39 / 250, 147.15 / 250, 186.15 / 250]);
  await page.screenshot({ path: "docs/validation/evidence/physics-36.png", fullPage: true });
  await page.getByRole("spinbutton", { name: "Velocidade km/h" }).fill("72");
  await page.getByRole("button", { name: "Aplicar cenário" }).click();
  await expect(physics).toContainText("303,15 N");
  await expect(physics).toContainText("6.063,00 W");
  const updated = await page.evaluate(() => window.__smarttrip!.scene.parent!.getObjectByName("Force_Aerodynamic")!.userData.forceN);
  expect(updated).toBe(156);
  await page.getByRole("checkbox", { name: "Resistência aerodinâmica" }).uncheck();
  await expect.poll(() => page.evaluate(() => !!window.__smarttrip!.scene.parent!.getObjectByName("Force_Aerodynamic"))).toBe(false);
  await page.getByRole("checkbox", { name: "Fluxo de ar ilustrativo" }).check();
  await page.getByRole("checkbox", { name: "Área frontal de referência" }).check();
  await expect.poll(() => page.evaluate(() => !!window.__smarttrip!.scene.parent!.getObjectByName("Frontal_Reference_Area"))).toBe(true);
  await page.screenshot({ path: "docs/validation/evidence/physics-72-effects.png", fullPage: true });
  const totalCurveBefore = await page.locator(".physicschart polyline").nth(2).getAttribute("points");
  await page.getByRole("spinbutton", { name: "Massa kg" }).fill("2000");
  await page.getByRole("button", { name: "Aplicar cenário" }).click();
  await expect(physics).toContainText("196,20 N");
  await expect(physics).toContainText("352,20 N");
  expect(await page.locator(".physicschart polyline").nth(2).getAttribute("points")).not.toBe(totalCurveBefore);
  await page.screenshot({ path: "docs/validation/evidence/physics-mass-2000.png", fullPage: true });
  await page.getByRole("button", { name: "Restaurar perfil experimental" }).click();
  await expect(physics).toContainText("303,15 N");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Massa kg" })).toBeDisabled();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Pausar" }).click();
  const paused = await page.evaluate(() => window.__smarttrip!.simulation.current.simulatedSeconds);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__smarttrip!.simulation.current.simulatedSeconds)).toBe(paused);
  await page.screenshot({ path: "docs/validation/evidence/physics-paused.png", fullPage: true });
  await page.getByRole("button", { name: "Retomar" }).click();
  await expect.poll(() => page.evaluate(() => window.__smarttrip!.simulation.current.status), { timeout: 10000 }).toBe("completed");
  await expect(physics).toContainText("30.315,00 J");
  await page.screenshot({ path: "docs/validation/evidence/physics-complete.png", fullPage: true });
  await page.close();
  const video = await page.video()?.path();
  if (video) copyFileSync(video, "docs/validation/evidence/physics-lab.webm");
});

test("desempenho com efeitos ativados e desativados", async ({ page }) => {
  await page.goto("/simulation?diagnostics=1");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO");
  const measure = () => page.evaluate(() => new Promise<{ intervals: number[]; calls: number; triangles: number }>((resolve) => {
    const intervals: number[] = []; const begin = performance.now(); let last = 0;
    function frame(now: number) {
      if (last) intervals.push(now - last);
      last = now;
      if (now - begin < 3000) requestAnimationFrame(frame);
      else resolve({ intervals, calls: window.__smarttrip!.renderer.info.render.calls,
        triangles: window.__smarttrip!.renderer.info.render.triangles });
    }
    requestAnimationFrame(frame);
  }));
  const enabled = await measure();
  for (const label of ["Resistência aerodinâmica", "Resultante de rolamento", "Tração"])
    await page.getByRole("checkbox", { name: label, exact: true }).uncheck();
  const disabled = await measure();
  const summarize = (value: typeof enabled) => {
    const sorted = [...value.intervals].sort((a, b) => a - b);
    const meanMs = value.intervals.reduce((sum, item) => sum + item, 0) / value.intervals.length;
    return { samples: value.intervals.length, meanMs, meanFps: 1000 / meanMs,
      p95Ms: sorted[Math.floor(sorted.length * .95)], drawCalls: value.calls, triangles: value.triangles };
  };
  writeFileSync("docs/validation/physics-performance.json", JSON.stringify({
    methodology: "Chrome headless, produção, viewport 1600x900 DPR 1; janelas rAF de 3 s em repouso. rAF mede cadência de agendamento, não tempo GPU nem apresentação.",
    enabled: summarize(enabled), disabled: summarize(disabled),
  }, null, 2));
  expect(enabled.calls).toBeGreaterThan(disabled.calls);
  expect(enabled.triangles).toBeGreaterThan(disabled.triangles);
});
