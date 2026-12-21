import type { Metadata } from "next";
import { Playwrite_ZA, Poppins } from "next/font/google";
import "./globals.css";
import "./brand-pages.css";
import "./admin-dashboard.css";
import "./admin-dashboard-overview.css";
import "./interest-request.css";
import "./fonts.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});
const playwriteZa = Playwrite_ZA({
  weight: "variable",
  variable: "--font-playwrite-za",
  display: "swap",
});
export const metadata: Metadata = {
  title: "College Finder — Find your fit",
  description: "Explore personalized college matches and source-aware guidance.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${poppins.variable} ${playwriteZa.variable}`}><body>{children}</body></html>;
}
