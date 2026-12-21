// Ersatz-Hülle für Presentons lib/chart-browser: Chart.js aus dem Bundle statt per <script> von /vendor.
export * from "@presenton-real/lib/chart-browser";
import type { ChartBrowserRuntime } from "@presenton-real/lib/chart-browser";
import Chart from "chart.js/auto";
import ChartDataLabels from "chartjs-plugin-datalabels";
let runtime: Promise<ChartBrowserRuntime> | null = null;
export function loadChartBrowserRuntime(): Promise<ChartBrowserRuntime> {
  if (!runtime) {
    Chart.register(ChartDataLabels);
    runtime = Promise.resolve({ Chart: Chart as any, ChartDataLabels });
  }
  return runtime;
}
