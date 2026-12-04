import type { Metadata } from "next";
import "./style.css";
export const metadata: Metadata = { title: "SmartTrip — Vehicle Studio", description: "SPK-04 vehicle asset inspection" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }
