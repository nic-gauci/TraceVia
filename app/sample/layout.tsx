import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sample screening result — Tracevia",
  description: "A fictional Tracevia screening showing a potential match and an incomplete check, with a downloadable sample PDF.",
  alternates: { canonical: "/sample" },
};

export default function SampleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
