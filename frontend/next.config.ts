import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['pdfkit', 'pptxgenjs'],
  outputFileTracingIncludes: {
    '/api/presentation/pdf': ['./node_modules/pdfkit/**/*'],
  },
};

export default nextConfig;
