import { expect, test } from "@playwright/test";
import fs from "node:fs";

function hasOrsKey(): boolean {
  if (process.env.ORS_API_KEY) return true;
  if (!fs.existsSync(".env.local")) return false;
  const content = fs.readFileSync(".env.local", "utf8");
  return /^ORS_API_KEY=.+/m.test(content);
}

test("M05 integração ao vivo: consulta real ORS e geocodificação em Salvador", async ({ page }) => {
  test.skip(!hasOrsKey(), "ORS_API_KEY ausente no ambiente.");

  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/simulation?mode=planner");
  await expect(page.locator(".nav-planner__map-attribution-bar")).toContainText("Mapa vetorial de Salvador ativo", {
    timeout: 45_000,
  });

  await page.getByRole("button", { name: "Consultar rota no ORS" }).click();
  await expect(page.locator(".nav-planner__kpis")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".nav-planner__alternatives")).toContainText("Rota recomendada");
  await expect(page.locator(".nav-planner__alternatives")).toContainText("Menor distância");
  await expect(page.locator(".nav-planner__kpis")).toContainText(/km/);

  expect(errors).toEqual([]);
});
