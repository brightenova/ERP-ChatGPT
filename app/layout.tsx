import type { Metadata } from "next";
import "./globals.css";
import "./redesign.css";
import WorkspaceShell from "@/components/WorkspaceShell";
import Providers from "@/components/Providers";

export const metadata: Metadata = {
  title: "Brightenova · School ERP",
  description: "A clear, modern workspace for school administration.",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
    googleBot: {
      index: false,
      follow: false,
      noarchive: true,
      nosnippet: true,
      noimageindex: true,
    },
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Providers><WorkspaceShell>{children}</WorkspaceShell></Providers></body></html>;
}
