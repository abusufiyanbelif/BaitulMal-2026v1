'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ExtractBillingDataInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo or PDF of a bill or invoice as a data URI or remote URL."
    ),
});
export type ExtractBillingDataInput = z.infer<typeof ExtractBillingDataInputSchema>;

const PurchasedItemSchema = z.object({
  item: z.string().describe('The name or description of the purchased item.'),
  quantity: z.number().optional().describe('The quantity of the item.'),
  unitPrice: z.number().optional().describe('The price per unit of the item.'),
  totalPrice: z.number().optional().describe('The total price for the line item.'),
});

const ExtractBillingDataOutputSchema = z.object({
  vendorInformation: z.string().optional().default('').describe('The name and contact information of the vendor.'),
  dates: z.string().optional().default('').describe('The billing date and due date, if available.'),
  amounts: z.string().optional().default('').describe('The total amount due and any other relevant amounts.'),
  purchasedItems: z.array(PurchasedItemSchema).default([]).describe('An array of items or services purchased, with their details.'),
});
export type ExtractBillingDataOutput = z.infer<typeof ExtractBillingDataOutputSchema>;

export async function extractBillingDataFromImage(
  input: ExtractBillingDataInput
): Promise<ExtractBillingDataOutput> {
  const normalizedUri = await resolveMediaDataUri(input.photoDataUri);
  return extractBillingDataFlow({ photoDataUri: normalizedUri });
}

const prompt = ai.definePrompt({
  name: 'extractBillingDataPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ExtractBillingDataInputSchema },
  output: { schema: ExtractBillingDataOutputSchema },
  prompt: `You are an expert in extracting data from bills and invoices (image or PDF).

  Please extract the vendor information, dates, amounts, and purchased items from the document provided.

  Document:
  ---
  {{media url=photoDataUri}}
  ---`,
});

const extractBillingDataFlow = ai.defineFlow(
  {
    name: 'extractBillingDataFlow',
    inputSchema: ExtractBillingDataInputSchema,
    outputSchema: ExtractBillingDataOutputSchema,
  },
  async (input: ExtractBillingDataInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return valid billing data.');
    }
    return output;
  }
);
