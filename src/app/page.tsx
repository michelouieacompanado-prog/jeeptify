import { loadAllRoutes } from '@/lib/routes-loader';
import { AppShell } from '@/components/AppShell';

export const dynamic = 'force-static';

export default function HomePage() {
  const routes = loadAllRoutes();

  return <AppShell initialRoutes={routes} />;
}
