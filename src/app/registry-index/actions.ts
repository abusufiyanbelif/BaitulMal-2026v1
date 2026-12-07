'use server';

import fs from 'fs/promises';
import path from 'path';

export interface ReadDocResult {
  success: boolean;
  content?: string;
  relativePath?: string;
  error?: string;
}

/**
 * Safely reads a markdown documentation file from the repository's `docs/` directory.
 */
export async function readRegistryDocAction(docPath: string): Promise<ReadDocResult> {
  try {
    if (!docPath || typeof docPath !== 'string') {
      return { success: false, error: 'Document path is required.' };
    }

    const docsRoot = path.resolve(process.cwd(), 'docs');
    const normalizedInput = docPath.replace(/\\/g, '/').replace(/^\/+/, '');
    const candidatePath = path.resolve(process.cwd(), normalizedInput);

    // Prevent path traversal outside `docs/` and restrict to Markdown files.
    const isInsideDocs =
      candidatePath.startsWith(docsRoot + path.sep) &&
      candidatePath.toLowerCase().endsWith('.md');

    if (!isInsideDocs) {
      return { success: false, error: 'Invalid documentation path.' };
    }

    const content = await fs.readFile(candidatePath, 'utf8');
    return {
      success: true,
      content,
      relativePath: path.relative(process.cwd(), candidatePath).replace(/\\/g, '/'),
    };
  } catch (error: any) {
    return {
      success: false,
      error: error?.code === 'ENOENT' ? 'Documentation file not found.' : (error?.message || 'Failed to read document.'),
    };
  }
}
