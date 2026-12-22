import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { obtenerEmpresa } from "@/lib/empresa";
import { variablesTema } from "@/lib/tema";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ordenex", template: "%s · Ordenex" },
  description: "Ordenex: control de prospectos, órdenes de venta, logística y comisiones.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { tema, color_marca } = await obtenerEmpresa();
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} style={variablesTema(tema, color_marca) as CSSProperties}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
