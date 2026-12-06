import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Sofia_Sans_Extra_Condensed } from "next/font/google";
import "./globals.css";
import { siteUrl } from "@/lib/site";
import { Curtain } from "@/components/Curtain";

const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const sofia = Sofia_Sans_Extra_Condensed({ variable: "--font-sofia", subsets: ["latin"], weight: ["800", "900"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: "edge by edge · your brand vs your rival",
  description: "type your brand and your rival. jammie turns both into fighters and lets them fight. who's got the edge?",
  openGraph: {
    title: "edge by edge · your brand vs your rival",
    description: "two brands in. two fighters out. one winner. a free web toy by jammie.",
    images: [{ url: "/api/og/x", width: 1200, height: 630 }],
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/badge.svg" },
};

export const viewport: Viewport = { themeColor: "#FFF4E2", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${hanken.variable} ${sofia.variable} antialiased`}>
      <body className="min-h-dvh">
        {children}
        <Curtain />
      </body>
    </html>
  );
}
