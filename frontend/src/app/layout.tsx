import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { CommandProvider } from '@/context/CommandContext';
import { CommandShell } from '@/components/layout/CommandShell';

export const metadata: Metadata = {
  title: 'Kumbh 360 | Simhastha 2027 Command & GIS Platform',
  description:
    'Kumbh 360 — Integrated Crowd Intelligence & Mela Operations Platform for Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027 (Demonstration Mode).',
  icons: {
    icon: '/kumbh360-logo.jpg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-navy-950 text-slate-200 antialiased">
        <CommandProvider>
          <CommandShell>{children}</CommandShell>
        </CommandProvider>
      </body>
    </html>
  );
}
