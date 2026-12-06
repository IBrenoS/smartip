"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AxisBadge, AxisButton, AxisSurface } from "@/components/axis";
import { useSharedScenario } from "@/components/scenario-provider";
import "./overview.css";

const laboratories = [
  { number: "01", title: "Veículos", description: "Inspecione o veículo e suas propriedades.", href: "/vehicles" },
  { number: "02", title: "Simulação", description: "Acompanhe o deslocamento, consumo e custo estimados.", href: "/simulation" },
  { number: "03", title: "Matemática", description: "Derivadas e otimização planejadas para M02 e M03.", href: "/mathematics" },
  { number: "04", title: "Comparação", description: "Comparação de cenários planejada para M07.", href: "/comparison" },
  { number: "05", title: "Apresentação", description: "Apresentação acadêmica planejada para M08.", href: "/presentation" },
] as const;

export function Overview() {
  const { sourceExample, motion, selectExperimentalExample } = useSharedScenario();
  const router = useRouter();
  return <div className="overview">
    <header className="overview__heading">
      <div><p className="axis-text-caption overview__eyebrow">SMARTTRIP / OTIMIZAÇÃO NO COTIDIANO</p><h1 className="axis-text-heading-1">Visão geral</h1></div>
      <p className="axis-text-caption overview__subtitle">Otimização no cotidiano · Cálculo de Uma Variável</p>
    </header>
    <AxisSurface as="section" padding="none" radius="lg" className="overview__hero" aria-label="Precision in Motion">
      <div className="overview__hero-copy">
        <p className="axis-text-caption overview__eyebrow">PRECISION IN MOTION</p>
        <h2 className="axis-text-heading-1">Explore o deslocamento.<br/>Investigue o menor consumo.</h2>
        <p className="axis-text-body">Laboratório interativo de otimização de deslocamentos.</p>
        <Link href="/simulation" className="axis-button axis-button--primary axis-button--medium">Iniciar exploração</Link>
      </div>
      <div className="overview__hero-visual">
        <Image src="/images/overview-automotive-concept.png" alt="Hatchback prateado em estúdio automotivo" fill sizes="(max-width: 600px) 100vw, (max-width: 1100px) 50vw, 60vw" priority />
        <span className="overview__disclosure axis-text-caption">Imagem conceitual · não é o GLB atual</span>
      </div>
    </AxisSurface>
    <div className="overview__directories">
      <section aria-labelledby="laboratories-heading" className="overview__laboratories">
        <div className="overview__section-heading"><h2 id="laboratories-heading" className="axis-text-heading-2">Ambientes</h2><span className="axis-text-caption">5 áreas além da visão geral</span></div>
        <div className="overview__lab-list">{laboratories.map((lab) => <Link key={lab.href} href={lab.href} className="overview__lab axis-text-label"><span className="overview__lab-number axis-text-heading-3">{lab.number}</span><span className="overview__lab-copy"><strong>{lab.title}</strong><span className="axis-text-caption">{lab.description}</span></span><span className="overview__lab-action">Explorar →</span></Link>)}</div>
      </section>
      <section aria-labelledby="scenarios-heading" className="overview__scenarios">
        <h2 id="scenarios-heading" className="axis-text-heading-2">Cenários de estudo</h2>
        <AxisSurface as="article" padding="md" className="overview__scenario">
          <div className="overview__scenario-top"><span className="axis-text-caption overview__eyebrow">CENÁRIO 01 / EXPERIMENTAL</span><AxisBadge tone={sourceExample === "experimental" ? "accent" : "neutral"} showDot={false}>{sourceExample === "experimental" ? "Ativo" : "Exemplo"}</AxisBadge></div>
          <h3 className="axis-text-heading-3">Hatchback experimental</h3>
          <div className="overview__metrics"><div><span className="axis-text-caption">Distância</span><strong className="axis-text-telemetry-sm">100 m</strong></div><div><span className="axis-text-caption">Velocidade de referência</span><strong className="axis-text-telemetry-sm">72 km/h</strong></div></div>
          <p className="axis-text-caption">Pista plana · parâmetros físicos hipotéticos</p>
          <AxisButton variant="ghost" onClick={() => { if (selectExperimentalExample()) router.push("/simulation"); }}>Selecionar e abrir simulação →</AxisButton>
        </AxisSurface>
        <AxisSurface as="article" padding="md" className="overview__scenario">
          <div className="overview__scenario-top"><span className="axis-text-caption overview__eyebrow">CENÁRIO 02 / DIDÁTICO</span><AxisBadge tone="neutral" showDot={false}>Exemplo separado</AxisBadge></div>
          <h3 className="axis-text-heading-3">Otimização de percurso</h3>
          <div className="overview__metrics"><div><span className="axis-text-caption">Distância</span><strong className="axis-text-telemetry-sm">100 km</strong></div><div><span className="axis-text-caption">Velocidade de referência</span><strong className="axis-text-telemetry-sm">72 km/h</strong></div></div>
          <p className="axis-text-caption">O motor de consumo já existe; a otimização matemática está planejada.</p>
          <Link href="/mathematics" className="overview__scenario-link axis-text-label">Ver estado preparatório →</Link>
        </AxisSurface>
      </section>
    </div>
    <p className="overview__footnote axis-text-caption">Cenário ativo: {motion.display.config.totalDistanceM.toLocaleString("pt-BR")} m · {motion.display.config.speedKmh.toLocaleString("pt-BR")} km/h. Modelo científico simplificado · sem calibração comercial · não constitui recomendação de condução.</p>
  </div>;
}
