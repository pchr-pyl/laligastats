import type { Metadata, Viewport } from "next";
import { Anuphan, Kanit, Sofia_Sans_Extra_Condensed } from "next/font/google";
import "./globals.css";
import "./redesign.css";
import { MainFrame } from "@/components/MainFrame";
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

// All three are SIL Open Font License, self-hosted at build time by next/font.
const score = Sofia_Sans_Extra_Condensed({
  variable: "--f-score",
  weight: ["700", "900"],
  subsets: ["latin", "latin-ext"],
  display: "swap",
});
const thai = Kanit({
  variable: "--f-thai",
  weight: ["600"],
  subsets: ["thai"],
  display: "swap",
  preload: false,
});
const text = Anuphan({
  variable: "--f-text",
  weight: ["400", "500", "700"],
  subsets: ["latin", "latin-ext", "thai"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3d0d10" },
    { media: "(prefers-color-scheme: dark)", color: "#3d0d10" },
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
      className={`${score.variable} ${thai.variable} ${text.variable}`}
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
        <MainFrame>{children}</MainFrame>
        <footer role="contentinfo" className="dx dx-foot" style={{ paddingBottom: "calc(2.75rem + env(safe-area-inset-bottom))" }}>
          <p>
            <b>La Liga Stats — Spanish La Liga Club Analytics</b>
          </p>
          <p className="dx-foot-src">EN / ไทย • Spanish Football Analytics Archive</p>
          <p>
            <SisterLeagueFooterLink />
          </p>
        </footer>
        <FeedbackModal />
      </body>
    </html>
  );
}
