import './globals.css';
export const metadata = { title: 'YumeRO — Anime pentru români', description: 'Catalog anime, subtitrări RO/EN, calendar episoade, liste, recenzii și chat.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ro"><body>{children}</body></html>;
}
