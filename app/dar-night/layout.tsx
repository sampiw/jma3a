import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "دار الغولة · الليلة اللّولة | Jma3a",
  description:
    "دخل للرياض مع نورة، تبع الصوت وواجه مولات القناع فهاد التجربة المغربية ثلاثية الأبعاد.",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "دار الغولة",
  },
};

export default function NightLayout({ children }: { children: ReactNode }) {
  return children;
}
