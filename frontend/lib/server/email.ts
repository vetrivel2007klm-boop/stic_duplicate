import "server-only";
import { after } from "next/server";
import nodemailer from "nodemailer";

export interface EmailAttachmentInput {
  name: string;
  content: Uint8Array | Buffer;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  provider?: "brevo" | "smtp";
  messageId?: string;
  reason?: string;
}

const DEFAULT_BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const PLACEHOLDER_EMAIL_DOMAIN = "@student.stic.local";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getPortalUrl(): string {
  const base = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return base.replace(/\/+$/, "");
}

async function sendViaSmtp(params: {
  recipient: string;
  toName?: string | null;
  subject: string;
  htmlContent: string;
  textContent?: string;
  attachments?: EmailAttachmentInput[];
}): Promise<SendEmailResult> {
  const user = process.env.EMAIL_USER?.trim();
  const pass = process.env.EMAIL_PASSWORD?.trim();
  const host = process.env.EMAIL_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.EMAIL_PORT || 587);
  const secure = process.env.EMAIL_SECURE === "true";
  const service = process.env.EMAIL_SERVICE?.trim() || undefined;
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || "sticinternshipb";
  const from = process.env.EMAIL_FROM?.trim() || (user ? `${senderName} <${user}>` : "");

  if (!user || !pass || !from) {
    return { sent: false, skipped: true, reason: "SMTP credentials not configured" };
  }

  try {
    const transporter = nodemailer.createTransport({
      ...(service ? { service } : {}),
      host,
      port,
      secure,
      auth: { user, pass },
    });

    const info = await transporter.sendMail({
      from,
      to: params.toName?.trim() ? `${params.toName.trim()} <${params.recipient}>` : params.recipient,
      subject: params.subject,
      html: params.htmlContent,
      text: params.textContent,
      attachments: params.attachments?.map((att) => ({
        filename: att.name,
        content: Buffer.from(att.content),
        contentType: "application/pdf",
      })),
    });
    console.info(`[SMTP] Delivered "${params.subject}" to ${params.recipient} (${info.messageId})`);
    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[SMTP] Error sending "${params.subject}" to ${params.recipient}: ${msg}`);
    return { sent: false, reason: msg };
  }
}

/**
 * Sends a transactional email through Brevo's HTTP v3 API, automatically falling back
 * to configured SMTP (Gmail) if Brevo rejects the request (e.g., unrecognized IP) or isn't set.
 */
export async function sendBrevoEmail(params: {
  toEmail: string | null | undefined;
  toName?: string | null;
  subject: string;
  htmlContent: string;
  textContent?: string;
  attachments?: EmailAttachmentInput[];
}): Promise<SendEmailResult> {
  const recipient = (params.toEmail || "").trim().toLowerCase();
  if (!recipient || recipient.endsWith(PLACEHOLDER_EMAIL_DOMAIN)) {
    return { sent: false, skipped: true, reason: "No valid recipient email address" };
  }

  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim() || process.env.EMAIL_USER?.trim();
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || "sticinternshipb";
  const apiUrl = process.env.BREVO_API_URL?.trim() || DEFAULT_BREVO_API_URL;
  const hasSmtp = Boolean(process.env.EMAIL_USER?.trim() && process.env.EMAIL_PASSWORD?.trim());

  let brevoReason: string | undefined;

  if (apiKey && senderEmail) {
    const payload: Record<string, unknown> = {
      sender: { name: senderName, email: senderEmail },
      to: [{ email: recipient, ...(params.toName?.trim() ? { name: params.toName.trim() } : {}) }],
      subject: params.subject,
      htmlContent: params.htmlContent,
    };

    if (params.textContent) {
      payload.textContent = params.textContent;
    }

    if (params.attachments && params.attachments.length > 0) {
      payload.attachment = params.attachments.map((att) => ({
        name: att.name,
        content: Buffer.from(att.content).toString("base64"),
      }));
    }

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(25_000),
      });

      if (response.ok) {
        const data = (await response.json().catch(() => ({}))) as { messageId?: string };
        return { sent: true, provider: "brevo", messageId: data.messageId };
      }

      const errorText = await response.text().catch(() => `HTTP ${response.status}`);
      brevoReason = `HTTP ${response.status}: ${errorText}`;
      console.warn(`[Brevo] Failed sending "${params.subject}" to ${recipient}: ${brevoReason}`);
    } catch (error) {
      brevoReason = error instanceof Error ? error.message : String(error);
      console.warn(`[Brevo] Error sending "${params.subject}" to ${recipient}: ${brevoReason}`);
    }
  } else {
    brevoReason = !apiKey ? "BREVO_API_KEY not configured" : "BREVO_SENDER_EMAIL not configured";
  }

  if (hasSmtp) {
    const smtpResult = await sendViaSmtp({
      recipient,
      toName: params.toName,
      subject: params.subject,
      htmlContent: params.htmlContent,
      textContent: params.textContent,
      attachments: params.attachments,
    });
    if (smtpResult.sent) return smtpResult;
    const combinedReason = brevoReason ? `Brevo: ${brevoReason}; SMTP: ${smtpResult.reason}` : smtpResult.reason;
    console.error(`[Email] All providers failed for "${params.subject}" to ${recipient}: ${combinedReason}`);
    return { sent: false, reason: combinedReason };
  }

  console.warn(`[Email] Skipped/failed email "${params.subject}" to ${recipient}: ${brevoReason}`);
  return { sent: false, skipped: !apiKey || !senderEmail, reason: brevoReason };
}

/**
 * Runs an email task via Next.js `after()` so serverless runtimes (e.g. Vercel)
 * do not terminate before PDF generation / SMTP / Brevo delivery completes.
 */
export function runInBackgroundEmail(
  taskName: string,
  task: () => Promise<SendEmailResult | void>
): void {
  const execute = async () => {
    try {
      const result = await task();
      if (result && !result.sent && !result.skipped) {
        console.error(`[Email] ${taskName} failed: ${result.reason || "Unknown delivery error"}`);
      }
    } catch (err) {
      console.error(`[Email] ${taskName} threw error:`, err);
    }
  };

  try {
    after(execute);
  } catch {
    void execute();
  }
}

export async function sendStudentWelcomeEmail(params: {
  toEmail: string;
  studentName: string;
  regNo: string;
  initialPassword: string;
  projectName?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  offerLetterPdf?: Uint8Array | Buffer;
  offerLetterFilename?: string;
}): Promise<SendEmailResult> {
  const portalUrl = getPortalUrl();
  const name = params.studentName.trim() || "Student";
  const regNo = params.regNo.trim();
  const project = params.projectName?.trim() || "STIC Internship";
  const dateRange =
    params.startDate && params.endDate
      ? `${params.startDate} to ${params.endDate}`
      : params.startDate || "As scheduled";
  const safeFile = (params.offerLetterFilename || `Offer_Letter_${regNo || "STIC"}.pdf`).replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937; line-height: 1.6;">
      <div style="background: #1e3a8a; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
        <h2 style="margin: 0; font-size: 20px;">Welcome to STIC Internship Portal</h2>
      </div>
      <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
        <p>Dear <strong>${escapeHtml(name)}</strong>,</p>
        <p>Your student account and internship offer letter have been created on the <strong>STIC Internship Portal</strong>.</p>
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 16px; margin: 16px 0;">
          <p style="margin: 0 0 8px;"><strong>Login Portal:</strong> <a href="${escapeHtml(portalUrl)}">${escapeHtml(portalUrl)}</a></p>
          <p style="margin: 0 0 8px;"><strong>Register / ID No:</strong> ${escapeHtml(regNo)}</p>
          <p style="margin: 0 0 8px;"><strong>Login Email:</strong> ${escapeHtml(params.toEmail)}</p>
          <p style="margin: 0;"><strong>Initial Password:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${escapeHtml(params.initialPassword)}</code></p>
        </div>
        <p style="font-size: 13px; color: #475569;">Please change your password immediately after your first login. Your official Offer Letter is attached to this email and is also available in the Student Portal, where you should upload your signed offer letter.</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
        <p style="margin: 0 0 4px;"><strong>Internship Project:</strong> ${escapeHtml(project)}</p>
        <p style="margin: 0;"><strong>Duration:</strong> ${escapeHtml(dateRange)}</p>
      </div>
    </div>
  `.trim();

  const textContent = [
    `Dear ${name},`,
    "",
    "Your student account and internship offer letter have been created on the STIC Internship Portal.",
    `Portal URL: ${portalUrl}`,
    `Register / ID No: ${regNo}`,
    `Login Email: ${params.toEmail}`,
    `Initial Password: ${params.initialPassword}`,
    `Project: ${project}`,
    `Duration: ${dateRange}`,
    "",
    "Please change your password on your first login. Your offer letter PDF is attached and also available in the Student Portal.",
  ].join("\n");

  return sendBrevoEmail({
    toEmail: params.toEmail,
    toName: name,
    subject: "Welcome to STIC Internship Portal — Login Credentials & Offer Letter",
    htmlContent,
    textContent,
    attachments: params.offerLetterPdf ? [{ name: safeFile, content: params.offerLetterPdf }] : undefined,
  });
}

export async function sendCompletionCertificateEmail(params: {
  toEmail: string;
  studentName: string;
  regNo: string;
  projectName?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  certificatePdf: Uint8Array | Buffer;
  certificateFilename?: string;
}): Promise<SendEmailResult> {
  const portalUrl = getPortalUrl();
  const name = params.studentName.trim() || "Student";
  const regNo = params.regNo.trim();
  const project = params.projectName?.trim() || "STIC Internship";
  const dateRange =
    params.startDate && params.endDate
      ? `${params.startDate} to ${params.endDate}`
      : params.startDate || "Completed";
  const safeFile = (params.certificateFilename || `Completion_Certificate_${regNo || "STIC"}.pdf`).replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937; line-height: 1.6;">
      <div style="background: #047857; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
        <h2 style="margin: 0; font-size: 20px;">Internship Completion Certificate Approved</h2>
      </div>
      <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
        <p>Dear <strong>${escapeHtml(name)}</strong>,</p>
        <p>Congratulations! Your internship completion certificate has been <strong>approved</strong> by the administrator.</p>
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 16px; margin: 16px 0;">
          <p style="margin: 0 0 8px;"><strong>Register / ID No:</strong> ${escapeHtml(regNo)}</p>
          <p style="margin: 0 0 8px;"><strong>Project:</strong> ${escapeHtml(project)}</p>
          <p style="margin: 0;"><strong>Internship Period:</strong> ${escapeHtml(dateRange)}</p>
        </div>
        <p>Your Completion Certificate PDF is attached to this email and is also available for download inside your <a href="${escapeHtml(portalUrl)}">Student Portal</a>.</p>
      </div>
    </div>
  `.trim();

  const textContent = [
    `Dear ${name},`,
    "",
    "Congratulations! Your STIC internship completion certificate has been approved.",
    `Register / ID No: ${regNo}`,
    `Project: ${project}`,
    `Internship Period: ${dateRange}`,
    "",
    `Your Completion Certificate PDF is attached and also available in the Student Portal (${portalUrl}).`,
  ].join("\n");

  return sendBrevoEmail({
    toEmail: params.toEmail,
    toName: name,
    subject: "Congratulations! STIC Internship Completion Certificate Approved",
    htmlContent,
    textContent,
    attachments: [{ name: safeFile, content: params.certificatePdf }],
  });
}

export async function sendAbsenceNotificationEmail(params: {
  toEmail: string;
  studentName: string;
  regNo: string;
  date: string;
  projectName?: string | null;
}): Promise<SendEmailResult> {
  const portalUrl = getPortalUrl();
  const name = params.studentName.trim() || "Student";
  const regNo = params.regNo.trim();
  const project = params.projectName?.trim() || "STIC Internship";

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937; line-height: 1.6;">
      <div style="background: #b91c1c; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
        <h2 style="margin: 0; font-size: 20px;">Internship Attendance Alert — Absent</h2>
      </div>
      <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
        <p>Dear <strong>${escapeHtml(name)}</strong>,</p>
        <p>This is to notify you that you were marked <strong>Absent</strong> for your internship session.</p>
        <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 16px; margin: 16px 0;">
          <p style="margin: 0 0 8px;"><strong>Date:</strong> ${escapeHtml(params.date)}</p>
          <p style="margin: 0 0 8px;"><strong>Register / ID No:</strong> ${escapeHtml(regNo)}</p>
          <p style="margin: 0;"><strong>Internship Project:</strong> ${escapeHtml(project)}</p>
        </div>
        <p style="font-size: 13px; color: #475569;">Please maintain 100% internship attendance to remain eligible for your Completion Certificate. You can view your attendance history in the <a href="${escapeHtml(portalUrl)}">Student Portal</a>. If you believe this was marked in error or have an approved OD, please contact your mentor or administrator immediately.</p>
      </div>
    </div>
  `.trim();

  const textContent = [
    `Dear ${name},`,
    "",
    `You were marked Absent for your STIC internship on ${params.date}.`,
    `Register / ID No: ${regNo}`,
    `Project: ${project}`,
    "",
    `Please check your attendance in the Student Portal (${portalUrl}) or contact your mentor/admin if there is a discrepancy.`,
  ].join("\n");

  return sendBrevoEmail({
    toEmail: params.toEmail,
    toName: name,
    subject: `STIC Internship Attendance Alert — Marked Absent (${params.date})`,
    htmlContent,
    textContent,
  });
}

export async function sendMentorWelcomeEmail(params: {
  toEmail: string;
  mentorName: string;
  initialPassword: string;
  isPasswordReset?: boolean;
}): Promise<SendEmailResult> {
  const portalUrl = getPortalUrl();
  const name = params.mentorName.trim() || "Mentor";
  const email = params.toEmail.trim().toLowerCase();
  const title = params.isPasswordReset
    ? "STIC Mentor Portal — Password Reset"
    : "Welcome to STIC Mentor Portal";
  const intro = params.isPasswordReset
    ? "Your STIC Mentor Portal login password has been reset by the administrator."
    : "Your STIC Mentor Portal account has been created.";

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937; line-height: 1.6;">
      <div style="background: #1d4ed8; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
        <h2 style="margin: 0; font-size: 20px;">${escapeHtml(title)}</h2>
      </div>
      <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
        <p>Dear <strong>${escapeHtml(name)}</strong>,</p>
        <p>${escapeHtml(intro)}</p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 16px 0;">
          <p style="margin: 0 0 8px;"><strong>Login Portal:</strong> <a href="${escapeHtml(portalUrl)}">${escapeHtml(portalUrl)}</a></p>
          <p style="margin: 0 0 8px;"><strong>Login Email:</strong> ${escapeHtml(email)}</p>
          <p style="margin: 0;"><strong>Password:</strong> <code>${escapeHtml(params.initialPassword)}</code></p>
        </div>
        <p style="font-size: 13px; color: #475569;">Please log in with the Mentor tab using these credentials and update your password on first login.</p>
      </div>
    </div>
  `.trim();

  const textContent = [
    `Dear ${name},`,
    "",
    intro,
    `Login Portal: ${portalUrl}`,
    `Login Email: ${email}`,
    `Password: ${params.initialPassword}`,
    "",
    "Please log in with the Mentor role and change your password on first login.",
  ].join("\n");

  return sendBrevoEmail({
    toEmail: email,
    toName: name,
    subject: title,
    htmlContent,
    textContent,
  });
}
