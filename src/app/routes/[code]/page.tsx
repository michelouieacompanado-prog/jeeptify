import { notFound } from 'next/navigation';
import { loadAllRoutes, loadRoutesDirectory } from '@/lib/routes-loader';
import { AppShell } from '@/components/AppShell';

export function generateStaticParams() {
  const routes = loadAllRoutes();
  return routes.map((route) => ({
    code: route.code,
  }));
}

export default function RouteDeepLinkPage({
  params,
}: {
  params: { code: string };
}) {
  const routes = loadAllRoutes();
  const directory = loadRoutesDirectory();
  const match = routes.find(
    (r) => r.code.toLowerCase() === params.code.toLowerCase()
  );

  if (!match) {
    notFound();
  }

  return (
    <AppShell
      initialRoutes={routes}
      initialDirectory={directory}
      initialSelectedCode={match.code}
    />
  );
}
