import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Theme } from "@radix-ui/themes";
import { KeycloakProvider } from "@/providers/KeycloakProvider";
import { RealtimeProvider } from "@/providers/RealtimeProvider";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Management Console",
  description: "Universal Auth System Management Console",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Theme appearance="light" accentColor="blue" grayColor="slate">
          <ErrorBoundary>
            <QueryProvider>
              <KeycloakProvider>
                <RealtimeProvider>
                  {children}
                </RealtimeProvider>
              </KeycloakProvider>
            </QueryProvider>
          </ErrorBoundary>
        </Theme>
      </body>
    </html>
  );
}
