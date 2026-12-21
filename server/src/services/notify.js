import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { env } from '../config/env.js';

let cachedResendClient = null;
let cachedResendKey = '';
let cachedGmailTransport = null;
let cachedGmailCredKey = '';

const SERVICE_SENDER_EMAIL = 'laundryshareservice@gmail.com';
const SITE_URL = env.clientUrl || 'https://laundry-sharing-platform.onrender.com';

function getGmailTransport() {
  if (!env.gmailAppPassword) return null;
  const user = env.gmailUser || SERVICE_SENDER_EMAIL;
  const credKey = `${user}:${env.gmailAppPassword}`;
  if (!cachedGmailTransport || cachedGmailCredKey !== credKey) {
    cachedGmailTransport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user,
        pass: env.gmailAppPassword,
      },
    });
    cachedGmailCredKey = credKey;
  }
  return { transporter: cachedGmailTransport, user };
}

function getResendClient() {
  if (!env.resendApiKey) return null;
  if (!cachedResendClient || cachedResendKey !== env.resendApiKey) {
    cachedResendClient = new Resend(env.resendApiKey);
    cachedResendKey = env.resendApiKey;
  }
  return cachedResendClient;
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendServiceEmail({ to, subject, html }) {
  const cleanTo = String(to || '').trim();
  if (!cleanTo) return { sent: false, reason: 'Missing recipient email' };

  // 1. Primary: Gmail SMTP from laundryshareservice@gmail.com
  const gmail = getGmailTransport();
  if (gmail) {
    try {
      const info = await gmail.transporter.sendMail({
        from: `"LaundryShare Service" <${gmail.user}>`,
        replyTo: SERVICE_SENDER_EMAIL,
        to: cleanTo,
        subject,
        html,
      });
      return { sent: true, provider: 'gmail', id: info?.messageId || '' };
    } catch (err) {
      console.error('[MAIL/GMAIL] Send failed:', err.message);
      // Fall through to Resend only if recipient is eligible
    }
  }

  // 2. Fallback: Resend (only works for external recipients if NOT onboarding@resend.dev, or if recipient is owner email)
  const resend = getResendClient();
  if (!resend) {
    return { sent: false, reason: 'Configure GMAIL_APP_PASSWORD for laundryshareservice@gmail.com' };
  }

  const fromAddr = env.notifyFromEmail || 'onboarding@resend.dev';
  const usingSandbox = fromAddr.toLowerCase().endsWith('@resend.dev') || fromAddr.toLowerCase() === SERVICE_SENDER_EMAIL;
  const effectiveFrom = fromAddr.toLowerCase() === SERVICE_SENDER_EMAIL ? 'onboarding@resend.dev' : fromAddr;
  if (usingSandbox && cleanTo.toLowerCase() !== SERVICE_SENDER_EMAIL) {
    return {
      sent: false,
      reason: 'GMAIL_APP_PASSWORD required to send from laundryshareservice@gmail.com to students.',
    };
  }

  try {
    const result = await resend.emails.send({
      from: effectiveFrom,
      replyTo: SERVICE_SENDER_EMAIL,
      to: cleanTo,
      subject,
      html,
    });
    if (result?.error) {
      return { sent: false, reason: result.error.message || 'Resend send failed' };
    }
    return { sent: true, provider: 'resend', id: result?.data?.id || '' };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}

export async function sendOnboardingEmail({ email, name, hostel, isCardHolder, depositDays }) {
  const roleLabel = isCardHolder ? 'Card Holder' : 'Requester';
  const daysLine =
    isCardHolder && Array.isArray(depositDays) && depositDays.length
      ? `<tr><td style="padding:6px 0;color:#71717a;">Deposit Days</td><td style="padding:6px 0;font-weight:600;">${escHtml(depositDays.join(' & '))}</td></tr>`
      : '';

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e6e4df;border-radius:14px;background:#ffffff;">
      <div style="font-size:12px;font-weight:700;color:#d94e1f;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:8px;">LaundryShare Peer Utility</div>
      <h2 style="margin:0 0 10px;color:#18181b;">Thanks for choosing LaundryShare, ${escHtml(name)}!</h2>
      <p style="margin:0 0 14px;color:#3f3f46;font-size:14px;line-height:1.6;">
        Welcome aboard! Your account is <strong>active right away</strong> — you do not need to wait to explore verified hostel peers or place/accept laundry orders.
      </p>
      <div style="padding:14px;border-radius:10px;background:#faf9f6;border:1px solid #e6e4df;margin-bottom:16px;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <tr><td style="padding:5px 0;color:#71717a;">Role</td><td style="padding:5px 0;font-weight:600;">${escHtml(roleLabel)}</td></tr>
          <tr><td style="padding:5px 0;color:#71717a;">Hostel Block</td><td style="padding:5px 0;font-weight:600;">${escHtml(hostel)}</td></tr>
          ${daysLine}
        </table>
      </div>
      <p style="margin:0 0 14px;color:#52525b;font-size:13px;line-height:1.6;">
        <strong>Quick Verification Note:</strong> Our Admin team will review your live selfie for safety. Until then you have full access to explore and use LaundryShare. If your selfie is unclear, we will notify you to resubmit a clearer front-camera selfie.
      </p>
      <p style="margin:0 0 16px;">
        <a href="${escHtml(SITE_URL)}" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Open LaundryShare Dashboard</a>
      </p>
      <hr style="border:none;border-top:1px solid #e6e4df;margin:16px 0;"/>
      <p style="margin:0;color:#71717a;font-size:12px;">
        Need help? Reply to this email or contact <a href="mailto:${SERVICE_SENDER_EMAIL}" style="color:#d94e1f;">${SERVICE_SENDER_EMAIL}</a>. Independent student peer utility (not an official LPU app).
      </p>
    </div>
  `;

  return sendServiceEmail({
    to: email,
    subject: 'Thanks for choosing LaundryShare! Your account is ready',
    html,
  });
}

export async function sendVerificationRejectedEmail({ email, name, reason }) {
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #fecaca;border-radius:14px;background:#ffffff;">
      <div style="font-size:12px;font-weight:700;color:#b91c1c;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:8px;">Verification Resubmission Needed</div>
      <h2 style="margin:0 0 10px;color:#18181b;">Hi ${escHtml(name)}, please resubmit your live selfie</h2>
      <p style="margin:0 0 14px;color:#3f3f46;font-size:14px;line-height:1.6;">
        During our safety review, your verification selfie was rejected. Ordering and hosting access are paused until you submit a clear live front-camera selfie and Admin approves it.
      </p>
      <div style="padding:12px 14px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:13px;margin-bottom:16px;">
        <strong>Reason:</strong> ${escHtml(reason || 'Selfie was unclear or invalid. Please retake a clear live selfie in good lighting.')}
      </div>
      <p style="margin:0 0 16px;">
        <a href="${escHtml(SITE_URL)}/login" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Sign In &amp; Resubmit Selfie</a>
      </p>
      <hr style="border:none;border-top:1px solid #e6e4df;margin:16px 0;"/>
      <p style="margin:0;color:#71717a;font-size:12px;">
        Questions? Reply to <a href="mailto:${SERVICE_SENDER_EMAIL}" style="color:#d94e1f;">${SERVICE_SENDER_EMAIL}</a>.
      </p>
    </div>
  `;

  return sendServiceEmail({
    to: email,
    subject: 'Action Required: Please resubmit your LaundryShare selfie',
    html,
  });
}

export async function sendVerificationApprovedEmail({ email, name }) {
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #bbf7d0;border-radius:14px;background:#ffffff;">
      <div style="font-size:12px;font-weight:700;color:#15803d;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:8px;">Verification Approved</div>
      <h2 style="margin:0 0 10px;color:#18181b;">You are permanently verified, ${escHtml(name)}!</h2>
      <p style="margin:0 0 16px;color:#3f3f46;font-size:14px;line-height:1.6;">
        Admin has verified your LaundryShare selfie. Your lifetime account approval is now confirmed.
      </p>
      <p style="margin:0 0 16px;">
        <a href="${escHtml(SITE_URL)}" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Go to LaundryShare</a>
      </p>
      <hr style="border:none;border-top:1px solid #e6e4df;margin:16px 0;"/>
      <p style="margin:0;color:#71717a;font-size:12px;">
        Sent from <a href="mailto:${SERVICE_SENDER_EMAIL}" style="color:#d94e1f;">${SERVICE_SENDER_EMAIL}</a>.
      </p>
    </div>
  `;

  return sendServiceEmail({
    to: email,
    subject: 'Your LaundryShare verification is approved!',
    html,
  });
}

export async function sendAdminPaymentEmail({
  orderId,
  clothCount,
  totalAmount,
  baseAmount,
  customerTotalFee,
  cardHolderEarning,
  platformFee,
  hostel,
  requesterName,
  cardHolderName,
}) {
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #e6e4df;border-radius:12px;">
      <h2 style="margin:0 0 8px;color:#18181b;">New Cashfree Payment Received — LaundryShare</h2>
      <p style="margin:0 0 16px;color:#52525b;font-size:14px;">A student laundry booking payment has been verified by Cashfree.</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tr><td style="padding:6px 0;color:#71717a;">Order ID</td><td style="padding:6px 0;font-weight:600;">${escHtml(orderId)}</td></tr>
        <tr><td style="padding:6px 0;color:#71717a;">Hostel</td><td style="padding:6px 0;font-weight:600;">${escHtml(hostel)}</td></tr>
        <tr><td style="padding:6px 0;color:#71717a;">Clothes</td><td style="padding:6px 0;font-weight:600;">${Number(clothCount || 0)}</td></tr>
        <tr><td style="padding:6px 0;color:#71717a;">Customer Paid</td><td style="padding:6px 0;font-weight:700;color:#18181b;">INR ${Number(totalAmount).toFixed(2)} (Wash INR ${Number(baseAmount).toFixed(2)} + Fee/GST INR ${Number(customerTotalFee).toFixed(2)})</td></tr>
        <tr><td style="padding:6px 0;color:#71717a;">Card Holder Net Payout</td><td style="padding:6px 0;font-weight:700;color:#15803d;">INR ${Number(cardHolderEarning).toFixed(2)} (${escHtml(cardHolderName || 'Card Holder')})</td></tr>
        <tr><td style="padding:6px 0;color:#71717a;">Your Net Commission</td><td style="padding:6px 0;font-weight:700;color:#d94e1f;">INR ${Number(platformFee).toFixed(2)}</td></tr>
        <tr><td style="padding:6px 0;color:#71717a;">Requester</td><td style="padding:6px 0;">${escHtml(requesterName || 'Verified Student')}</td></tr>
      </table>
    </div>
  `;

  return sendServiceEmail({
    to: env.notifyToEmail || SERVICE_SENDER_EMAIL,
    subject: `[LaundryShare] Paid INR ${Number(totalAmount).toFixed(2)} (${Number(clothCount || 0)} clothes, ${escHtml(hostel)})`,
    html,
  });
}
