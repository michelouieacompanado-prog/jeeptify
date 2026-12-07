import { loadAllRoutes, loadRoutesDirectory } from '@/lib/routes-loader';
import { AppShell } from '@/components/AppShell';

export const dynamic = 'force-static';

export default function HomePage() {
  const routes = loadAllRoutes();
  const directory = loadRoutesDirectory();

  return <AppShell initialRoutes={routes} initialDirectory={directory} />;
}
