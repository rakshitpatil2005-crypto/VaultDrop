/**
 * Outbound email is intentionally minimal. VaultDrop does not require email for
 * core flows (signup is open, links are shared out-of-band). This module is a
 * no-op stub so the rest of the code can call `sendMail` without a provider.
 * Wire a real provider (Resend, Postmark, Supabase Auth emails, …) here later.
 */
export interface MailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail(_input: MailInput): Promise<{ sent: boolean }> {
  if (process.env.NODE_ENV !== "test") {
    console.info(`[vaultdrop:mailer] (stub) would send mail to ${_input.to}: ${_input.subject}`);
  }
  return { sent: false };
}
