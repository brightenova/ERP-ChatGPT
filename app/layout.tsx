import type { Metadata } from "next";
import "./globals.css";
import "./redesign.css";
import WorkspaceShell from "@/components/WorkspaceShell";
import Providers from "@/components/Providers";

export const metadata: Metadata = {
  title: "Brighton Academy · School ERP",
  description: "A clear, modern workspace for school administration."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Providers><WorkspaceShell>{children}</WorkspaceShell></Providers></body></html>;
}
