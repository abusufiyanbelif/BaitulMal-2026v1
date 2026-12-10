/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone output is required for many App Hosting environments
  output: 'standalone',
  async rewrites() {
    return [
      {
        source: '/__/auth/action',
        destination: '/auth/action',
      },
    ];
  },
  // Force a fresh build to resolve bundle sync errors (ChunkLoadError).
  // Build Timestamp: 2026-04-12-20-30
  reactStrictMode: true,
  allowedDevOrigins: [
    "https://*.cloudworkstations.dev",
    "https://*.cluster-edb2jv34dnhjisxuq5m7l37ccy.cloudworkstations.dev",
    "*.cloudworkstations.dev",
    "*.cluster-edb2jv34dnhjisxuq5m7l37ccy.cloudworkstations.dev",
    "6000-firebase-studio-1757160189526.cluster-edb2jv34dnhjisxuq5m7l37ccy.cloudworkstations.dev"
  ],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
      },
    ],
  },
  experimental: {
    serverComponentsExternalPackages: ['genkit', '@genkit-ai/google-genai', '@genkit-ai/core', '@genkit-ai/ai', '@genkit-ai/flow'],
    outputFileTracingExcludes: {
      '*': ['./docs/**/history/**', './logs/**', './scripts/**'],
    },
    outputFileTracingIncludes: {
      '/registry-index': [
        './docs/*.md',
        './docs/system_manual/*.md',
        './docs/user-guides/*.md',
        './docs/architecture/*.md',
        './docs/releases/*.md',
      ],
      '/api/docs': [
        './docs/*.md',
        './docs/system_manual/*.md',
        './docs/user-guides/*.md',
        './docs/architecture/*.md',
        './docs/releases/*.md',
      ],
    },
    serverActions: {
      allowedOrigins: [
        'baitulmalsamajiksanstha-solapur.org',
        'www.baitulmalsamajiksanstha-solapur.org',
        '*.hosted.app',
        'localhost:3000',
      ],
    },
  },
};

module.exports = nextConfig;
