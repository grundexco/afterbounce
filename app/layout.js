import "./globals.css";
import "./settings/theme.css";
import { defaultMode, initialAppearanceScript } from "../lib/appearance.mjs";
import ThemeSync from "./settings/theme-sync";
export const metadata = {
  title: "Afterbounce — Pick up where you left off",
  description:
    "Your tracks, their revisions, and the conversation in one place.",
};
export default function Layout({ children }) {
  return (
    <html lang="en" data-mode={defaultMode} suppressHydrationWarning>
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
