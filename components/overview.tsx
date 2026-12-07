"use client";

import Image from "next/image";
import Link from "next/link";
import { AxisBadge, AxisSurface } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import { MARKET_PRICES } from "@/lib/scientific-market-data";
import { getVehicleById } from "@/lib/vehicle-catalog";
import "./overview.css";

const laboratories = [
  { number: "01", title: "Veículos", description: "Explore os quatro modelos 3D e suas fontes energéticas.", href: "/vehicles" },
  { number: "02", title: "Simulação", description: "Acompanhe o deslocamento, consumo e custo estimados.", href: "/simulation" },
  { number: "03", title: "Matemática", description: "Laboratório interativo de funções, derivadas e otimização.", href: "/mathematics" },
  { number: "04", title: "Comparação", description: "Comparação de cenários ainda indisponível.", href: "/comparison" },
  { number: "05", title: "Apresentação", description: "Apresentação acadêmica ainda indisponível.", href: "/presentation" },
] as const;

export function Overview() {
  const { vehicle, energySource, motion, mathStudy } = useSharedScenario();
  const studyVehicle = getVehicleById(mathStudy.result.profileId);
  return (
    <div className="overview">
      <header className="overview__heading">
        <div>
          <p className="axis-text-caption overview__eyebrow">SMARTTRIP / OTIMIZAÇÃO NO COTIDIANO</p>
          <h1 className="axis-text-heading-1">Visão geral</h1>
        </div>
        <p className="axis-text-caption overview__subtitle">Otimização no cotidiano · Cálculo de Uma Variável</p>
      </header>
      <AxisSurface as="section" padding="none" radius="lg" className="overview__hero" aria-label="Precision in Motion">
        <div className="overview__hero-copy">
          <p className="axis-text-caption overview__eyebrow">PRECISION IN MOTION</p>
          <h2 className="axis-text-heading-1">Explore o deslocamento.<br />Investigue o menor consumo.</h2>
          <p className="axis-text-body">No deslocamento cotidiano, qual velocidade minimiza o consumo? Configure um percurso, observe a curva e use derivadas para comprovar o mínimo.</p>
          <Link href="/mathematics" className="axis-button axis-button--primary axis-button--medium">Abrir laboratório matemático</Link>
        </div>
        <div className="overview__hero-visual">
          <Image src="/images/overview-automotive-concept.png" alt="Automóvel em estúdio automotivo" fill sizes="(max-width: 600px) 100vw, (max-width: 1100px) 50vw, 60vw" priority />
          <span className="overview__disclosure axis-text-caption">Imagem conceitual de estúdio · não representa os GLBs do catálogo</span>
        </div>
      </AxisSurface>
      <div className="overview__directories">
        <section aria-labelledby="laboratories-heading" className="overview__laboratories">
          <div className="overview__section-heading">
            <h2 id="laboratories-heading" className="axis-text-heading-2">Ambientes</h2>
            <span className="axis-text-caption">5 áreas além da visão geral</span>
          </div>
          <div className="overview__lab-list">
            {laboratories.map((lab) => (
              <Link key={lab.href} href={lab.href} className="overview__lab axis-text-label">
                <span className="overview__lab-number axis-text-heading-3">{lab.number}</span>
                <span className="overview__lab-copy">
                  <strong>{lab.title}</strong>
                  <span className="axis-text-caption">{lab.description}</span>
                </span>
                <span className="overview__lab-action">Explorar →</span>
              </Link>
            ))}
          </div>
        </section>
        <section aria-labelledby="scenarios-heading" className="overview__scenarios">
          <h2 id="scenarios-heading" className="axis-text-heading-2">Cenários de estudo</h2>
          <AxisSurface as="article" padding="md" className="overview__scenario">
            <div className="overview__scenario-top">
              <span className="axis-text-caption overview__eyebrow">CENÁRIO ATIVO / SIMULAÇÃO 3D</span>
              <AxisBadge tone="accent" showDot={false}>Ativo</AxisBadge>
            </div>
            <h3 className="axis-text-heading-3">{vehicle.title}</h3>
            <div className="overview__metrics">
              <div>
                <span className="axis-text-caption">Distância da viagem</span>
                <strong className="axis-text-telemetry-sm">{motion.display.config.totalDistanceM.toLocaleString("pt-BR")} m</strong>
              </div>
              <div>
                <span className="axis-text-caption">Velocidade de deslocamento</span>
                <strong className="axis-text-telemetry-sm">{motion.display.config.speedKmh.toLocaleString("pt-BR")} km/h</strong>
              </div>
            </div>
            <p className="axis-text-caption">{vehicle.scientificProfile.powertrain} · {MARKET_PRICES[energySource].label} · parâmetros estimados</p>
            <Link href="/simulation" className="overview__scenario-link axis-text-label">Abrir simulação →</Link>
          </AxisSurface>
          <AxisSurface as="article" padding="md" className="overview__scenario">
            <div className="overview__scenario-top">
              <span className="axis-text-caption overview__eyebrow">ESTUDO MATEMÁTICO ATUAL</span>
              <AxisBadge tone="accent" showDot={false}>Disponível</AxisBadge>
            </div>
            <h3 className="axis-text-heading-3">{studyVehicle?.title ?? mathStudy.result.profileId}</h3>
            <div className="overview__metrics">
              <div>
                <span className="axis-text-caption">Distância da viagem</span>
                <strong className="axis-text-telemetry-sm">{mathStudy.input.distanceKm.toLocaleString("pt-BR")} km</strong>
              </div>
              <div>
                <span className="axis-text-caption">Velocidade de comparação</span>
                <strong className="axis-text-telemetry-sm">{mathStudy.input.referenceKmh.toLocaleString("pt-BR")} km/h</strong>
              </div>
            </div>
            <p className="axis-text-caption">Modelo de velocidade constante; resultados estimados e resolução interativa disponíveis.</p>
            <Link href="/mathematics" className="overview__scenario-link axis-text-label">Abrir laboratório matemático →</Link>
          </AxisSurface>
        </section>
      </div>
      <p className="overview__footnote axis-text-caption">
        Veículo ativo: {vehicle.title} · {motion.display.config.totalDistanceM.toLocaleString("pt-BR")} m · {motion.display.config.speedKmh.toLocaleString("pt-BR")} km/h. Modelo científico simplificado · sem calibração comercial · não constitui recomendação de condução.
      </p>
    </div>
  );
}
