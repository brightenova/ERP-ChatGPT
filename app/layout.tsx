import type { Metadata } from "next";
import "./globals.css";
import WorkspaceShell from "@/components/WorkspaceShell";

export const metadata: Metadata = {
  title: "Brighton Academy · School ERP",
  description: "A clear, modern workspace for school administration."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><WorkspaceShell>{children}</WorkspaceShell></body></html>;
}
