import type { Metadata } from "next";

const title = "Splat Midnight | صباغة السطح • Jma3a";
const description = "نتا وواحد البوت ضد جوج بوتات. صبغ السطح أكثر من الفريق الوردي فدقيقة!";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    images: [{
      url: "https://jma3a.vercel.app/midnight/rooftop.webp",
      width: 1200,
      height: 630,
      alt: "Splat Midnight on the moonlit rooftop",
    }],
  },
};

export default function MidnightLayout({ children }: { children: React.ReactNode }) {
  return children;
}
