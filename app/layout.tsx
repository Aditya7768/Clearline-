import type { Metadata } from "next";
import { Archivo, Commissioner, Spline_Sans_Mono } from "next/font/google";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-archivo",
});

const commissioner = Commissioner({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-commissioner",
});

const splineMono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-spline-mono",
});

export const metadata: Metadata = {
  title: "Clearline — News and Trade with Guardrails",
  description:
    "See market news and manage your trades in one place, with guardrails that keep every entry within your rules.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${commissioner.variable} ${splineMono.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
