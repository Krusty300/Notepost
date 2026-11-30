import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { OrganizationProvider } from "@/components/organization/organization-provider";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const bricolage = localFont({
  src: "./fonts/Bricolage-Grotesque.var.woff2",
  variable: "--font-bricolage",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const siteTitle = "Notepost — a calm place for your thoughts";
const siteDescription =
  "A small, fast place to write, pin, tag, and search your notes.";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: siteTitle,
    template: "%s · Notepost",
  },
  description: siteDescription,
  applicationName: "Notepost",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "Notepost",
    title: siteTitle,
    description: siteDescription,
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

const appearanceScript = `
(function(){try{
  var root=document.documentElement;
  root.dataset.accent=localStorage.getItem('notes-accent')||'teal';
  root.dataset.contrast=localStorage.getItem('notes-contrast')||'normal';
}catch(e){}})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={bricolage.variable} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-[calc(1rem+var(--safe-left))] focus:top-[calc(1rem+var(--safe-top))] focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg"
        >
          Skip to content
        </a>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <OrganizationProvider>{children}</OrganizationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
