"use client";

import { useMemo } from "react";
import Link from "next/link";
import { AxisBadge, AxisSurface } from "@/components/axis";
import { formatValue } from "@/components/math-graph";
import { useSharedScenario } from "@/components/scenario-provider";
import { evaluateOptimization } from "@/lib/optimization";
import { optimalSpeedSummary, percentageSummary } from "@/lib/math-summary";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { TRAFFIC_PROFILES } from "@/lib/navigation/traffic";
import { getVehicleById } from "@/lib/vehicle-catalog";
import "./overview.css";

export function Overview() {
  const {
    mathStudy,
    confirmedTripPlan,
    tripPlanner,
    tripVehicle,
    tripEvaluatedAlternatives,
  } = useSharedScenario();

  const studyResult = mathStudy.result;
  const studyVehicle = getVehicleById(studyResult.profileId);

  const activeTripSummary = useMemo(() => {
    if (confirmedTripPlan) {
      return {
        kindLabel: "VIAGEM CONFIRMADA",
        badgeTone: "success" as const,
        badgeText: "Confirmada",
        title: `${confirmedTripPlan.origin.label} → ${confirmedTripPlan.destination.label}`,
        vehicleTitle: confirmedTripPlan.vehicle.title,
        sourceLabel: MARKET_PRICES[confirmedTripPlan.energySource].label,
        trafficLabel: TRAFFIC_PROFILES[confirmedTripPlan.trafficCondition].shortLabel,
        distanceKm: confirmedTripPlan.geometry.orsSummaryDistanceM / 1000,
        comparisonQty: confirmedTripPlan.comparison.totalQuantity,
        optimumQty: confirmedTripPlan.optimum.totalQuantity,
        unit: confirmedTripPlan.unit,
        savingsPct: confirmedTripPlan.savings.percentQuantity,
        savingsAbs: confirmedTripPlan.savings.absoluteQuantity,
        optimumCost: confirmedTripPlan.optimum.totalCost,
      };
    }
    const activeAlt =
      tripEvaluatedAlternatives[tripPlanner.selectedRouteIndex] ?? tripEvaluatedAlternatives[0] ?? null;
    if (tripPlanner.resolvedRoute && activeAlt) {
      const ev = activeAlt.evaluation;
      return {
        kindLabel: "PLANEJAMENTO ATUAL EM SALVADOR",
        badgeTone: "accent" as const,
        badgeText: "Em planejamento",
        title: `${tripPlanner.resolvedRoute.origin.label} → ${tripPlanner.resolvedRoute.destination.label}`,
        vehicleTitle: ev.vehicleTitle,
        sourceLabel: MARKET_PRICES[ev.source].label,
        trafficLabel: TRAFFIC_PROFILES[ev.trafficCondition].shortLabel,
        distanceKm: ev.distanceKm,
        comparisonQty: ev.comparison.totalQuantity,
        optimumQty: ev.optimum.totalQuantity,
        unit: ev.unit,
        savingsPct: ev.savings.percentQuantity,
        savingsAbs: ev.savings.absoluteQuantity,
        optimumCost: ev.optimum.totalCost,
      };
    }
    return null;
  }, [confirmedTripPlan, tripEvaluatedAlternatives, tripPlanner.resolvedRoute, tripPlanner.selectedRouteIndex]);

  // Curva real Q(v) do estudo matemático confirmado atual (sem dados fictícios)
  const curveVisual = useMemo(() => {
    const { minKmh, maxKmh } = studyResult.interval;
    const speeds = Array.from({ length: 49 }, (_, i) => minKmh + ((maxKmh - minKmh) * i) / 48);
    speeds.push(studyResult.reference.speedKmh, studyResult.minimum.speedKmh);
    const points = [...new Set(speeds)]
      .sort((a, b) => a - b)
      .map((speed) => evaluateOptimization(studyResult, speed));
    const vals = points.map((p) => p.totalQuantity);
    const low = Math.min(...vals);
    const high = Math.max(...vals);
    const span = high - low || 1;
    const x = (v: number) => (minKmh === maxKmh ? 190 : 38 + ((v - minKmh) / (maxKmh - minKmh)) * 304);
    const y = (q: number) => 152 - ((q - low) / span) * 108;
    const polyline = points.map((p) => `${x(p.speedKmh).toFixed(1)},${y(p.totalQuantity).toFixed(1)}`).join(" ");
    return {
      polyline,
      optX: x(studyResult.minimum.speedKmh),
      optY: y(studyResult.minimum.totalQuantity),
      refX: x(studyResult.reference.speedKmh),
      refY: y(studyResult.reference.totalQuantity),
      valid: Number.isFinite(low) && Number.isFinite(high),
    };
  }, [studyResult]);

  return (
    <div className="overview">
      <header className="overview__heading">
        <div>
          <p className="axis-text-caption overview__eyebrow">SMARTTRIP / OTIMIZAÇÃO NO COTIDIANO</p>
          <h1 className="axis-text-heading-1">Visão geral</h1>
        </div>
        <p className="axis-text-caption overview__subtitle">Cálculo de Uma Variável aplicado à mobilidade urbana</p>
      </header>

      <AxisSurface as="section" padding="none" radius="lg" className="overview__hero" aria-label="Problema central e propósito">
        <div className="overview__hero-copy">
          <p className="axis-text-caption overview__eyebrow">PROBLEMA COTIDIANO</p>
          <h2 className="axis-text-heading-1">
            Como viajar entre dois pontos de Salvador consumindo menos?
          </h2>
          <p className="axis-text-body">
            O SmartTrip modela consumo específico, consumo total e custo em função da velocidade constante por trecho, usando derivadas e extremos absolutos para encontrar a velocidade que reduz o gasto de combustível ou energia elétrica.
          </p>
          <div className="overview__hero-actions">
            <Link href="/simulation" className="axis-button axis-button--primary axis-button--medium">
              Planejar uma viagem
            </Link>
            <Link href="/mathematics" className="axis-button axis-button--secondary axis-button--medium">
              Entender os cálculos
            </Link>
          </div>
        </div>

        <div className="overview__hero-visual">
          <div className="overview__curve-header">
            <span className="axis-text-caption overview__eyebrow">RESULTADO DA OTIMIZAÇÃO</span>
            <strong className="axis-text-label">
              {studyVehicle?.title ?? studyResult.profileId} · {formatValue(studyResult.distanceKm)} km · {MARKET_PRICES[mathStudy.input.source].label}
            </strong>
          </div>
          {curveVisual.valid && (
            <svg
              viewBox="0 0 380 185"
              className="overview__curve-svg"
              role="img"
              aria-label={`Curva Q(v) de consumo total entre ${formatValue(studyResult.interval.minKmh, 1)} e ${formatValue(studyResult.interval.maxKmh, 1)} km/h`}
            >
              <line x1="38" x2="342" y1="152" y2="152" stroke="var(--axis-divider)" strokeWidth="1" />
              <line x1="38" x2="38" y1="32" y2="152" stroke="var(--axis-divider)" strokeWidth="1" />
              <polyline
                points={curveVisual.polyline}
                fill="none"
                stroke="var(--axis-accent)"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <circle cx={curveVisual.refX} cy={curveVisual.refY} r="4.5" fill="var(--axis-warning)" />
              {studyResult.minimumSpeeds !== "entire-interval" && (
                <circle
                  cx={curveVisual.optX}
                  cy={curveVisual.optY}
                  r="6"
                  fill="var(--axis-accent)"
                  stroke="var(--axis-surface)"
                  strokeWidth="2"
                />
              )}
              <text x={curveVisual.optX} y="172" textAnchor="middle" fill="var(--axis-accent)" fontSize="11" fontWeight="600">
                {studyResult.minimumSpeeds === "entire-interval" ? "Mínimo em toda a faixa" : `Ótimo: ${formatValue(studyResult.minimum.speedKmh, 1)} km/h`}
              </text>
              <text x="342" y="24" textAnchor="end" fill="var(--axis-text-secondary)" fontSize="11">
                Q(v) em {studyResult.unit}
              </text>
            </svg>
          )}
          <div className="overview__curve-metrics">
            <div>
              <span>{studyResult.minimumSpeeds === "entire-interval" ? "Velocidades de mínimo consumo" : "Velocidade de mínimo consumo"}</span>
              <strong>{optimalSpeedSummary(studyResult, formatValue)}</strong>
            </div>
            <div>
              <span>Consumo mínimo</span>
              <strong>
                {formatValue(studyResult.minimum.totalQuantity, 3)} {studyResult.unit}
              </strong>
            </div>
            <div>
              <span>Economia vs {formatValue(studyResult.reference.speedKmh, 0)} km/h</span>
              <strong>
                {percentageSummary(studyResult.savings.percent, formatValue)}
              </strong>
            </div>
          </div>
        </div>
      </AxisSurface>

      <section aria-labelledby="scenarios-heading" className="overview__scenarios-section">
        <div className="overview__section-heading">
          <h2 id="scenarios-heading" className="axis-text-heading-2">
            Seus estudos e viagens
          </h2>
          <span className="axis-text-caption">
            Cada cartão apresenta exclusivamente os dados do cenário identificado
          </span>
        </div>

        <div className="overview__scenarios">
          <AxisSurface as="article" padding="md" radius="md" className="overview__scenario">
            {activeTripSummary ? (
              <>
                <div className="overview__scenario-top">
                  <span className="axis-text-caption overview__eyebrow">{activeTripSummary.kindLabel}</span>
                  <AxisBadge tone={activeTripSummary.badgeTone} showDot={false}>
                    {activeTripSummary.badgeText}
                  </AxisBadge>
                </div>
                <h3 className="axis-text-heading-3">{activeTripSummary.title}</h3>
                <p className="axis-text-caption">
                  {activeTripSummary.vehicleTitle} · {activeTripSummary.sourceLabel} · Trânsito {activeTripSummary.trafficLabel}
                </p>
                <div className="overview__metrics">
                  <div>
                    <span className="axis-text-caption">Distância</span>
                    <strong className="axis-text-telemetry-sm">{formatValue(activeTripSummary.distanceKm, 2)} km</strong>
                  </div>
                  <div>
                    <span className="axis-text-caption">Consumo (original → ótimo)</span>
                    <strong className="axis-text-telemetry-sm">
                      {formatValue(activeTripSummary.comparisonQty, 2)} → {formatValue(activeTripSummary.optimumQty, 2)}{" "}
                      {activeTripSummary.unit}
                    </strong>
                  </div>
                  <div>
                    <span className="axis-text-caption">Economia · Custo</span>
                    <strong className="axis-text-telemetry-sm">
                      {formatValue(activeTripSummary.savingsAbs, 2)} {activeTripSummary.unit} ({percentageSummary(activeTripSummary.savingsPct, formatValue)}) · R${" "}
                      {formatValue(activeTripSummary.optimumCost, 2)}
                    </strong>
                  </div>
                </div>
                <div className="overview__scenario-links">
                  <Link href="/simulation" className="overview__scenario-link axis-text-label">
                    Abrir viagem em Salvador →
                  </Link>
                  <Link href="/comparison" className="overview__scenario-link axis-text-label">
                    Ver comparação →
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="overview__scenario-top">
                  <span className="axis-text-caption overview__eyebrow">PLANEJAMENTO EM SALVADOR</span>
                  <AxisBadge tone="neutral" showDot={false}>
                    Aguardando rota
                  </AxisBadge>
                </div>
                <h3 className="axis-text-heading-3">{tripVehicle.title}</h3>
                <p className="axis-text-caption">
                  {tripVehicle.scientificProfile.powertrain} · {MARKET_PRICES[tripPlanner.energySource].label} · nenhuma rota consultada nesta sessão.
                </p>
                <div className="overview__metrics">
                  <div>
                    <span className="axis-text-caption">Origem padrão</span>
                    <strong className="axis-text-label">{tripPlanner.draftOrigin.label}</strong>
                  </div>
                  <div>
                    <span className="axis-text-caption">Destino padrão</span>
                    <strong className="axis-text-label">{tripPlanner.draftDestination.label}</strong>
                  </div>
                </div>
                <div className="overview__scenario-links">
                  <Link href="/simulation" className="overview__scenario-link axis-text-label">
                    Planejar viagem em Salvador →
                  </Link>
                  <Link href="/vehicles" className="overview__scenario-link axis-text-label">
                    Trocar veículo →
                  </Link>
                </div>
              </>
            )}
          </AxisSurface>

          <AxisSurface as="article" padding="md" radius="md" className="overview__scenario">
            <div className="overview__scenario-top">
              <span className="axis-text-caption overview__eyebrow">ESTUDO MATEMÁTICO ATUAL</span>
              <AxisBadge tone="accent" showDot={false}>
                Confirmado
              </AxisBadge>
            </div>
            <h3 className="axis-text-heading-3">{studyVehicle?.title ?? studyResult.profileId}</h3>
            <p className="axis-text-caption">
              {MARKET_PRICES[mathStudy.input.source].label} · faixa [{formatValue(mathStudy.input.minKmh, 0)},{" "}
              {formatValue(mathStudy.input.maxKmh, 0)}] km/h · modelo de velocidade constante
            </p>
            <div className="overview__metrics">
              <div>
                <span className="axis-text-caption">Distância</span>
                <strong className="axis-text-telemetry-sm">{formatValue(mathStudy.input.distanceKm, 2)} km</strong>
              </div>
              <div>
                <span className="axis-text-caption">Velocidade de mínimo consumo</span>
                <strong className="axis-text-telemetry-sm">{optimalSpeedSummary(studyResult, formatValue)}</strong>
              </div>
              <div>
                <span className="axis-text-caption">Consumo (original → ótimo)</span>
                <strong className="axis-text-telemetry-sm">
                  {formatValue(studyResult.reference.totalQuantity, 2)} → {formatValue(studyResult.minimum.totalQuantity, 2)}{" "}
                  {studyResult.unit}
                </strong>
              </div>
            </div>
            <div className="overview__scenario-links">
              <Link href="/mathematics" className="overview__scenario-link axis-text-label">
                Abrir laboratório matemático →
              </Link>
            </div>
          </AxisSurface>
        </div>
      </section>

      <p className="overview__footnote axis-text-caption">
        Modelo didático baseado em resistência de rolamento, arrasto aerodinâmico e carga basal/auxiliar com parâmetros estimados; os resultados não constituem calibração de fabricante nem recomendação de condução.
      </p>
    </div>
  );
}
