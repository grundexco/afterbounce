import "./globals.css";
export const metadata = {
  title: "Afterbounce — Pick up where you left off",
  description:
    "Your tracks, their revisions, and the conversation in one place.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
