import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DairyFlow — Distribution & Checks Prototype",
  description:
    "Simpler distribution tracking, checks, and hybrid upload prototype for Sid's Farm (DEMO DATA).",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col df-grid-bg text-[var(--df-ink)]">
        {children}
      </body>
    </html>
  );
}
