import type { Metadata } from "next";
import type { ReactNode } from "react";

const title = "دار الغولة 3D · عرس الجنون | Jma3a";
const description =
  "دوز الليلة اللّولة فالرياض مع نورة، ولا عزم صاحبك لعرس الجنون وواجهو العروسة بجوج.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    images: [
      {
        url: "https://jma3a.vercel.app/dar-night/wedding/cover.webp",
        width: 1536,
        height: 1024,
        alt: "نورة والعروسة فعرس الجنون",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "دار الغولة",
  },
};

export default function NightLayout({ children }: { children: ReactNode }) {
  return children;
}
