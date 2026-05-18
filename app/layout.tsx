import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Restaurant Menu",
  description: "Photography-first digital menu for restaurants.",
  manifest: "/manifest.webmanifest",
  // iOS Safari ignores manifest icons for the Add-to-Home-Screen flow and
  // for push-notification icon rendering — it consults the apple-touch-icon
  // link tag instead. Without it, iOS PWA installs show a screenshot
  // thumbnail and push notifications surface without an app icon, which
  // looks broken. 180×180 is the iOS-native size.
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
