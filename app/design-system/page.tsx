import type { Metadata } from "next";
import { AxisShowcase } from "@/components/axis/showcase/axis-showcase";

export const metadata: Metadata = {
  title: "Axis Design System — SmartTrip QA",
  description: "Catálogo interno de Design Engineering do Axis Design System no SmartTrip",
};

export default function DesignSystemPage() {
  return <AxisShowcase />;
}
