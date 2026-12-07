import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Jeeptify — Iligan City Jeepney Transit',
  description:
    'Map-first transit app for Iligan City jeepney routes, fares, and navigation.',
  viewport: {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    viewportFit: 'cover',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`h-full w-full ${inter.variable}`}>
      <body className="h-full w-full overflow-hidden select-none font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
