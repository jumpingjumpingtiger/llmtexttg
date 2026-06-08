import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Novel Tomography · LLM Text Tomography",
  description:
    "Upload a novel and let an LLM generate a tomography (llmtt) map. Drag the slice axis to watch event circles appear, grow, and vanish.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen font-mono antialiased">{children}</body>
    </html>
  );
}
