import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Twiggy Genie · AI Food Ordering",
  description:
    "Order safe, personalized food from any AI assistant with live tracking and built-in dietary protection.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-[#080c14] font-sans text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
