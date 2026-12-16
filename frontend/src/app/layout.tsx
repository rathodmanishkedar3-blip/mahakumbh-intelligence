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

const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem('kumbh360_theme_mode')||'auto';var h=new Date().getHours();var t=m==='white'?'white':m==='obsidian'?'obsidian':(h>=6&&h<19?'white':'obsidian');var el=document.documentElement;el.setAttribute('data-theme',t);if(t==='obsidian'){el.classList.add('dark');}else{el.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-mono-black text-mono-text antialiased">
        <CommandProvider>
          <CommandShell>{children}</CommandShell>
        </CommandProvider>
      </body>
    </html>
  );
}
