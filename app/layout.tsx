import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource/barlow-condensed/latin-700.css";
import "./globals.css";
import ToastProvider from "@/components/toast-provider";

export const metadata: Metadata = {
  title: "FriendlyFit - Friendly Fitness Challenge",
  description:
    "Mobile-first friendly fitness challenge app for groups of friends",
  referrer: "same-origin",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
