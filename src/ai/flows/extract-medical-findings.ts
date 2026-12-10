'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ExtractMedicalFindingsInputSchema = z.object({
  reportDataUri: z
    .string()
    .describe(
      "An image or PDF of a medical report as a data URI or remote URL."
    ),
});

export type ExtractMedicalFindingsInput = z.infer<typeof ExtractMedicalFindingsInputSchema>;

const FindingSchema = z.object({
  finding: z.string().describe('A specific observation or finding from the report.'),
  details: z.string().optional().default('').describe('Any relevant details, measurements, or notes about the finding.'),
});

const ExtractMedicalFindingsOutputSchema = z.object({
  diagnosis: z.string().optional().default('').describe('The main diagnosis or impression from the report.'),
  findings: z.array(FindingSchema).default([]).describe('A structured list of key findings from the medical report.'),
});

export type ExtractMedicalFindingsOutput = z.infer<typeof ExtractMedicalFindingsOutputSchema>;

export async function extractMedicalFindings(
  input: ExtractMedicalFindingsInput
): Promise<ExtractMedicalFindingsOutput> {
  const normalizedUri = await resolveMediaDataUri(input.reportDataUri);
  return extractMedicalFindingsFlow({ reportDataUri: normalizedUri });
}

const prompt = ai.definePrompt({
  name: 'extractMedicalFindingsPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ExtractMedicalFindingsInputSchema },
  output: { schema: ExtractMedicalFindingsOutputSchema },
  prompt: `You are an expert medical analyst tasked with extracting key information from a medical report (image or PDF).

  Analyze the provided document and extract the diagnosis and key findings.

  Document:
  ---
  {{media url=reportDataUri}}
  ---

  Ensure that the diagnosis and findings are accurate and comprehensive.
`,
});

const extractMedicalFindingsFlow = ai.defineFlow(
  {
    name: 'extractMedicalFindingsFlow',
    inputSchema: ExtractMedicalFindingsInputSchema,
    outputSchema: ExtractMedicalFindingsOutputSchema,
  },
  async (input: ExtractMedicalFindingsInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return valid medical findings.');
    }
    return output;
  }
);
