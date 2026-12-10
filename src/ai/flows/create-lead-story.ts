'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const CreateLeadStoryInputSchema = z.object({
  reportDataUris: z
    .array(z.string())
    .describe(
      'A list of medical report images or PDFs as data URIs or remote URLs.'
    ),
});

export type CreateLeadStoryInput = z.infer<typeof CreateLeadStoryInputSchema>;

const CreateLeadStoryOutputSchema = z.object({
  story: z.string().describe('A lead story abstract for disease diagnostic based on the provided medical reports, or a summary of the documents if they are not medical in nature.'),
  isCorrectType: z.boolean().describe('A flag indicating if the uploaded documents appear to be of the correct type (medical).'),
});

export type CreateLeadStoryOutput = z.infer<typeof CreateLeadStoryOutputSchema>;

export async function createLeadStory(
  input: CreateLeadStoryInput
): Promise<CreateLeadStoryOutput> {
  const normalizedUris = await Promise.all(input.reportDataUris.map((u) => resolveMediaDataUri(u)));
  return createLeadStoryFlow({ reportDataUris: normalizedUris });
}

const prompt = ai.definePrompt({
  name: 'createLeadStoryPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: CreateLeadStoryInputSchema },
  output: { schema: CreateLeadStoryOutputSchema },
  prompt: `You are an expert analyst. Your primary goal is to create a lead story abstract for a disease diagnostic by synthesizing findings from medical reports (images or PDFs). First, determine if the documents appear to be medical reports. Set the 'isCorrectType' flag to true if they are, and false otherwise.

If the provided documents are not medical reports, create a concise summary or a coherent narrative based on the information available in them.

Documents:
  {{#each reportDataUris}}
  Document: {{media url=this}}
  {{/each}}
`,
});

const createLeadStoryFlow = ai.defineFlow(
  {
    name: 'createLeadStoryFlow',
    inputSchema: CreateLeadStoryInputSchema,
    outputSchema: CreateLeadStoryOutputSchema,
  },
  async (input: CreateLeadStoryInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return a valid output.');
    }
    return output;
  }
);
