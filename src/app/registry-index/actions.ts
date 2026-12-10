'use server';

import { readSafeDocsMarkdown, type ReadDocResult } from '@/lib/docs-reader';

export type { ReadDocResult };

/**
 * Safely reads a markdown documentation file from the repository's `docs/` directory.
 */
export async function readRegistryDocAction(docPath: string): Promise<ReadDocResult> {
  return readSafeDocsMarkdown(docPath);
}
