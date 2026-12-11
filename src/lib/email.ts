import "server-only";

/** Public base URL of the app, used to build invite / password-reset links. */
export function baseUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Send an email. If `SMTP_URL` is configured, delivers via nodemailer; otherwise
 * (dev/default) logs the message to the server console so invite / reset links are
 * still testable locally without an external service.
 */
export async function sendEmail(msg: EmailMessage): Promise<void> {
  const smtpUrl = process.env.SMTP_URL;
  const from = process.env.EMAIL_FROM ?? "Kanban <no-reply@example.com>";

  if (!smtpUrl) {
    console.log(
      `\n[email] (dev transport — set SMTP_URL to deliver for real)\n` +
        `  to:      ${msg.to}\n` +
        `  subject: ${msg.subject}\n` +
        `  ${msg.text.replace(/\n/g, "\n  ")}\n`,
    );
    return;
  }

  // Lazy import keeps nodemailer out of the graph unless SMTP is configured.
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport(smtpUrl);
  await transport.sendMail({
    from,
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
    html: msg.html ?? msg.text,
  });
}
