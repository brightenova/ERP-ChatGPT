import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Brighton Academy · School ERP", description: "A clear, modern workspace for school administration." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
