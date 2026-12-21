import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: {
    default: "PantauDuit - Pantau pengeluaran, kekayaan, dan investasi",
    template: "%s · PantauDuit",
  },
  description:
    "Platform manajemen keuangan dan investasi pribadi untuk pengguna Indonesia. Catat pemasukan, pengeluaran, dan transfer; pantau dompet, aset, target tabungan, dan portofolio saham IDX dalam satu akun.",
  applicationName: "PantauDuit",
  keywords: ["pantau duit", "pantauduit", "keuangan pribadi", "pencatatan pengeluaran", "portofolio saham", "IDX", "target tabungan"],
};

export const viewport: Viewport = {
  themeColor: "#0D141C",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
