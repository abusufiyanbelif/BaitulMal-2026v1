import { NextResponse } from 'next/server';
import { detectMimeTypeFromBuffer } from '@/lib/ai-media';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const imageUrl = searchParams.get('url');

  if (!imageUrl) {
    return new NextResponse('URL parameter is required', { status: 400 });
  }

  // System Safeguard: Ensure we only proxy absolute remote URLs
  if (!imageUrl.startsWith('http')) {
    console.warn(`[Image Proxy] Attempted to proxy non-remote URL: ${imageUrl}`);
    return new NextResponse('Only remote URLs can be proxied', { status: 400 });
  }

  try {
    const response = await fetch(imageUrl);

    if (!response.ok) {
      return new NextResponse(`Failed to fetch image: ${response.statusText}`, { status: response.status });
    }

    const imageBuffer = await response.arrayBuffer();
    const buf = Buffer.from(imageBuffer);
    const contentType = detectMimeTypeFromBuffer(buf, response.headers.get('content-type'));

    return new NextResponse(imageBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('Image proxy error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
