import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai_Looped, Sarabun, Trirong } from "next/font/google";
import "./globals.css";
import { ThemeSync } from "@/components/ThemeSync";
import { PageTracker } from "@/components/PageTracker";
import { Navbar } from "@/components/Navbar";
import { FeedbackModal } from "@/components/FeedbackModal";

const trirong = Trirong({
  subsets: ["latin", "thai"],
  weight: ["400", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const ibmPlexThaiLooped = IBM_Plex_Sans_Thai_Looped({
  subsets: ["latin", "thai"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const sarabun = Sarabun({
  subsets: ["latin", "thai"],
  weight: ["400", "500", "600"],
  variable: "--font-sarabun",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "La Liga Stats — Spanish La Liga Club Analytics",
    template: "%s | La Liga Stats",
  },
  description:
    "Editorial bilingual (EN/TH) analytics platform for Spanish La Liga clubs: matchweek time-travel standings, expected goals (xG), club dossiers, European campaigns, player & club comparisons, and tactical board studio.",
  keywords: [
    "La Liga",
    "La Liga Stats",
    "Spanish Football Analytics",
    "xG",
    "Real Madrid",
    "Barcelona",
    "Atletico Madrid",
    "Copa del Rey",
    "Tactical Board",
  ],
  openGraph: {
    title: "La Liga Stats — Spanish La Liga Club Analytics",
    description:
      "Matchweek time-travel standings, xG analytics, club dossiers, player comparisons, and tactical studio for Spanish La Liga.",
    type: "website",
    siteName: "La Liga Stats",
  },
};

const themeBootstrapScript = `
(function() {
  try {
    var raw = localStorage.getItem('laligastats-prefs-v1');
    if (!raw) return;
    var parsed = JSON.parse(raw);
    var state = parsed && parsed.state ? parsed.state : null;
    if (state && state.theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
    if (state && state.lang === 'th') {
      document.documentElement.lang = 'th';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${trirong.variable} ${ibmPlexThaiLooped.variable} ${sarabun.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
      </head>
      <body className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)] antialiased">
        <ThemeSync />
        <PageTracker />
        <Navbar />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>
        <footer
          className="mt-12 border-t py-6 text-center text-xs text-[var(--text-muted)]"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
            <span className="font-display font-semibold text-[var(--text-secondary)]">
              La Liga Stats — Spanish La Liga Club Analytics
            </span>
            <span>Static Export • Cloudflare Pages &amp; D1 • EN / ไทย</span>
          </div>
        </footer>
        <FeedbackModal />
      </body>
    </html>
  );
}
