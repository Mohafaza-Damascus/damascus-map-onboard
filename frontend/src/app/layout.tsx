import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "./globals.css";

const qomra = localFont({
  src: [
    {
      path: "../../public/fonts/itfQomraArabic-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/itfQomraArabic-Medium.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/fonts/itfQomraArabic-Bold.woff2",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../public/fonts/itfQomraArabic-Black.woff2",
      weight: "900",
      style: "normal",
    },
  ],
  variable: "--font-qomra",
  display: "swap",
});

const APP_NAME = "خريطة دمشق";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#064239",
};

export const metadata: Metadata = {
  title: "محافظة دمشق",
  description:
    "المنصة الجغرافية الرسمية لمحافظة دمشق - الخريطة المتجهة، شبكة النقل العام، ونقاط الاهتمام المعتمدة",
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: APP_NAME,
  },
  formatDetection: {
    telephone: true,
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: Readonly<RootLayoutProps>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${qomra.variable} h-full w-full antialiased`}
    >
      <body className="h-full w-full overflow-hidden flex flex-col select-none touch-manipulation">
        {children}
      </body>
    </html>
  );
}