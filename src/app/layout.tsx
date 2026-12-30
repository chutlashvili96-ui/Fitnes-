import type { Metadata } from "next";
import "./globals.css";
import "./i18n.css";
import "./design-system.css";
import "./premium.css";
import { LanguageProvider } from "@/components/language-provider";

export const metadata: Metadata = {
  title: "FORM AI — Your training, in form",
  description: "A considered space for your training, nutrition, and progress.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-theme="dark" suppressHydrationWarning><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
