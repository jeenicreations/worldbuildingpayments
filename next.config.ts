import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["googleapis", "exceljs", "nodemailer"],
};

export default nextConfig;
