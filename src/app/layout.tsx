import type { Metadata, Viewport } from 'next';
import { Navbar } from '@/components/Navbar';
import { UltronProvider } from '@/components/UltronProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'ULTRON — Personal Voice AI',
  description:
    'Futuristic personal voice AI assistant powered by Gemini 2.5 Flash & ElevenLabs.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ULTRON',
  },
  icons: {
    icon: '/icon-192x192.png',
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full bg-black text-zinc-100 ultron-grid flex flex-col font-[family-name:var(--font-space-grotesk)]">
        <UltronProvider>
          <Navbar />
          <main className="flex-1 pb-20 md:pb-8">{children}</main>
        </UltronProvider>
      </body>
    </html>
  );
}
