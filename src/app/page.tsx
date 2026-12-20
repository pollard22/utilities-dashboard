import Dashboard from "@/components/Dashboard";
import { buildDashboardPayload, loadUtilitiesData } from "@/lib/load-data";

export default function HomePage() {
  const data = loadUtilitiesData();
  const payload = buildDashboardPayload(data);
  return <Dashboard payload={payload} />;
}
