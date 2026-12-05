import Link from "next/link";
import { AxisBadge, AxisSurface } from "@/components/axis";

export function PreparatoryWorkspace({ title, description }: { title: string; description: string }) {
  return <div className="overview"><p className="axis-text-caption overview__eyebrow">SMARTTRIP / ENGINEERING STUDIO</p><h1 className="axis-text-heading-1" style={{ margin: "4px 0 20px" }}>{title}</h1><AxisSurface as="section" padding="lg"><AxisBadge tone="information">Em preparação</AxisBadge><p className="axis-text-body" style={{ margin: "16px 0", color: "var(--axis-text-secondary)" }}>{description}</p><Link className="overview__scenario-link axis-text-label" href="/simulation">Abrir experiência experimental disponível →</Link></AxisSurface></div>;
}
