import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./style.css";
import "../components/axis/styles/axis.css";
import { AxisThemeProvider } from "@/components/axis/theme-provider";
import {
  AXIS_DEFAULT_PREFERENCE,
  AXIS_DEFAULT_RESOLVED_THEME,
  getAxisThemeInitScript,
} from "@/lib/axis/theme";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "SmartTrip — Simulation Lab",
  description: "Laboratório de simulação cinemática do veículo SmartTrip",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={inter.variable}
      data-axis-theme={AXIS_DEFAULT_RESOLVED_THEME}
      data-axis-preference={AXIS_DEFAULT_PREFERENCE}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: getAxisThemeInitScript(),
          }}
        />
      </head>
      <body>
        <AxisThemeProvider>{children}</AxisThemeProvider>
      </body>
    </html>
  );
}
