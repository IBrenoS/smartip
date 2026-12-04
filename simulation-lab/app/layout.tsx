import type { Metadata } from "next";
import "./style.css";
export const metadata: Metadata = { title: "SmartTrip — Simulation Lab", description: "Laboratório de simulação cinemática do veículo SmartTrip" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }
