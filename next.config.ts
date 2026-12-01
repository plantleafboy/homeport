import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['imapflow', 'mailparser', 'jsdom'],
  experimental: {
    // Allows clean server execution of node modules
  }
};

export default nextConfig;
