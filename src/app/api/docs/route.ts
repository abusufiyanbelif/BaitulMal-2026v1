import { NextRequest, NextResponse } from 'next/server';
import { readSafeDocsMarkdown } from '@/lib/docs-reader';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const docPath = request.nextUrl.searchParams.get('path') || '';
  const result = await readSafeDocsMarkdown(docPath);
  const status = result.success ? 200 : (result.error === 'Invalid documentation path.' ? 400 : 404);
  return NextResponse.json(result, { status });
}
