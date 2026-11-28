import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { QaProvider } from "@/context/QaContext";
import { AppShell } from "@/components/layout/AppShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Quality Max — Plataforma de QA | GerenteMax",
  description:
    "Sistema de Quality Assurance baseado nos módulos e telas do ERP GerenteMax, com checklists, anexos Ctrl+V e relatórios por desenvolvedor.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen overflow-hidden antialiased">
        <QaProvider>
          <AppShell>{children}</AppShell>
        </QaProvider>
      </body>
    </html>
  );
}
