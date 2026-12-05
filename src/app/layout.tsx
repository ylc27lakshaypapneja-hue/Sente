import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-serif-display",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://trysente.com"),
  title: "Sente — Non-Engineering Roles & Internships at Funded US Startups",
  description:
    "Live Sales, GTM, Product, Growth, Ops & Chief of Staff roles—plus internships, new grad & F-1/OPT/H-1B-friendly openings—scraped across 200+ US startup portals every 30 minutes with Founder/VP contacts and instant Direct Pitch templates.",
  keywords: [
    "non-engineering startup jobs",
    "US startup internships",
    "new grad startup jobs",
    "H-1B sponsoring startups",
    "F-1 OPT startup jobs",
    "Chief of Staff jobs",
    "Account Executive startup jobs",
    "Associate Product Manager startups",
  ],
  openGraph: {
    title: "Sente — Non-Engineering Roles & Internships at Funded US Startups",
    description:
      "Find freshly funded US startup roles in Sales, Product, Growth & Ops—including Internships, New Grad, and OPT/H-1B-friendly roles—with 30-min alerts and instant Direct Pitches.",
    url: "https://trysente.com",
    siteName: "Sente",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Sente — Non-Engineering Roles at Funded US Startups",
    description:
      "30-minute speed alerts, OPT/H-1B sponsor signals, and funding-tied Direct Pitch templates for students, new grads, and operators.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-zinc-950 selection:bg-zinc-900 selection:text-white">
        {children}
        <Script id="microsoft-clarity" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){
            c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
            t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
            y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "zo5xghg7jb");`}
        </Script>
      </body>
    </html>
  );
}
