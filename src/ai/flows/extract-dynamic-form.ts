'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ExtractDynamicFormInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo or PDF of a form or document as a data URI or remote URL."
    ),
});
export type ExtractDynamicFormInput = z.infer<typeof ExtractDynamicFormInputSchema>;

const KeyValuePairSchema = z.object({
  key: z.string().describe('The label or key for a piece of information found in the document.'),
  value: z.string().describe('The value associated with the corresponding key.'),
});

const TableSchema = z.object({
  name: z.string().describe("A descriptive name for the table, like 'Purchased Items' or 'Contact List'."),
  headers: z.array(z.string()).describe('The column headers for the table.'),
  rows: z.array(z.array(z.string())).describe('The row data for the table, where each inner array represents a row.'),
});

const ExtractDynamicFormOutputSchema = z.object({
  firstName: z.string().optional().describe("The person's first name, if present."),
  lastName: z.string().optional().describe("The person's last name, if present."),
  middleName: z.string().optional().describe("The person's middle name, if present."),
  country: z.string().optional().describe('The country, if present.'),
  state: z.string().optional().describe('The state, if present.'),
  city: z.string().optional().describe('The city, if present.'),
  pinCode: z.string().optional().describe('The pin code or zip code, if present.'),
  fields: z.array(KeyValuePairSchema).default([]).describe('An array of key-value pairs extracted from the document.'),
  tables: z.array(TableSchema).default([]).describe('An array of tables extracted from the document.'),
});
export type ExtractDynamicFormOutput = z.infer<typeof ExtractDynamicFormOutputSchema>;

export async function extractDynamicFormFromImage(
  input: ExtractDynamicFormInput
): Promise<ExtractDynamicFormOutput> {
  const normalizedUri = await resolveMediaDataUri(input.photoDataUri);
  return extractDynamicFormFlow({ photoDataUri: normalizedUri });
}

const prompt = ai.definePrompt({
  name: 'extractDynamicFormPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ExtractDynamicFormInputSchema },
  output: { schema: ExtractDynamicFormOutputSchema },
  prompt: `You are an expert in document analysis and data extraction.

Your task is to analyze the provided image or PDF document and extract all relevant information.

- If a person's full name is present, extract their first, middle, and last names.
- If an address is present, extract the country, state, city, and pin code.
- For simple fields, identify the labels (keys) and their corresponding values (e.g., { key: "First Name", value: "John" }). Remove leading colons from values.
- For tabular data, identify the table's name (if any), its column headers, and all of its rows.

Document:
---
{{media url=photoDataUri}}
---`,
});

const extractDynamicFormFlow = ai.defineFlow(
  {
    name: 'extractDynamicFormFlow',
    inputSchema: ExtractDynamicFormInputSchema,
    outputSchema: ExtractDynamicFormOutputSchema,
  },
  async (input: ExtractDynamicFormInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return valid extracted fields.');
    }
    return output;
  }
);
