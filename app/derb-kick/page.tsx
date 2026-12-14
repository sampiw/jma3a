import type { Metadata } from "next";
import Menu from "./Menu";

export const metadata: Metadata = {
  title: "Derb Kick | كورة الدرب • JMA3A",
  description: "جرّ، صوّب وشوط! ماتش كورة فوق سطوح كازا بوحدك ولا مع صاحبك.",
  openGraph: { images: ["/derb-kick/volley.webp"] },
};

export default function Page() {
  return <Menu/>;
}
