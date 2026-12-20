import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { withBasePath } from "@/lib/base-path";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pollard Properties — Utility Intelligence",
  description:
    "Public Pollard Properties utility dashboard covering Arcadia GLTRN spend, Conservice recovery, AppFolio reconciliation, vacant-unit burn, and utility alerts.",
  icons: {
    icon: [
      { url: withBasePath("/favicon.ico") },
      { url: withBasePath("/assets/favicon-32.png"), sizes: "32x32", type: "image/png" },
      { url: withBasePath("/assets/icon-192.png"), sizes: "192x192", type: "image/png" },
    ],
    apple: withBasePath("/assets/apple-touch-icon.png"),
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
