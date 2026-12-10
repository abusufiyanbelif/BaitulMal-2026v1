'use server';
/**
 * @fileOverview AI flow to extract key details from a payment confirmation image or PDF receipt.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { withAIRetry } from '@/lib/ai-retry';
import { resolveMediaDataUri } from '@/lib/ai-media';

const ScanPaymentScreenshotInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A payment confirmation image or PDF receipt as a data URI ('data:<mimetype>;base64,<encoded_data>') or remote URL."
    ),
});
export type ScanPaymentScreenshotInput = z.infer<typeof ScanPaymentScreenshotInputSchema>;

const ScanPaymentScreenshotOutputSchema = z.object({
  receiverName: z.string().optional().describe('The name of the person or entity who received the payment.'),
  senderName: z.string().optional().describe('The name of the person or entity who made the payment.'),
  amount: z.number().optional().describe('The transaction amount, as a number without currency symbols.'),
  transactionId: z.string().optional().describe('The Transaction ID, UPI Transaction ID, UTR, or Ref No.'),
  date: z.string().optional().describe('The date of the transaction in YYYY-MM-DD format.'),
  upiId: z.string().optional().describe("The sender's UPI ID, if visible (e.g., something@okhdfcbank)."),
  receiverUpiId: z.string().optional().describe("The receiver's UPI ID, if visible (e.g., receiver@okhdfcbank)."),
  receiverBankDetails: z.string().optional().describe("The receiver's bank details (account #, bank name, IFSC) if visible."),
  onlineProvider: z.enum(['Google Pay', 'PhonePe', 'Paytm', 'Amazon Pay', 'WhatsApp Pay', 'Bank Transfer', 'Other']).optional().describe('The payment provider used.'),
});
export type ScanPaymentScreenshotOutput = z.infer<typeof ScanPaymentScreenshotOutputSchema>;

export async function scanPaymentScreenshot(
  input: ScanPaymentScreenshotInput
): Promise<ScanPaymentScreenshotOutput> {
  const normalizedUri = await resolveMediaDataUri(input.photoDataUri);
  return scanPaymentScreenshotFlow({ photoDataUri: normalizedUri });
}

const prompt = ai.definePrompt({
  name: 'scanPaymentScreenshotPrompt',
  model: 'googleai/gemini-2.5-flash',
  input: { schema: ScanPaymentScreenshotInputSchema },
  output: { schema: ScanPaymentScreenshotOutputSchema },
  prompt: `You are an expert OCR agent specializing in parsing financial transaction screenshots and PDF receipts from Indian payment apps (Google Pay, PhonePe, Paytm, Amazon Pay, WhatsApp Pay, BHIM) and bank transfer statements (IMPS, NEFT, RTGS, UPI). Analyze the provided image or PDF document and extract the following details precisely.

1.  **receiverName**: Recipient person or organization name (e.g., "Paid to", "To:", "Beneficiary").
2.  **senderName**: Sender / payer name (e.g., "From:", account holder, or donor name).
3.  **amount**: Main transaction amount as a plain numeric value without currency symbols (e.g., 200 or 1500.50).
4.  **transactionId**: Unique transaction identifier ("UPI Transaction ID", "Transaction ID", "UTR", "Ref No.").
5.  **date**: Date of the transaction formatted strictly as YYYY-MM-DD (if year/month/day is visible).
6.  **upiId**: Sender UPI ID if visible (e.g., name@okhdfcbank).
7.  **receiverUpiId**: Receiver UPI ID if visible.
8.  **receiverBankDetails**: Receiver bank name, masked account number, or IFSC if visible.
9.  **onlineProvider**: Identify the app/method ('Google Pay', 'PhonePe', 'Paytm', 'Amazon Pay', 'WhatsApp Pay', 'Bank Transfer', 'Other').

If any field is not clearly visible, omit it from the output rather than guessing.

---
EXTRACT FROM THIS DOCUMENT:
{{media url=photoDataUri}}
---
`,
});

const scanPaymentScreenshotFlow = ai.defineFlow(
  {
    name: 'scanPaymentScreenshotFlow',
    inputSchema: ScanPaymentScreenshotInputSchema,
    outputSchema: ScanPaymentScreenshotOutputSchema,
  },
  async (input: ScanPaymentScreenshotInput) => {
    const { output } = await withAIRetry(() => prompt(input));
    if (!output) {
      throw new Error('The AI model did not return readable payment details from this document.');
    }
    return output;
  }
);
