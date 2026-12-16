import type { Metadata } from "next";
import type { ReactNode } from "react";

const title = "دار الغولة 3D · العهد المسكون | Jma3a";
const description =
  "دخل للرياض مع نورة، اختار سحرك وواجه حرّاس الدار. واش غتقبل عهد الغولة؟";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    images: [{
      url: "https://jma3a.vercel.app/dar-night/duel.webp",
      width: 1200,
      height: 714,
      alt: "نورة كتواجه حارس الباب وسط الرياض",
    }],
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
