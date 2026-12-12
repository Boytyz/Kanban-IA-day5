import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: the FastAPI backend serves the generated out/ directory.
  output: "export",
};

export default nextConfig;
