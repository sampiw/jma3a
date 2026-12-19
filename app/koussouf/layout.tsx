import type { Metadata, Viewport } from "next";
import "@fontsource-variable/cairo";
import styles from "./koussouf.module.css";

export const metadata: Metadata = {
  title: "KOUSSOUF · كُسوف",
  description:
    "A flagship WebGPU Moroccan dark-fantasy action pilgrimage. Deflect the Black Sun, forge your Oath, and confront Sultan Al-Ghamam.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KOUSSOUF",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#07070d",
};

export default function KoussoufLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div dir="ltr" className={styles.rootViewport}>
      {children}
    </div>
  );
}
