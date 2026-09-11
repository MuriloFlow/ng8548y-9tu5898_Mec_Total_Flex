import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { FlowdeskAccessGate } from "@/components/flowdesk/access-gate";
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
  title: "Total Flex OS",
  description: "Sistema mobile-first de Ordem de Serviço da Auto Mecânica Total Flex.",
  applicationName: "Total Flex OS",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/assets/logo.png", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/assets/logo.png",
    apple: "/assets/logo.png",
  },
  appleWebApp: {
    capable: true,
    title: "Total Flex OS",
    statusBarStyle: "default",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white">
        <FlowdeskAccessGate>{children}</FlowdeskAccessGate>
      </body>
    </html>
  );
}
