/**
 * /drill-builder — the Drill Builder (stage 1: words + sheet + PDF + key).
 */
import { createFileRoute } from "@tanstack/react-router";
import DrillBuilderScreen from "~/screens/DrillBuilderScreen";

export const Route = createFileRoute("/drill-builder")({
  component: DrillBuilderRoute,
});

function DrillBuilderRoute() {
  return <DrillBuilderScreen />;
}
