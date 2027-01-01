import type { Metadata } from "next";
import "./globals.css";

const geistSans = { variable: "font-sans" };
const geistMono = { variable: "font-mono" };

export const metadata: Metadata = {
  title: "Flyggo Administrator",
  description: "Flyggo Internal Management Portal",
};

import { ThemeProvider } from "@/components/ThemeProvider";
import { RoleGuardWrapper as RoleGuard } from "@/components/RoleGuardWrapper";
import { GlobalAuthGuardWrapper as GlobalAuthGuard } from "@/components/GlobalAuthGuardWrapper";
import { MobileBlocker } from "@/components/MobileBlocker";
import { CustomModalProvider } from "@/components/CustomModalProvider";
import { NewYearFlashWrapper as NewYearFlash } from "@/components/NewYearFlashWrapper";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <CustomModalProvider>
            <MobileBlocker />
            <RoleGuard />
            <GlobalAuthGuard />
            {children}
            <NewYearFlash />
          </CustomModalProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
