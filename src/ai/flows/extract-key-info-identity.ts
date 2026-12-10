'use server';
/**
 * @fileOverview Genkit flow for extracting key information from an identity document image or PDF.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ExtractKeyInfoFromAadhaarInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "An identity document image or PDF as a data URI ('data:<mimetype>;base64,<encoded_data>') or remote URL."
    ),
});
export type ExtractKeyInfoFromAadhaarInput = z.infer<
  typeof ExtractKeyInfoFromAadhaarInputSchema
>;

const ExtractKeyInfoFromAadhaarOutputSchema = z.object({
  name: z.string().optional().describe('The full name of the person as it appears on the document.'),
  dob: z.string().optional().describe("The person's Date of Birth in YYYY-MM-DD or DD/MM/YYYY format."),
  gender: z.string().optional().describe("The person's gender (e.g., Male, Female, Other)."),
  aadhaarNumber: z.string().optional().describe('The main ID / Aadhaar / PAN / License number shown on the card.'),
  idType: z.string().optional().describe('Document type detected (Aadhaar, PAN, Voter ID, Passport, Driving License, or Other).'),
  address: z.string().optional().describe('The full residential address including pin code, if visible.'),
});
export type ExtractKeyInfoFromAadhaarOutput = z.infer<
  typeof ExtractKeyInfoFromAadhaarOutputSchema
>;

export async function extractKeyInfoFromAadhaar(
  input: ExtractKeyInfoFromAadhaarInput
): Promise<ExtractKeyInfoFromAadhaarOutput> {
  const normalizedUri = await resolveMediaDataUri(input.photoDataUri);
  return extractKeyInfoFromAadhaarFlow({ photoDataUri: normalizedUri });
}

const prompt = ai.definePrompt({
  name: 'extractKeyInfoFromAadhaarPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ExtractKeyInfoFromAadhaarInputSchema },
  output: { schema: ExtractKeyInfoFromAadhaarOutputSchema },
  prompt: `You are an expert in extracting information from Indian identity documents (Aadhaar card / e-Aadhaar PDF, PAN card, Voter ID, Driving License, Passport). Analyze the provided image or PDF and extract any visible details:
- name: Full name on card
- dob: Date of birth (prefer YYYY-MM-DD)
- gender: Gender if printed (Male / Female / Other)
- aadhaarNumber: Main ID number (for Aadhaar, 12 digits without spaces; for PAN/others, exact alphanumeric ID number)
- idType: Detected document type ('Aadhaar', 'PAN', 'Voter ID', 'Passport', 'Driving License', or 'Other')
- address: Full address with pin code if visible

Omit any field that is not visible on the document rather than guessing.

---
Document: {{media url=photoDataUri}}
---
  `,
});

const extractKeyInfoFromAadhaarFlow = ai.defineFlow(
  {
    name: 'extractKeyInfoFromAadhaarFlow',
    inputSchema: ExtractKeyInfoFromAadhaarInputSchema,
    outputSchema: ExtractKeyInfoFromAadhaarOutputSchema,
  },
  async (input: ExtractKeyInfoFromAadhaarInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return readable ID details from this document.');
    }
    return output;
  }
);
