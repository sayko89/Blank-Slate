import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Blank State — konuştukça büyüyen tuval",
  description: "Boş bir sayfayla başla; ne lazım olduğunu anlat, sayfa seninle birlikte büyüsün.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:ital,wght@0,400..800;1,400..800&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
