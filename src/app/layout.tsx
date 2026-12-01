import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Homeport • Minimalist Newsletter Reader',
  description: 'AI-curated subscription mail aggregator with dynamic theming and Chinese cloud archival',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--background)] text-[var(--foreground)] selection:bg-amber-100 selection:text-amber-900">
        {children}
      </body>
    </html>
  );
}
