import { loadAllRoutes, loadRoutesDirectory } from '@/lib/routes-loader';
import { AppShell } from '@/components/AppShell';

interface TripPageProps {
  searchParams: { from?: string; to?: string };
}

function parseCoord(s: string | undefined): [number, number] | null {
  if (!s) return null;
  const parts = s.split(',').map(Number);
  if (parts.length !== 2 || parts.some(isNaN)) return null;
  return [parts[0], parts[1]];
}

export default async function TripPage({ searchParams }: TripPageProps) {
  const routes = loadAllRoutes();
  const directory = loadRoutesDirectory();
  const initialOrigin = parseCoord(searchParams.from);
  const initialDestination = parseCoord(searchParams.to);

  return (
    <AppShell
      initialRoutes={routes}
      initialDirectory={directory}
      initialTripOrigin={initialOrigin}
      initialTripDestination={initialDestination}
    />
  );
}
