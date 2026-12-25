import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai_Looped, Sarabun, Trirong } from "next/font/google";
import "./globals.css";
import { ThemeSync } from "@/components/ThemeSync";
import { PageTracker } from "@/components/PageTracker";
import { Navbar, SisterLeagueFooterLink } from "@/components/Navbar";
import { FeedbackModal } from "@/components/FeedbackModal";
import {
  BASE_OG,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  buildWebsiteJsonLd,
} from "@/lib/seo";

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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0a0b" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: "%s | La Liga Stats",
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.svg",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  keywords: [
    "La Liga",
    "La Liga Stats",
    "Spanish Football Analytics",
    "xG",
    "Real Madrid",
    "Barcelona",
    "Atlético Madrid",
    "Copa del Rey",
    "Tactical Board",
  ],
  openGraph: {
    ...BASE_OG,
    title: DEFAULT_TITLE,
    description:
      "13-season matchweek time-travel standings, xG analytics, tactical match reports, club dossiers, player comparisons, and interactive tactical studio for Spanish La Liga.",
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description:
      "Bilingual (EN/TH) Spanish La Liga club analytics, time-travel standings, tactical match reports, and interactive tactical board.",
    images: [OG_IMAGE.url],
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
  const websiteJsonLd = JSON.stringify(buildWebsiteJsonLd());

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${trirong.variable} ${ibmPlexThaiLooped.variable} ${sarabun.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: websiteJsonLd }}
        />
      </head>
      <body className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text)] antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <ThemeSync />
        <PageTracker />
        <Navbar />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6"
        >
          {children}
        </main>
        <footer
          role="contentinfo"
          className="mt-12 border-t py-6 text-center text-xs text-[var(--text-muted)]"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))",
          }}
        >
          <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-2 px-4 pr-16 sm:flex-row sm:px-6 sm:pr-20">
            <span className="font-display font-semibold text-[var(--text-secondary)]">
              La Liga Stats — Spanish La Liga Club Analytics
            </span>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <SisterLeagueFooterLink />
              <span aria-hidden="true" className="hidden sm:inline">
                •
              </span>
              <span>EN / ไทย • Spanish Football Analytics Archive</span>
            </div>
          </div>
        </footer>
        <FeedbackModal />
      </body>
    </html>
  );
}
