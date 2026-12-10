import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/app/providers";
import { asset } from "@/lib/base-path";

export const metadata: Metadata = {
  title: { default: "LifeUp", template: "%s · LifeUp" },
  description: "Daily routine, habits and personal growth",
  applicationName: "LifeUp",
  appleWebApp: { capable: true, title: "LifeUp", statusBarStyle: "default" },
  icons: { icon: asset("/icon.svg"), apple: asset("/icon-192.png") },
};

export const viewport: Viewport = {
  themeColor: "#fafaf8",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          // apply the saved theme before paint to avoid a light flash
          dangerouslySetInnerHTML={{
            __html: `try{var p=JSON.parse(localStorage.getItem('lifeup-prefs')||'{}').state||{};var t=p.theme||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
