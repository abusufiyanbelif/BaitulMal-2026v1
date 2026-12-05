export const DEFAULT_PUBLIC_ORIGIN = 'https://baitulmalsamajiksanstha-solapur.org';

const LEGACY_PLACEHOLDER_HOSTS = new Set(['baitulamalsolapur.com', 'www.baitulamalsolapur.com']);

function normalizeOrigin(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (LEGACY_PLACEHOLDER_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the canonical public base URL for server actions and notifications.
 * Order:
 * 1. Explicit Settings -> Resources `baseUrl` (ignoring legacy placeholder host)
 * 2. `NEXT_PUBLIC_BASE_URL` env var
 * 3. Live incoming request `X-Forwarded-Host` / `Host` header (works across both `.hosted.app` & custom domain)
 * 4. Canonical domain `https://baitulmalsamajiksanstha-solapur.org`
 */
export async function resolveServerBaseUrl(configuredBaseUrl?: string | null): Promise<string> {
  const fromConfig = normalizeOrigin(configuredBaseUrl);
  const isLocalConfig = !!fromConfig && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(fromConfig);
  if (fromConfig && !isLocalConfig) {
    return fromConfig;
  }

  const fromEnv = normalizeOrigin(process.env.NEXT_PUBLIC_BASE_URL);
  if (fromEnv) {
    return fromEnv;
  }

  try {
    const { headers } = await import('next/headers');
    const hdrs = await headers();
    const rawHost = hdrs.get('x-forwarded-host') || hdrs.get('host');
    if (rawHost) {
      const proto = hdrs.get('x-forwarded-proto') || (rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1') ? 'http' : 'https');
      const fromHeader = normalizeOrigin(`${proto}://${rawHost.split(',')[0].trim()}`);
      if (fromHeader) return fromHeader;
    }
  } catch {
    // Not inside a Next.js request context
  }

  return fromConfig || DEFAULT_PUBLIC_ORIGIN;
}
