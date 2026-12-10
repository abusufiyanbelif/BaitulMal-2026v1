'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const CreateEducationStoryInputSchema = z.object({
  reportDataUris: z
    .array(z.string())
    .describe(
      'A list of educational documents (images or PDFs) as data URIs or remote URLs.'
    ),
});

export type CreateEducationStoryInput = z.infer<typeof CreateEducationStoryInputSchema>;

const CreateEducationStoryOutputSchema = z.object({
  story: z.string().describe("A summary of the student's academic journey and achievements based on the provided documents."),
  isCorrectType: z.boolean().describe('A flag indicating if the uploaded documents appear to be of the correct type (educational).'),
});

export type CreateEducationStoryOutput = z.infer<typeof CreateEducationStoryOutputSchema>;

export async function createEducationStory(
  input: CreateEducationStoryInput
): Promise<CreateEducationStoryOutput> {
  const normalizedUris = await Promise.all(input.reportDataUris.map((u) => resolveMediaDataUri(u)));
  return createEducationStoryFlow({ reportDataUris: normalizedUris });
}

const prompt = ai.definePrompt({
  name: 'createEducationStoryPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: CreateEducationStoryInputSchema },
  output: { schema: CreateEducationStoryOutputSchema },
  prompt: `You are an expert academic advisor. Your goal is to create a concise summary of a student's academic journey from images or PDFs (transcripts, mark sheets, certificates, fee receipts). First, determine if the documents appear to be educational.

If the documents are not educational, create a general summary of their content.

Documents:
  {{#each reportDataUris}}
  Document: {{media url=this}}
  {{/each}}
`,
});

const createEducationStoryFlow = ai.defineFlow(
  {
    name: 'createEducationStoryFlow',
    inputSchema: CreateEducationStoryInputSchema,
    outputSchema: CreateEducationStoryOutputSchema,
  },
  async (input: CreateEducationStoryInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return a valid output.');
    }
    return output;
  }
);
