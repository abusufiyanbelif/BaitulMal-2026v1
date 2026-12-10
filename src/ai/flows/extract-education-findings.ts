'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ExtractEducationFindingsInputSchema = z.object({
  reportDataUri: z
    .string()
    .describe(
      "An image or PDF of an educational document as a data URI or remote URL."
    ),
});

export type ExtractEducationFindingsInput = z.infer<typeof ExtractEducationFindingsInputSchema>;

const AchievementSchema = z.object({
  achievement: z.string().describe('A specific achievement, grade, or score from the document.'),
  details: z.string().optional().default('').describe('Any relevant details, dates, or notes about the achievement.'),
});

const ExtractEducationFindingsOutputSchema = z.object({
  institution: z.string().optional().default('').describe('The name of the educational center.'),
  degree: z.string().optional().default('').describe('The degree, course, or examination name.'),
  achievements: z.array(AchievementSchema).default([]).describe('A structured list of key achievements, scores, or grades.'),
});

export type ExtractEducationFindingsOutput = z.infer<typeof ExtractEducationFindingsOutputSchema>;

export async function extractEducationFindings(
  input: ExtractEducationFindingsInput
): Promise<ExtractEducationFindingsOutput> {
  const normalizedUri = await resolveMediaDataUri(input.reportDataUri);
  return extractEducationFindingsFlow({ reportDataUri: normalizedUri });
}

const prompt = ai.definePrompt({
  name: 'extractEducationFindingsPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ExtractEducationFindingsInputSchema },
  output: { schema: ExtractEducationFindingsOutputSchema },
  prompt: `You are an expert academic registrar tasked with extracting key information from an educational document (image or PDF).

  Analyze the provided document and extract the center name, degree/examination, and key achievements or grades.

  Document:
  ---
  {{media url=reportDataUri}}
  ---

  Ensure that the extracted information is accurate and comprehensive.
`,
});

const extractEducationFindingsFlow = ai.defineFlow(
  {
    name: 'extractEducationFindingsFlow',
    inputSchema: ExtractEducationFindingsInputSchema,
    outputSchema: ExtractEducationFindingsOutputSchema,
  },
  async (input: ExtractEducationFindingsInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return valid educational details.');
    }
    return output;
  }
);
