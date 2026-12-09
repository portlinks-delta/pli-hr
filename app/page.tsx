import { Dashboard } from "@/components/hr/dashboard";

// This frontend demo loads saved records from browser storage after hydration.
export const instant = false;

export default function Home() {
  return <Dashboard />;
}
