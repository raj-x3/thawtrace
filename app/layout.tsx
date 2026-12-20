import { Inter } from "next/font/google";
import "@xyflow/react/dist/style.css";
import "./globals.css";
const font = Inter({ subsets: ["latin"], variable: "--inter" });
export const metadata = {
  title: "THAWTRACE | Pharmaceutical Cold Chain Intelligence",
  description:
    "Reconstruct cold-chain incidents and investigate shipment evidence with Northstar Biologistics demo data.",
};
export const viewport = {
  themeColor: "#f5f7fa",
  width: "device-width",
  initialScale: 1,
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`bg-background ${font.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
