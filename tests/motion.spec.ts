import { expect, test } from "@playwright/test";

const names = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];
const near = (actual: number, expected: number, tolerance = 0.001) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);

test.beforeEach(async ({ page }) => {
  await page.goto("/simulation?diagnostics=1");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO", {
    timeout: 30_000,
  });
});

test("URL editada não recarrega; falha limpa cena; URL válida recupera", async ({
  page,
}) => {
  await page.getByRole("textbox", { name: "URL do GLB" }).fill("/missing.glb");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO");
  expect(
    await page.evaluate(
      () => !!window.__smarttrip?.scene.getObjectByName("Vehicle_Root"),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Carregar URL" }).click();
  await expect(page.locator(".topstatus")).toContainText("ERRO NO ASSET");
  expect(await page.evaluate(() => window.__smarttrip === undefined)).toBe(
    true,
  );
  await page
    .getByRole("textbox", { name: "URL do GLB" })
    .fill("/smarttrip-vehicle.glb");
  await page.getByRole("button", { name: "Carregar URL" }).click();
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO");
  expect(
    await page.evaluate(
      () => !!window.__smarttrip?.scene.getObjectByName("Vehicle_Root"),
    ),
  ).toBe(true);
});

test("URL alternativa não habilita cinemática mesmo com o mesmo GLB", async ({ page }) => {
  await page.route("**/other-vehicle.glb", (route) =>
    route.fulfill({ path: "public/smarttrip-vehicle.glb", contentType: "model/gltf-binary" }),
  );
  await page.getByRole("textbox", { name: "URL do GLB" }).fill("/other-vehicle.glb");
  await page.getByRole("button", { name: "Carregar URL" }).click();
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO");
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeDisabled();
  await expect(page.locator(".asset-warning")).toContainText("Simulação bloqueada");
});

test("instrumentação global exige ativação explícita", async ({ page }) => {
  await page.goto("/simulation");
  await expect(page.locator(".topstatus")).toContainText("ASSET PRONTO");
  expect(await page.evaluate(() => window.__smarttrip)).toBeUndefined();
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled();
});

test("câmeras técnicas alinham e preservam projeção no resize", async ({
  page,
}) => {
  for (const [label, direction] of [
    ["Lateral", [0, 0, -1]],
    ["Frontal", [-1, 0, 0]],
    ["Superior", [0, -1, 0]],
  ] as const) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__smarttrip!.camera.type))
      .toBe("OrthographicCamera");
    const actual = await page.evaluate(() =>
      window
        .__smarttrip!.camera.getWorldDirection(
          window.__smarttrip!.camera.position.clone(),
        )
        .toArray(),
    );
    actual.forEach((value, index) => near(value, direction[index], 1e-6));
    const projection = await page.evaluate(() => {
      const camera = window.__smarttrip!.camera;
      if (!("left" in camera)) return null;
      return {
        aspect: (camera.right - camera.left) / (camera.top - camera.bottom),
        canvasAspect:
          window.__smarttrip!.renderer.domElement.clientWidth /
          window.__smarttrip!.renderer.domElement.clientHeight,
      };
    });
    expect(projection).not.toBeNull();
    near(projection!.aspect, projection!.canvasAspect, 1e-6);
  }
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const camera = window.__smarttrip!.camera;
        if (!("left" in camera)) return Infinity;
        return Math.abs(
          (camera.right - camera.left) / (camera.top - camera.bottom) -
            window.__smarttrip!.renderer.domElement.clientWidth /
              window.__smarttrip!.renderer.domElement.clientHeight,
        );
      }),
    )
    .toBeLessThan(1e-6);
});

test("órbita sinaliza saída da orientação técnica", async ({ page }) => {
  await page.getByRole("button", { name: "Lateral", exact: true }).click();
  await expect(page.locator(".viewportbadge")).toContainText("ORTOGRÁFICA ALINHADA");
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 100, box!.y + box!.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".viewportbadge")).toContainText("ORIENTAÇÃO LIVRE");
  await page.getByRole("button", { name: "Restaurar câmera" }).click();
  await expect(page.locator(".viewportbadge")).toContainText("ORTOGRÁFICA ALINHADA");
});

test("controle coletivo transforma os quatro pivôs, restaura matrizes e mantém contato", async ({
  page,
}) => {
  const baseline = await page.evaluate((wheels) => {
    const scene = window.__smarttrip!.scene;
    const pivots = wheels.map((name) => {
      const pivot = scene.getObjectByName(name)!;
      const tire = scene.getObjectByName(`${name}_Tire`)!;
      tire.updateMatrixWorld(true);
      if (!("geometry" in tire)) throw new Error("Pneu sem geometria");
      const geometry = tire.geometry as {
        computeBoundingBox: () => void;
        boundingBox: {
          clone: () => {
            applyMatrix4: (matrix: typeof tire.matrixWorld) => {
              min: { y: number };
            };
          };
        };
      };
      geometry.computeBoundingBox();
      const contactY = geometry.boundingBox
        .clone()
        .applyMatrix4(tire.matrixWorld).min.y;
      return {
        name,
        position: pivot.position.toArray(),
        quaternion: pivot.quaternion.toArray(),
        matrix: pivot.matrix.toArray(),
        contactY,
      };
    });
    return {
      pivots,
      bodyMatrix: scene.getObjectByName("Vehicle_Body")!.matrix.toArray(),
    };
  }, names);
  baseline.pivots.forEach((pivot) => near(pivot.contactY, 0));
  await page
    .getByRole("slider", { name: "Ângulo das quatro rodas" })
    .fill("135");
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          window.__smarttrip!.scene.getObjectByName("Wheel_FL")!.quaternion.z,
      ),
    )
    .toBeCloseTo(Math.sin((-135 * Math.PI) / 360), 4);
  const rotated = await page.evaluate(
    (wheels) => ({
      pivots: wheels.map((name) => {
        const node = window.__smarttrip!.scene.getObjectByName(name)!;
        return {
          name,
          position: node.position.toArray(),
          quaternion: node.quaternion.toArray(),
          matrix: node.matrix.toArray(),
        };
      }),
      bodyMatrix: window
        .__smarttrip!.scene.getObjectByName("Vehicle_Body")!
        .matrix.toArray(),
    }),
    names,
  );
  for (const pivot of rotated.pivots) {
    const original = baseline.pivots.find(
      (entry) => entry.name === pivot.name,
    )!;
    expect(pivot.position).toEqual(original.position);
    near(pivot.quaternion[2], Math.sin((-135 * Math.PI) / 360), 1e-5);
    expect(pivot.matrix).not.toEqual(original.matrix);
  }
  expect(rotated.bodyMatrix).toEqual(baseline.bodyMatrix);
  await page.getByRole("button", { name: "Restaurar todas" }).click();
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          window.__smarttrip!.scene.getObjectByName("Wheel_FL")!.quaternion.z,
      ),
    )
    .toBe(0);
  const restored = await page.evaluate(
    (wheels) =>
      wheels.map((name) => {
        const node = window.__smarttrip!.scene.getObjectByName(name)!;
        return {
          name,
          matrix: node.matrix.toArray(),
          quaternion: node.quaternion.toArray(),
        };
      }),
    names,
  );
  for (const pivot of restored) {
    const original = baseline.pivots.find(
      (entry) => entry.name === pivot.name,
    )!;
    expect(pivot.matrix).toEqual(original.matrix);
    expect(pivot.quaternion).toEqual(original.quaternion);
  }
});

test("motor, quatro rodas e pista compartilham distância; pausa, retomada e conclusão", async ({
  page,
}) => {
  await page.getByRole("spinbutton", { name: "Distância total m" }).fill("20");
  await page
    .getByRole("combobox", { name: "Escala temporal" })
    .selectOption("2");
  const baseline = await page.evaluate(
    (wheels) => ({
      origins: wheels.map((name) =>
        window.__smarttrip!.scene.getObjectByName(name)!.position.toArray(),
      ),
      body: window
        .__smarttrip!.scene.getObjectByName("Vehicle_Body")!
        .matrix.toArray(),
    }),
    names,
  );
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeEnabled();
  await page.waitForTimeout(450);
  await page.getByRole("button", { name: "Pausar" }).click();
  await page.waitForTimeout(80);
  const paused = await page.evaluate((wheels) => {
    const api = window.__smarttrip!;
    const state = api.simulation.current;
    return {
      status: state.status,
      t: state.simulatedSeconds,
      real: state.realSeconds,
      distance: (state.config.speedKmh / 3.6) * state.simulatedSeconds,
      roadX: api.road!.children[4].position.x,
      pivots: wheels.map((name) => ({
        position: api.scene.getObjectByName(name)!.position.toArray(),
        quaternion: api.scene.getObjectByName(name)!.quaternion.toArray(),
      })),
    };
  }, names);
  expect(paused.status).toBe("paused");
  expect(paused.distance).toBeGreaterThan(0);
  expect(paused.distance).toBeLessThan(20);
  near(paused.t, paused.real * 2, 0.05);
  near(paused.roadX, -(paused.distance % 12), 0.05);
  paused.pivots.forEach((pivot, index) => {
    expect(pivot.position).toEqual(baseline.origins[index]);
    const angle = -(paused.distance / 0.32) % (2 * Math.PI);
    const dot =
      pivot.quaternion[2] * Math.sin(angle / 2) +
      pivot.quaternion[3] * Math.cos(angle / 2);
    near(Math.abs(dot), 1, 0.05);
  });
  expect(
    await page.evaluate(() =>
      window
        .__smarttrip!.scene.getObjectByName("Vehicle_Body")!
        .matrix.toArray(),
    ),
  ).toEqual(baseline.body);
  await page.waitForTimeout(350);
  const still = await page.evaluate(() => ({
    t: window.__smarttrip!.simulation.current.simulatedSeconds,
    x: window.__smarttrip!.road!.children[4].position.x,
  }));
  near(still.t, paused.t, 1e-9);
  near(still.x, paused.roadX, 1e-9);
  await page.getByRole("button", { name: "Retomar" }).click();
  await expect
    .poll(
      async () =>
        page.evaluate(() => window.__smarttrip!.simulation.current.status),
      { timeout: 5000 },
    )
    .toBe("completed");
  await page.waitForTimeout(80);
  const completed = await page.evaluate(() => ({
    state: window.__smarttrip!.simulation.current,
    roadX: window.__smarttrip!.road!.children[4].position.x,
    angles: ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"].map((name) =>
      window.__smarttrip!.scene.getObjectByName(name)!.quaternion.toArray(),
    ),
  }));
  near(completed.state.simulatedSeconds, 2, 1e-9);
  near(completed.roadX, -(20 % 12), 0.05);
  const expectedAngle = -20 / 0.32;
  for (const q of completed.angles) {
    const dot =
      q[2] * Math.sin((expectedAngle % (2 * Math.PI)) / 2) +
      q[3] * Math.cos((expectedAngle % (2 * Math.PI)) / 2);
    near(Math.abs(dot), 1, 0.05);
  }
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await expect
    .poll(async () =>
      page.evaluate(() => window.__smarttrip!.simulation.current.status),
    )
    .toBe("ready");
  await expect
    .poll(async () =>
      page.evaluate(() => window.__smarttrip!.road!.children[4].position.x),
    )
    .toBe(0);
  for (const name of names)
    near(
      await page.evaluate(
        (wheel) =>
          window.__smarttrip!.scene.getObjectByName(wheel)!.quaternion.z,
        name,
      ),
      0,
    );
});

test("zero km/h e escalas 1×, 5× e 10× usam tempo físico", async ({ page }) => {
  await page.getByRole("spinbutton", { name: "Velocidade km/h" }).fill("0");
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await page.waitForTimeout(300);
  const stopped = await page.evaluate(() => ({
    state: window.__smarttrip!.simulation.current,
    roadX: window.__smarttrip!.road!.children[4].position.x,
  }));
  expect(stopped.state.status).toBe("running");
  expect(stopped.state.simulatedSeconds).toBeGreaterThan(0);
  near(stopped.roadX, 0);
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await page.getByRole("spinbutton", { name: "Velocidade km/h" }).fill("36");
  await page
    .getByRole("spinbutton", { name: "Distância total m" })
    .fill("1000");
  for (const scale of [1, 5, 10]) {
    await page
      .getByRole("combobox", { name: "Escala temporal" })
      .selectOption(String(scale));
    await page.getByRole("button", { name: "Iniciar", exact: true }).click();
    await page.waitForTimeout(250);
    await page.getByRole("button", { name: "Pausar" }).click();
    await page.waitForTimeout(80);
    const state = await page.evaluate(
      () => window.__smarttrip!.simulation.current,
    );
    near(state.simulatedSeconds, state.realSeconds * scale, 0.02);
    const distance = (state.config.speedKmh / 3.6) * state.simulatedSeconds;
    near(
      await page.evaluate(
        () => window.__smarttrip!.road!.children[4].position.x,
      ),
      -(distance % 12),
      0.05,
    );
    await page.getByRole("button", { name: "Reiniciar" }).click();
  }
});
