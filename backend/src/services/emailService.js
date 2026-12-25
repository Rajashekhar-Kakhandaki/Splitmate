const nodemailer = require("nodemailer");

function parseSender(fromValue, fallbackName = "SplitMate") {
  const raw = (fromValue || "").trim();
  if (!raw) return null;

  const match = raw.match(/^(?:"?([^"<]+?)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || fallbackName).trim(),
      email: match[2].trim(),
    };
  }

  return { name: fallbackName, email: raw };
}

function getEmailConfig() {
  const smtpHost = (process.env.SMTP_HOST || "").trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 587;
  const smtpSecure = process.env.SMTP_SECURE === "true" || smtpPort === 465;
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
  const brevoApiKey = (process.env.BREVO_API_KEY || "").trim();
  const fromAddress = (process.env.EMAIL_FROM || process.env.SMTP_FROM || smtpUser || "").trim();

  const isResendSmtp =
    smtpHost.toLowerCase().includes("resend.com") || smtpUser.toLowerCase() === "resend";

  return {
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    brevoApiKey,
    resendApiKey: resendApiKey || (isResendSmtp && smtpPass ? smtpPass : ""),
    fromAddress,
    hasSmtp: Boolean(smtpHost && smtpUser && smtpPass),
  };
}

function isEmailConfigured() {
  const cfg = getEmailConfig();
  return Boolean(cfg.brevoApiKey || cfg.resendApiKey || cfg.hasSmtp);
}

/**
 * Send an email via HTTPS API (Brevo or Resend — works on hosts like Render Free
 * Tier where outbound SMTP ports 25/465/587 are blocked), or fall back to SMTP
 * via nodemailer. Throws on real delivery failure instead of silently failing.
 *
 * Returns { sent: true, provider } or { sent: false, mocked: true }.
 */
async function sendEmail({ to, subject, text, html, fromName = "SplitMate" }) {
  const cfg = getEmailConfig();
  const sender = parseSender(cfg.fromAddress, fromName);
  const formattedFrom = !cfg.fromAddress
    ? undefined
    : cfg.fromAddress.includes("<")
      ? cfg.fromAddress
      : `"${fromName}" <${cfg.fromAddress}>`;

  // Prefer Brevo HTTPS API (port 443, works with a single verified Gmail sender — no domain needed).
  if (cfg.brevoApiKey) {
    if (!sender || !sender.email) {
      throw new Error("Missing EMAIL_FROM / SMTP_FROM verified sender email for Brevo.");
    }

    const recipients = (Array.isArray(to) ? to : [to]).map((email) => ({ email }));
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": cfg.brevoApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: recipients,
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const detail = data?.message || data?.error || response.statusText || "Unknown Brevo error";
      const err = new Error(`Brevo API error (${response.status}): ${detail}`);
      err.status = response.status;
      err.code = data?.code || "BREVO_ERROR";
      err.responseBody = data;
      throw err;
    }

    return { sent: true, provider: "brevo-api", id: data?.messageId };
  }

  // Next, Resend HTTPS API (port 443) to avoid outbound SMTP port blocking.
  if (cfg.resendApiKey) {
    if (!cfg.fromAddress) {
      throw new Error("Missing SMTP_FROM / EMAIL_FROM sender address for Resend.");
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: formattedFrom,
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const detail = data?.message || data?.error || response.statusText || "Unknown Resend error";
      const err = new Error(`Resend API error (${response.status}): ${detail}`);
      err.status = response.status;
      err.code = data?.name || "RESEND_ERROR";
      err.responseBody = data;
      throw err;
    }

    return { sent: true, provider: "resend-api", id: data?.id };
  }

  // Standard SMTP via nodemailer with explicit timeouts so requests never hang.
  if (cfg.hasSmtp) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      auth: {
        user: cfg.smtpUser,
        pass: cfg.smtpPass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const info = await transporter.sendMail({
      from: formattedFrom,
      to,
      subject,
      text,
      html,
    });

    return { sent: true, provider: "smtp", id: info?.messageId };
  }

  return { sent: false, mocked: true };
}

module.exports = { sendEmail, isEmailConfigured, getEmailConfig };
