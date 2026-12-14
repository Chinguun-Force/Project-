import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { TRPCProvider } from "../src/providers/trpc";
import { PwaClient } from "@/components/PwaClient";
import { OfflineSyncBridge } from "@/components/OfflineSyncBridge";
import { AuthProvider } from "@/context/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import { SerwistProvider } from "@serwist/turbopack/react";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Nomad-Go",
  description: "Adventure tracking and gamification",
  manifest: "/manifest.webmanifest",
  icons: {
    apple: "/icons/icon-192x192.png",
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Nomad-Go",
  },
};

export const viewport: Viewport = {
  themeColor: "#0E1320",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" 
    suppressHydrationWarning
    >
      <body className={inter.className}>
        {/* Offline app shell: service worker built from app/sw.ts. Off in dev. */}
        <SerwistProvider
          swUrl="/serwist/sw.js"
          disable={process.env.NODE_ENV !== "production"}
          reloadOnOnline={false}
        >
          <TRPCProvider>
            <AuthProvider>
              <PwaClient />
              <OfflineSyncBridge />
              {children}
              <Toaster />
            </AuthProvider>
          </TRPCProvider>
        </SerwistProvider>
      </body>
    </html>
  );
}
