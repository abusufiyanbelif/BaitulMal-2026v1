'use server';
/**
 * @fileOverview AI flow to extract key details from an Indian Aadhaar Card image or PDF.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ScanAadhaarInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "An Aadhaar image or e-Aadhaar PDF as a data URI ('data:<mimetype>;base64,<encoded_data>') or remote URL."
    ),
});
export type ScanAadhaarInput = z.infer<typeof ScanAadhaarInputSchema>;

const ScanAadhaarOutputSchema = z.object({
  aadhaarNumber: z.string().optional().describe('The 12-digit Aadhaar Card Number without spaces.'),
  aadhaarName: z.string().optional().describe('The full name of the Aadhaar holder as printed.'),
  aadhaarDob: z.string().optional().describe('The Date of Birth in YYYY-MM-DD format.'),
  aadhaarGender: z.string().optional().describe('Gender (Male, Female, Other).'),
  aadhaarAddress: z.string().optional().describe('The complete residential address as written on the Aadhaar card or e-Aadhaar PDF.'),
});
export type ScanAadhaarOutput = z.infer<typeof ScanAadhaarOutputSchema>;

const prompt = ai.definePrompt({
  name: 'scanAadhaarPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ScanAadhaarInputSchema },
  output: { schema: ScanAadhaarOutputSchema },
  prompt: `You are an expert OCR agent specializing in parsing Indian Aadhaar identification cards and e-Aadhaar PDF documents. Analyze the provided image or PDF and extract the following details precisely.

1.  **aadhaarNumber**: The 12-digit unique Aadhaar number (e.g., 1234 5678 9012). Extract ONLY the 12 numeric digits without spaces.
2.  **aadhaarName**: The full name of the cardholder as printed.
3.  **aadhaarDob**: The cardholder's date of birth. Format strictly as YYYY-MM-DD if full date is printed (or YYYY if only year is printed).
4.  **aadhaarGender**: Gender printed on the card (Male, Female, or Other).
5.  **aadhaarAddress**: Extract the full residential address (including S/O, C/O, D/O, W/O, city, state, PIN code) if present.

If any field is not clearly visible or legible, omit it from the output.

---
EXTRACT FROM THIS DOCUMENT:
{{media url=photoDataUri}}
---
`,
});

export async function scanAadhaarCard(
  input: ScanAadhaarInput
): Promise<ScanAadhaarOutput> {
  const normalizedUri = await resolveMediaDataUri(input.photoDataUri);
  const { output } = await withAIRetry(() => prompt({ photoDataUri: normalizedUri }));
  if (!output) {
    throw new Error('The AI model did not return readable Aadhaar details from this document.');
  }
  return output;
}
