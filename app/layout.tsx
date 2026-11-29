import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import BarraTitulo from "./components/BarraTitulo";

export const metadata: Metadata = {
  title: "SEGOV.TECH",
  description: "Inteligência Pública - Decisões baseadas em dados, entregas dentro da lei.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "SEGOV.TECH", statusBarStyle: "black-translucent" },
};

// celular: largura real da tela, sem zoom forçado, e barra do navegador na cor do menu
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f172a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">
        <BarraTitulo />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
