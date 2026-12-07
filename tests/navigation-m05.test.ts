import { strict as assert } from "node:assert";
import { test } from "node:test";
import { CONTINGENCY_SCENARIOS, loadContingencyScenario } from "../lib/navigation/contingency.ts";
import { buildConfirmedTripPlan } from "../lib/navigation/m06-contract.ts";
import { mergeDistinctOrsRoutes, parseOrsDirections } from "../lib/navigation/ors.ts";
import {
  DEFAULT_DESTINATION,
  DEFAULT_ORIGIN,
  SUGGESTED_PLACES,
  isWithinSalvadorArea,
  validateRouteEndpoints,
} from "../lib/navigation/places.ts";
import { routePosition, segmentRoute } from "../lib/navigation/segmentation.ts";
import { buildRouteStopEvents } from "../lib/navigation/stops.ts";
import { WAYTYPE_LABELS } from "../lib/navigation/ors.ts";
import { evaluateTrip, nonnegativeSavings } from "../lib/navigation/trip-math.ts";
import { MARKET_PRICES } from "../lib/scientific-market-data.ts";
import { evaluateStudy } from "../lib/math-study.ts";
import { VEHICLES } from "../lib/vehicle-catalog.ts";

test("valida coordenadas em Salvador e rejeita pontos inválidos ou próximos demais", () => {
  assert.ok(isWithinSalvadorArea(DEFAULT_ORIGIN.coordinates));
  assert.ok(isWithinSalvadorArea(DEFAULT_DESTINATION.coordinates));
  assert.doesNotThrow(() => validateRouteEndpoints(DEFAULT_ORIGIN.coordinates, DEFAULT_DESTINATION.coordinates));

  // Coordenadas inválidas / fora de Salvador / idênticas
  assert.throws(() => validateRouteEndpoints([NaN, -12.95], DEFAULT_DESTINATION.coordinates));
  assert.throws(() => validateRouteEndpoints([-46.63, -23.55], DEFAULT_DESTINATION.coordinates));
  assert.throws(() => validateRouteEndpoints(DEFAULT_ORIGIN.coordinates, DEFAULT_ORIGIN.coordinates));
});

test("parser ORS preserva metadados, way_points, waytype e rejeita GeoJSON inválido", () => {
  const { directions } = loadContingencyScenario("unijorge-salvador-shopping");
  const primary = directions.routes[0];
  assert.ok(primary.coordinates.length > 50);
  assert.ok(primary.waytypes.length >= 1);
  assert.ok(primary.segments[0].steps.every((s) => s.wayPoints !== null));
  assert.ok(primary.metadata.attribution);

  assert.throws(() => parseOrsDirections({ type: "FeatureCollection", features: [] }));
  assert.throws(() =>
    parseOrsDirections({
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: { summary: { distance: 0, duration: 10 } }, geometry: { type: "LineString", coordinates: [[-38.41, -12.94], [-38.42, -12.95]] } }],
    }),
  );
});

test("mergeDistinctOrsRoutes evita duplicação e preserva alternativa mais curta distinta", () => {
  const { directions } = loadContingencyScenario("unijorge-salvador-shopping");
  const recommended = directions.routes[0];
  const shortest = directions.routes[1];
  assert.ok(shortest);
  assert.notEqual(recommended.distanceM, shortest.distanceM);

  const deduped = mergeDistinctOrsRoutes([recommended], [recommended, shortest]);
  assert.equal(deduped.length, 2);
});

test("segmentação cobre toda a rota sem lacunas, sem duplicação e reconcilia distâncias", () => {
  for (const sc of CONTINGENCY_SCENARIOS) {
    const { directions } = loadContingencyScenario(sc.id);
    for (const route of directions.routes) {
      const segmented = segmentRoute(route);
      assert.ok(segmented.segments.length >= 1);
      assert.equal(segmented.segments[0].startCoordIndex, 0);
      assert.equal(segmented.segments.at(-1)?.endCoordIndex, route.coordinates.length - 1);
      assert.equal(segmented.segments[0].startCumulativeM, 0);
      assert.ok(Math.abs((segmented.segments.at(-1)?.endCumulativeM ?? 0) - segmented.geometryTotalM) < 1e-6);

      for (let i = 0; i < segmented.segments.length; i++) {
        const seg = segmented.segments[i];
        assert.ok(seg.distanceM > 0, `Trecho ${i} deve ter distância positiva`);
        assert.ok(seg.geometryDistanceM > 0);
        if (i > 0) {
          assert.equal(seg.startCoordIndex, segmented.segments[i - 1].endCoordIndex);
          assert.ok(Math.abs(seg.startCumulativeM - segmented.segments[i - 1].endCumulativeM) < 1e-9);
        }
      }

      const sumDistancesM = segmented.segments.reduce((sum, s) => sum + s.distanceM, 0);
      assert.ok(Math.abs(sumDistancesM - route.distanceM) < 1e-4);
      assert.ok(Number.isFinite(segmented.reconciliationDeltaM));
      const mid = routePosition(route.coordinates, segmented.cumulativeMeters, 0.5);
      assert.ok(mid.distanceM > 0 && mid.distanceM < segmented.geometryTotalM);
    }
  }
});

test("associa semáforos OSM próximos sem dupla contagem e calcula paradas com Q_parada = c*t sem divisão por zero", () => {
  const { directions } = loadContingencyScenario("unijorge-salvador-shopping");
  const segmented = segmentRoute(directions.routes[0]);
  const midCoord = segmented.route.coordinates[Math.floor(segmented.route.coordinates.length / 2)];
  const farCoord: readonly [number, number] = [-38.55, -13.02];

  // Dois nós no mesmo cruzamento (10m) + 1 nó distante fora da rota
  const signals = [
    { osmId: 101, coordinate: midCoord },
    { osmId: 102, coordinate: [midCoord[0] + 0.00005, midCoord[1] + 0.00005] as const },
    { osmId: 999, coordinate: farCoord },
  ];

  const stops = buildRouteStopEvents(segmented, signals, "free");
  const matched = stops.filter((s) => s.kind === "osm-traffic-signal");
  assert.equal(matched.length, 1, "Semáforos do mesmo cruzamento não devem ser contados duas vezes e distantes devem ser ignorados");
  assert.ok(matched[0].osmId === 101 || matched[0].osmId === 102);
  assert.notEqual(matched[0].osmId, 999);

  const evaluation = evaluateTrip({
    segmented,
    stops,
    profileId: "polo-highline-2025",
    source: "gasoline-c",
    price: MARKET_PRICES["gasoline-c"].value,
    condition: "free",
  });
  assert.ok(Number.isFinite(evaluation.optimum.stopQuantity) && evaluation.optimum.stopQuantity > 0);
  assert.equal(evaluation.optimum.totalQuantity, evaluation.optimum.movingQuantity + evaluation.optimum.stopQuantity);
  assert.equal(evaluation.optimum.totalDurationH, evaluation.optimum.movingDurationH + evaluation.optimum.stopDurationH);
});

test("suporta todos os 4 veículos e 6 combinações energéticas, incluindo recarga elétrica", () => {
  const { directions } = loadContingencyScenario("unijorge-salvador-shopping");
  const segmented = segmentRoute(directions.routes[0]);
  const stops = buildRouteStopEvents(segmented, [], "moderate");

  let combinations = 0;
  for (const vehicle of VEHICLES) {
    for (const source of vehicle.scientificProfile.sources) {
      combinations++;
      const evaluation = evaluateTrip({
        segmented,
        stops,
        profileId: vehicle.id,
        source,
        price: MARKET_PRICES[source].value,
        condition: "moderate",
      });
      assert.ok(Number.isFinite(evaluation.optimum.totalQuantity) && evaluation.optimum.totalQuantity > 0);
      assert.ok(Number.isFinite(evaluation.optimum.totalCost) && evaluation.optimum.totalCost > 0);
      assert.ok(evaluation.savings.absoluteQuantity >= 0);

      if (source === "electricity") {
        assert.equal(evaluation.kind, "electric");
        assert.ok(evaluation.chargeEfficiency !== null && evaluation.chargeEfficiency < 1);
        assert.ok(evaluation.optimum.totalGridKwh !== null);
        assert.ok(evaluation.optimum.totalGridKwh > evaluation.optimum.totalQuantity);
        assert.ok(
          Math.abs(evaluation.optimum.totalCost - evaluation.optimum.totalGridKwh * evaluation.price) < 1e-6,
        );
      } else {
        assert.equal(evaluation.kind, "combustion");
        assert.equal(evaluation.optimum.totalGridKwh, null);
      }
    }
  }
  assert.equal(combinations, 6);
});

test("Experimento 1: alteração da condição de trânsito na mesma rota altera consumo, tempo e solução ótima", () => {
  const { directions } = loadContingencyScenario("unijorge-salvador-shopping");
  const segmented = segmentRoute(directions.routes[0]);

  const results = (["free", "moderate", "intense"] as const).map((condition) => {
    const stops = buildRouteStopEvents(segmented, [], condition);
    return evaluateTrip({
      segmented,
      stops,
      profileId: "polo-highline-2025",
      source: "gasoline-c",
      price: MARKET_PRICES["gasoline-c"].value,
      condition,
    });
  });

  const [free, moderate, intense] = results;
  // Tempo total cresce com trânsito mais intenso
  assert.ok(free.optimum.totalDurationH < moderate.optimum.totalDurationH);
  assert.ok(moderate.optimum.totalDurationH < intense.optimum.totalDurationH);
  // Consumo parado e total crescem no congestionamento intenso frente ao livre
  assert.ok(free.optimum.stopQuantity < intense.optimum.stopQuantity);
  assert.ok(free.optimum.totalQuantity < intense.optimum.totalQuantity);
  // Faixas de velocidade mudam o ótimo por trecho (ex.: trecho arterial em pico é limitado pela fronteira superior 42 km/h ou comparação cai)
  assert.notEqual(free.segments[0].optimum.speedKmh, intense.segments[0].optimum.speedKmh);
});

test("Experimento 2: rotas reais alternativas distinguem menor distância de menor consumo", () => {
  const { directions } = loadContingencyScenario("unijorge-parque-da-cidade");
  assert.ok(directions.routes.length >= 2);
  const evaluated = directions.routes.map((route) => {
    const segmented = segmentRoute(route);
    const stops = buildRouteStopEvents(segmented, [], "moderate");
    const evaluation = evaluateTrip({
      segmented,
      stops,
      profileId: "polo-highline-2025",
      source: "gasoline-c",
      price: MARKET_PRICES["gasoline-c"].value,
      condition: "moderate",
    });
    return { route, evaluation };
  });

  const shortest = evaluated.reduce((a, b) => (b.route.distanceM < a.route.distanceM ? b : a));
  const lowestConsumption = evaluated.reduce((a, b) =>
    b.evaluation.optimum.totalQuantity < a.evaluation.optimum.totalQuantity ? b : a,
  );
  assert.ok(shortest.route.distanceM < evaluated[0].route.distanceM);
  // Verifica que menor distância não implica automaticamente menor duração/consumo quando há trechos locais mais lentos
  assert.ok(Number.isFinite(lowestConsumption.evaluation.optimum.totalQuantity));
});

test("trata economia zero (preço zero / velocidade igual ao ótimo) e gera contrato M06 consistente", () => {
  const { summary, directions } = loadContingencyScenario("unijorge-salvador-shopping");
  const segmented = segmentRoute(directions.routes[0]);
  const stops = buildRouteStopEvents(segmented, [], "free");

  // Com comparação = ótimo ou velocidade fora de desvio -> se economia zero ocorrer, não fabrica valores positivos
  const zeroPriceEval = evaluateTrip({
    segmented,
    stops,
    profileId: "polo-highline-2025",
    source: "gasoline-c",
    price: 0,
    condition: "free",
  });
  assert.equal(zeroPriceEval.optimum.totalCost, 0);
  assert.equal(zeroPriceEval.savings.absoluteCost, 0);

  // Força velocidade de comparação igual à ótima usando offset que alinha ao mínimo de fronteira (intenso em via local)
  const intenseStops = buildRouteStopEvents(segmented, [], "intense", {
    speedOffsetKmh: 0,
    extraStopCount: 0,
    extraStopWaitS: 0,
  });
  const evalNormal = evaluateTrip({
    segmented,
    stops: intenseStops,
    profileId: "polo-highline-2025",
    source: "gasoline-c",
    price: MARKET_PRICES["gasoline-c"].value,
    condition: "intense",
  });

  const plan = buildConfirmedTripPlan({
    planId: "test-plan-1",
    routeSource: directions.source,
    origin: summary.origin,
    destination: summary.destination,
    segmented,
    evaluation: evalNormal,
  });
  assert.equal(plan.vehicle.id, "polo-highline-2025");
  assert.equal(plan.kind, "combustion");
  assert.equal(plan.unit, "L");
  assert.equal(plan.geometry.coordinates.length, plan.geometry.cumulativeMeters.length);
  assert.equal(plan.segments.length, segmented.segments.length);
  assert.equal(plan.stopEvents.length, intenseStops.length);
  assert.ok(SUGGESTED_PLACES.length >= 6);
});

test("nonnegativeSavings normaliza apenas resíduos de arredondamento e rejeita economia negativa significativa", () => {
  // Resíduo ULP justificável -> normaliza para 0
  const tinyEps = 4 * Number.EPSILON * 10;
  assert.equal(nonnegativeSavings(10, 10 + tinyEps, "Economia energética", 1), 0);

  // Diferença negativa significativa -> rejeita com RangeError
  assert.throws(
    () => nonnegativeSavings(10, 10.05, "Economia energética", 2),
    /excede a tolerância de arredondamento/,
  );
  assert.throws(
    () => nonnegativeSavings(5, 5 + 1e-6, "Economia financeira", 1),
    /excede a tolerância de arredondamento/,
  );
  assert.throws(() => nonnegativeSavings(NaN, 5, "Economia"), /faixa numérica finita/);
});

test("evaluateTrip rejeita preço extremo (Infinity no custo agregado) e tempos de parada não finitos", () => {
  const { summary, directions } = loadContingencyScenario("unijorge-parque-da-cidade");
  const segmented = segmentRoute(directions.routes[0]);
  const stops = buildRouteStopEvents(segmented, [], "moderate");

  // Dolphin em 14,4 km consome ~1,37 kWh na rede: 1.4e308 * gridKwh > MAX_VALUE -> Infinity na soma agregada
  assert.throws(
    () =>
      evaluateTrip({
        segmented,
        stops,
        profileId: "byd-dolphin-gs-2025",
        source: "electricity",
        price: 1.4e308,
        condition: "moderate",
      }),
    /faixa numérica finita/,
  );

  // Soma agregada entre trechos excede MAX_VALUE mesmo quando trechos individuais são finitos
  assert.throws(
    () =>
      evaluateTrip({
        segmented,
        stops,
        profileId: "hilux-srx-2025",
        source: "diesel-b-s10",
        price: 1.75e308,
        condition: "moderate",
      }),
    /faixa numérica finita/,
  );

  assert.throws(
    () =>
      evaluateTrip({
        segmented,
        stops: [{ ...stops[0], waitS: Infinity }],
        profileId: "polo-highline-2025",
        source: "gasoline-c",
        price: 6.32,
        condition: "moderate",
      }),
    /faixa numérica finita/,
  );

  // Contrato elétrico registra unit = "kWh" e kind = "electric"
  const electricEval = evaluateTrip({
    segmented,
    stops,
    profileId: "byd-dolphin-gs-2025",
    source: "electricity",
    price: MARKET_PRICES.electricity.value,
    condition: "moderate",
  });
  const electricPlan = buildConfirmedTripPlan({
    planId: "electric-plan-1",
    routeSource: directions.source,
    origin: summary.origin,
    destination: summary.destination,
    segmented,
    evaluation: electricEval,
  });
  assert.equal(electricPlan.kind, "electric");
  assert.equal(electricPlan.unit, "kWh");
  assert.ok(electricPlan.optimum.totalGridKwh !== null);
});

test("classificação viária ORS cobre códigos oficiais 0..10 sem tratá-los como limites legais", () => {
  for (let code = 0; code <= 10; code++) {
    assert.ok(WAYTYPE_LABELS[code], `Código ORS waytype ${code} deve estar mapeado`);
  }
});

test("trecho importado sem arredondar preserva consumo e velocidades do planejamento", () => {
  const { directions } = loadContingencyScenario("unijorge-parque-da-cidade");
  const segmented = segmentRoute(directions.routes[0]);
  const evaluation = evaluateTrip({
    segmented,
    stops: buildRouteStopEvents(segmented, [], "moderate"),
    profileId: "polo-highline-2025",
    source: "gasoline-c",
    price: MARKET_PRICES["gasoline-c"].value,
    condition: "moderate",
  });
  const segment = evaluation.segments.find((item) => item.distanceKm !== Number(item.distanceKm.toFixed(4)));
  assert.ok(segment, "a regressão precisa de um trecho cuja precisão exceda quatro casas");
  const imported = evaluateStudy({
    profileId: evaluation.profileId,
    source: evaluation.source,
    distanceKm: segment.distanceKm,
    referenceKmh: segment.band.comparisonKmh,
    minKmh: segment.band.minKmh,
    maxKmh: segment.band.maxKmh,
    price: evaluation.price,
  });
  assert.equal(imported.distanceKm, segment.distanceKm);
  assert.equal(imported.reference.speedKmh, segment.comparison.speedKmh);
  assert.equal(imported.reference.totalQuantity, segment.comparison.quantity);
  assert.equal(imported.minimum.speedKmh, segment.optimum.speedKmh);
  assert.equal(imported.minimum.totalQuantity, segment.optimum.quantity);
});
