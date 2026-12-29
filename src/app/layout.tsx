import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://akash-c17.github.io"),
  title: "MergeForge — Student Engineering & First PR Hub",
  description:
    "Explore 99 open-source student projects across Beginner, Intermediate, and Advanced tracks, inspect live GitHub issues, and ship your first pull request.",
  openGraph: {
    title: "MergeForge — Student Engineering & First PR Hub",
    description:
      "Interactive 3D molecular explorer & 99 starter project folders for students making their first open-source pull request.",
    url: "https://akash-c17.github.io/projecthub/",
    siteName: "MergeForge",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "MergeForge — Student Engineering & First PR Hub",
    description:
      "Explore 99 open-source student projects in 3D, inspect live GitHub issues, and ship your first PR.",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('mergeforge_theme_v1');var d=s==='dark'||(s!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-type="software"
      data-site-kind="software"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-white text-zinc-950 selection:bg-lime-200 selection:text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 dark:selection:bg-lime-300 dark:selection:text-zinc-950">
        <Suspense fallback={<div className="h-16 border-b border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950" />}>
          <Navbar />
        </Suspense>
        <main id="top" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
