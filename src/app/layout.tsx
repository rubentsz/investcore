import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { InvestCoreProvider } from "@/context/InvestCoreContext";
import { AppShell } from "@/components/AppShell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "InvestCore — Evaluación y Control Real de Inversiones",
  description:
    "Plataforma minimalista de finanzas cuantitativas para evaluar, simular y controlar inversiones reales frente a lo proyectado (VAN, TIR, Payback, Cap Rate).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FFFFFF] text-zinc-900">
        <InvestCoreProvider>
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#FFFFFF] flex items-center justify-center text-xs text-zinc-400">
                Cargando InvestCore...
              </div>
            }
          >
            <AppShell>{children}</AppShell>
          </Suspense>
        </InvestCoreProvider>
      </body>
    </html>
  );
}
