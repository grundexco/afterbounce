import localFont from "next/font/local";
import "./globals.css";
import "./settings/theme.css";
import { defaultMode, initialAppearanceScript } from "../lib/appearance.mjs";
import ThemeSync from "./settings/theme-sync";
const bricolage = localFont({
  src: "./fonts/bricolage-grotesque-latin.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-bricolage",
  fallback: ["system-ui", "sans-serif"],
});

export const metadata = {
  title: "Afterbounce — Every version, from first loop to final bounce.",
  description:
    "Make a video for your next post, collect feedback and keep every version of your tracks together.",
};
export default function Layout({ children }) {
  return (
    <html lang="en" className={bricolage.variable} data-mode={defaultMode} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initialAppearanceScript }} />
      </head>
      <body>
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
