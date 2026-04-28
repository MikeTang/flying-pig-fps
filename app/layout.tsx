import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Flying Pig FPS",
  description: "First-person flying pig shooter in a pastel candy forest.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        {/* Nunito — matches the design spec font stack */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;700;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        style={{ margin: 0, padding: 0, overflow: "hidden" }}
        className="antialiased"
      >
        {children}
      </body>
    </html>
  );
}
