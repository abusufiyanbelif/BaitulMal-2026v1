'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ExtractAndCorrectTextInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo or PDF of a document as a data URI or remote URL."
    ),
});
export type ExtractAndCorrectTextInput = z.infer<typeof ExtractAndCorrectTextInputSchema>;

const ExtractAndCorrectTextOutputSchema = z.object({
  extractedText: z.string().describe('The extracted text from the image or document.'),
});
export type ExtractAndCorrectTextOutput = z.infer<typeof ExtractAndCorrectTextOutputSchema>;

export async function extractAndCorrectText(input: ExtractAndCorrectTextInput): Promise<ExtractAndCorrectTextOutput> {
  const normalizedUri = await resolveMediaDataUri(input.photoDataUri);
  return extractAndCorrectTextFlow({ photoDataUri: normalizedUri });
}

const extractTextPrompt = ai.definePrompt({
  name: 'extractTextPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ExtractAndCorrectTextInputSchema },
  output: { schema: ExtractAndCorrectTextOutputSchema },
  prompt: `You are an OCR (Optical Character Recognition) expert.

  Extract all text cleanly from the following image or PDF document.

  Document: {{media url=photoDataUri}}
  `,
});

const extractAndCorrectTextFlow = ai.defineFlow(
  {
    name: 'extractAndCorrectTextFlow',
    inputSchema: ExtractAndCorrectTextInputSchema,
    outputSchema: ExtractAndCorrectTextOutputSchema,
  },
  async (input: ExtractAndCorrectTextInput) => {
    const { output } = await withAIRetry(() => extractTextPrompt(input));

    if (!output || !output.extractedText) {
      throw new Error('The AI model failed to extract any text. The document might be empty or unreadable.');
    }
    return output;
  }
);
