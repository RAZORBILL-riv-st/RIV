import type { Metadata } from "next";
import { AuthContextProvider } from "@/components/AuthContextProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Razorbill — Intellectual Vault & Multi-Tenant Gallery Core for Photography Studios",
  description:
    "Razorbill builds custom cloud storage, tenant-isolated gallery architectures, and bespoke client portals for mid-sized and large photography studios.",
  icons: {
    icon: [
      {
        url: "/brand/razorbill-mark-dark.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/brand/razorbill-mark-white.png",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    apple: "/brand/razorbill-mark-dark.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-obsidian antialiased">
        <AuthContextProvider>{children}</AuthContextProvider>
      </body>
    </html>
  );
}

