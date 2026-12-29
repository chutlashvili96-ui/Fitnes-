import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FORM AI — Your training, in form",
  description: "A considered space for your training, nutrition, and progress.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
