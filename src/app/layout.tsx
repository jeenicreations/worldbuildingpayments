import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WORLD BUILDING STAFF — Employee Payment Management System",
  description:
    "Clean, secure employee payment tracking, adjustment approvals, reporting, and Google Sheets synchronization for WORLD BUILDING STAFF.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FFF5F8] text-[#2D2D34] antialiased">
        {children}
      </body>
    </html>
  );
}
