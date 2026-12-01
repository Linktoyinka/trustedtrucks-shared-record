import type { Metadata, Viewport } from 'next';
import { Manrope } from 'next/font/google';
import './globals.css';

const manrope = Manrope({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-manrope',
});

export const metadata: Metadata = {
  title: 'TT / 00241 · Shared shipment record · TrustedTrucks',
  description:
    'One road shipment, Rotterdam to Berlin, seen from every side of the agreement. Illustrative, not live data.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#F4F2ED',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" className={manrope.variable}>
      <body>{children}</body>
    </html>
  );
}
