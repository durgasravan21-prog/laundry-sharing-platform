import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { env } from '../config/env.js';

let cachedResendClient = null;
let cachedResendKey = '';
let cachedGmailTransport = null;
let cachedGmailCredKey = '';

const SERVICE_SENDER_EMAIL = 'laundryshareservice@gmail.com';
const SITE_URL =
  env.clientUrl && !env.clientUrl.includes('vercel.app')
    ? env.clientUrl.replace(/\/$/, '')
    : 'https://laundry-sharing-platform.onrender.com';

function isResendCustomDomain() {
  const addr = String(env.notifyFromEmail || '').trim().toLowerCase();
  return Boolean(addr && addr.includes('@') && !addr.endsWith('@resend.dev') && !addr.endsWith('@gmail.com'));
}

export function getMailStatus() {
  const hasAppsScriptBridge = Boolean(env.gmailAppsScriptUrl && env.gmailAppsScriptUrl.startsWith('https://'));
  const hasBrevoKey = Boolean(env.brevoApiKey);
  const hasResendKey = Boolean(env.resendApiKey);
  const resendCustomDomain = isResendCustomDomain();
  const hasGmailAppPassword = Boolean(env.gmailAppPassword);

  const canSendToClientsViaHttps = hasAppsScriptBridge || hasBrevoKey || (hasResendKey && resendCustomDomain);
  let activeProvider = 'none';
  if (hasAppsScriptBridge) activeProvider = 'gmail_apps_script_https';
  else if (hasBrevoKey) activeProvider = 'brevo_https';
  else if (hasResendKey && resendCustomDomain) activeProvider = 'resend_domain_https';
  else if (hasGmailAppPassword && !env.isRender) activeProvider = 'gmail_smtp';
  else if (hasResendKey) activeProvider = 'resend_admin_only_sandbox';

  return {
    canSendToClientsViaHttps,
    activeProvider,
    isRender: env.isRender,
    blockedSmtpLikely: env.isRender && !canSendToClientsViaHttps,
    hasAppsScriptBridge,
    hasBrevoKey,
    hasResendKey,
    resendCustomDomain,
    hasGmailAppPassword,
    senderEmail: env.gmailUser || SERVICE_SENDER_EMAIL,
    siteUrl: SITE_URL,
  };
}

function getGmailTransport() {
  if (!env.gmailAppPassword) return null;
  const user = env.gmailUser || SERVICE_SENDER_EMAIL;
  const credKey = `${user}:${env.gmailAppPassword}`;
  if (!cachedGmailTransport || cachedGmailCredKey !== credKey) {
    cachedGmailTransport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      family: 4,
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 10000,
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

function stripHtmlToText(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&rsquo;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/\s+/g, ' ')
    .trim();
}

async function sendViaAppsScript({ to, subject, html }) {
  if (!env.gmailAppsScriptUrl || !env.gmailAppsScriptUrl.startsWith('https://')) return null;
  const payload = JSON.stringify({
    secret: env.gmailAppsScriptSecret || '',
    to,
    subject,
    text: stripHtmlToText(html),
    html,
    senderName: 'LaundryShare Service',
    replyTo: SERVICE_SENDER_EMAIL,
  });

  let lastReason = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const resp = await fetch(env.gmailAppsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
      });
      const text = await resp.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (resp.ok && data && data.ok === true) {
        return { sent: true, provider: 'gmail_apps_script', id: data.id || '' };
      }
      lastReason =
        (data && data.error) ||
        `Apps Script HTTP ${resp.status}${text ? `: ${text.replace(/\s+/g, ' ').slice(0, 140)}` : ''}`;
      console.error(`[MAIL/APPS_SCRIPT] Attempt ${attempt} failed for ${to}:`, lastReason);
    } catch (err) {
      lastReason = err.message;
      console.error(`[MAIL/APPS_SCRIPT] Attempt ${attempt} error for ${to}:`, lastReason);
    }
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return { sent: false, reason: lastReason || 'Apps Script relay failed' };
}

async function sendViaBrevo({ to, subject, html }) {
  if (!env.brevoApiKey) return null;
  try {
    const senderEmail = env.gmailUser || SERVICE_SENDER_EMAIL;
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': env.brevoApiKey,
      },
      body: JSON.stringify({
        sender: { name: 'LaundryShare Service', email: senderEmail },
        to: [{ email: to }],
        replyTo: { email: SERVICE_SENDER_EMAIL, name: 'LaundryShare Service' },
        subject,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok) {
      return { sent: true, provider: 'brevo', id: data.messageId || '' };
    }
    const reason = data.message || `Brevo HTTP ${resp.status}`;
    console.error('[MAIL/BREVO] Send failed:', reason);
    return { sent: false, reason };
  } catch (err) {
    console.error('[MAIL/BREVO] Send failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

async function sendServiceEmail({ to, subject, html }) {
  const cleanTo = String(to || '').trim();
  if (!cleanTo) return { sent: false, reason: 'Missing recipient email' };

  const failures = [];

  // 1. HTTPS Google Apps Script Gmail Bridge (sends from laundryshareservice@gmail.com over port 443; works on Render Free Tier)
  if (env.gmailAppsScriptUrl) {
    const asRes = await sendViaAppsScript({ to: cleanTo, subject, html });
    if (asRes?.sent) {
      console.log(`[MAIL] Sent (gmail_apps_script) -> ${cleanTo}`);
      return asRes;
    }
    if (asRes?.reason) failures.push(`AppsScript: ${asRes.reason}`);
  }

  // 2. HTTPS Brevo REST API (works on Render Free Tier over port 443 without custom domain)
  if (env.brevoApiKey) {
    const brevoRes = await sendViaBrevo({ to: cleanTo, subject, html });
    if (brevoRes?.sent) {
      console.log(`[MAIL] Sent (brevo) -> ${cleanTo}`);
      return brevoRes;
    }
    if (brevoRes?.reason) failures.push(`Brevo: ${brevoRes.reason}`);
  }

  // 3. Resend HTTPS API (works for all recipients if custom domain is verified, or for owner/admin email in sandbox)
  const resend = getResendClient();
  const customDomain = isResendCustomDomain();
  const isOwnerRecipient = cleanTo.toLowerCase() === SERVICE_SENDER_EMAIL;
  if (resend && (customDomain || isOwnerRecipient)) {
    const effectiveFrom = customDomain
      ? `"LaundryShare Service" <${env.notifyFromEmail}>`
      : 'LaundryShare Service <onboarding@resend.dev>';
    try {
      const result = await resend.emails.send({
        from: effectiveFrom,
        replyTo: SERVICE_SENDER_EMAIL,
        to: cleanTo,
        subject,
        html,
      });
      if (!result?.error) {
        console.log(`[MAIL] Sent (resend) -> ${cleanTo}`);
        return { sent: true, provider: 'resend', id: result?.data?.id || '' };
      }
      failures.push(`Resend: ${result.error.message || 'Send error'}`);
    } catch (err) {
      failures.push(`Resend: ${err.message}`);
    }
  }

  // 4. Gmail SMTP fallback (works locally or on paid instances; Render Free Tier blocks ports 25/465/587)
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
      console.log(`[MAIL] Sent (gmail_smtp) -> ${cleanTo}`);
      return { sent: true, provider: 'gmail', id: info?.messageId || '' };
    } catch (err) {
      console.error('[MAIL/GMAIL] Send failed:', err.message);
      failures.push(`GmailSMTP: ${err.message}`);
    }
  }

  const reason =
    failures.length > 0
      ? failures.join(' | ')
      : 'Render Free Tier blocks SMTP ports 465/587 and Resend onboarding@resend.dev cannot send to students without a verified domain. Configure GMAIL_APPS_SCRIPT_URL or BREVO_API_KEY (HTTPS port 443).';
  console.error(`[MAIL] Failed -> ${cleanTo} (${subject}): ${reason}`);
  return { sent: false, reason };
}

export async function sendTestEmail({ to, requestedBy }) {
  const recipient = String(to || env.notifyToEmail || SERVICE_SENDER_EMAIL).trim();
  const status = getMailStatus();
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:540px;margin:0 auto;padding:20px;border:1px solid #d4d4d8;border-radius:14px;">
      <div style="font-size:11px;font-weight:700;color:#d94e1f;text-transform:uppercase;margin-bottom:8px;">LaundryShare Mail Diagnostics</div>
      <h2 style="margin:0 0 10px;font-size:18px;">Test Email Delivered</h2>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
        This test email confirms LaundryShare can reach <strong>${escHtml(recipient)}</strong>.
      </p>
      <p style="margin:0;color:#71717a;font-size:12px;">
        Triggered by: ${escHtml(requestedBy || 'Admin')} &bull; Provider status: ${escHtml(status.activeProvider)}
      </p>
    </div>
  `;
  return sendServiceEmail({
    to: recipient,
    subject: 'LaundryShare Mail Delivery Test',
    html,
  });
}

function renderKvRow(label, valueHtml) {
  return `
    <tr>
      <td style="width:40%;padding:7px 8px 7px 0;color:#71717a;font-size:13px;vertical-align:top;">${label}</td>
      <td style="width:60%;padding:7px 0;font-weight:600;font-size:13px;text-align:right;vertical-align:top;word-break:break-word;overflow-wrap:anywhere;">${valueHtml}</td>
    </tr>
  `;
}

export async function sendOnboardingEmail({ email, name, hostel, isCardHolder, depositDays }) {
  const roleLabel = isCardHolder ? 'Card Holder' : 'Requester';
  const daysLine =
    isCardHolder && Array.isArray(depositDays) && depositDays.length
      ? renderKvRow('Deposit Days', escHtml(depositDays.join(' & ')))
      : '';

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #d4d4d8;border-radius:14px;">
      <div style="font-size:11px;font-weight:700;color:#d94e1f;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:8px;">LaundryShare Peer Utility</div>
      <h2 style="margin:0 0 10px;font-size:20px;line-height:1.3;">Thanks for choosing LaundryShare, ${escHtml(name)}!</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
        Welcome aboard! Your account is <strong>active right away</strong> — you do not need to wait to explore verified hostel peers or place/accept laundry orders.
      </p>
      <div style="padding:12px 14px;border-radius:10px;border:1px solid #d4d4d8;margin-bottom:16px;box-sizing:border-box;">
        <table style="width:100%;table-layout:fixed;border-collapse:collapse;">
          ${renderKvRow('Role', escHtml(roleLabel))}
          ${renderKvRow('Hostel Block', escHtml(hostel))}
          ${daysLine}
        </table>
      </div>
      <p style="margin:0 0 16px;font-size:13px;line-height:1.6;">
        <strong>Quick Verification Note:</strong> Our Admin team will review your live selfie for safety. Until then you have full access to explore and use LaundryShare. If your selfie is unclear, we will notify you to resubmit a clearer front-camera selfie.
      </p>
      <p style="margin:0 0 16px;">
        <a href="${escHtml(SITE_URL)}" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Open LaundryShare Dashboard</a>
      </p>
      <hr style="border:none;border-top:1px solid #d4d4d8;margin:16px 0;"/>
      <p style="margin:0;color:#71717a;font-size:12px;line-height:1.5;">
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
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #fca5a5;border-radius:14px;">
      <div style="font-size:11px;font-weight:700;color:#dc2626;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:8px;">Verification Resubmission Needed</div>
      <h2 style="margin:0 0 10px;font-size:20px;line-height:1.3;">Hi ${escHtml(name)}, please resubmit your live selfie</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
        During our safety review, your verification selfie was rejected. Ordering and hosting access are paused until you submit a clear live front-camera selfie and Admin approves it.
      </p>
      <div style="padding:12px 14px;border-radius:10px;border:1px solid #fca5a5;font-size:13px;line-height:1.5;margin-bottom:16px;word-break:break-word;">
        <strong>Reason:</strong> ${escHtml(reason || 'Selfie was unclear or invalid. Please retake a clear live selfie in good lighting.')}
      </div>
      <p style="margin:0 0 16px;">
        <a href="${escHtml(SITE_URL)}/login" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Sign In &amp; Resubmit Selfie</a>
      </p>
      <hr style="border:none;border-top:1px solid #d4d4d8;margin:16px 0;"/>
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
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #86efac;border-radius:14px;">
      <div style="font-size:11px;font-weight:700;color:#16a34a;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:8px;">Verification Approved</div>
      <h2 style="margin:0 0 10px;font-size:20px;line-height:1.3;">You are permanently verified, ${escHtml(name)}!</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
        Admin has verified your LaundryShare selfie. Your lifetime account approval is now confirmed.
      </p>
      <p style="margin:0 0 16px;">
        <a href="${escHtml(SITE_URL)}" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Go to LaundryShare</a>
      </p>
      <hr style="border:none;border-top:1px solid #d4d4d8;margin:16px 0;"/>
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
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #d4d4d8;border-radius:14px;">
      <h2 style="margin:0 0 8px;font-size:18px;line-height:1.3;">New Cashfree Payment Received — LaundryShare</h2>
      <p style="margin:0 0 14px;color:#71717a;font-size:13px;">A student laundry booking payment has been verified by Cashfree.</p>
      <div style="padding:12px 14px;border-radius:10px;border:1px solid #d4d4d8;box-sizing:border-box;">
        <table style="width:100%;table-layout:fixed;border-collapse:collapse;">
          ${renderKvRow('Order ID', `<span style="font-family:monospace;">${escHtml(orderId)}</span>`)}
          ${renderKvRow('Hostel', escHtml(hostel))}
          ${renderKvRow('Clothes', String(Number(clothCount || 0)))}
          ${renderKvRow('Customer Paid', `INR ${Number(totalAmount).toFixed(2)} (Wash INR ${Number(baseAmount).toFixed(2)} + Fee/GST INR ${Number(customerTotalFee).toFixed(2)})`)}
          ${renderKvRow('Holder Net Payout', `<span style="color:#16a34a;">INR ${Number(cardHolderEarning).toFixed(2)} (${escHtml(cardHolderName || 'Card Holder')})</span>`)}
          ${renderKvRow('Your Commission', `<span style="color:#d94e1f;">INR ${Number(platformFee).toFixed(2)}</span>`)}
          ${renderKvRow('Requester', escHtml(requesterName || 'Verified Student'))}
        </table>
      </div>
    </div>
  `;

  return sendServiceEmail({
    to: env.notifyToEmail || SERVICE_SENDER_EMAIL,
    subject: `[LaundryShare] Paid INR ${Number(totalAmount).toFixed(2)} (${Number(clothCount || 0)} clothes, ${escHtml(hostel)})`,
    html,
  });
}

export async function sendBookingConfirmationEmails({ booking, requester, cardHolder }) {
  const orderId = booking.paymentOrderId || String(booking._id);
  const count = Number(booking.clothCount || 0);
  const hostel = booking.hostel || requester?.hostel || '';
  const tasks = [];

  if (requester?.email) {
    const reqHtml = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #d4d4d8;border-radius:14px;">
        <div style="font-size:11px;font-weight:700;color:#16a34a;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:8px;">Booking Paid &amp; Confirmed</div>
        <h2 style="margin:0 0 10px;font-size:20px;line-height:1.3;">Your laundry booking is confirmed, ${escHtml(requester.name)}!</h2>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
          Payment has been verified via Cashfree. Coordinate drop-off with your assigned Card Holder below.
        </p>
        <div style="padding:12px 14px;border-radius:10px;border:1px solid #d4d4d8;margin-bottom:16px;box-sizing:border-box;">
          <table style="width:100%;table-layout:fixed;border-collapse:collapse;">
            ${renderKvRow('Order ID', `<span style="font-family:monospace;">${escHtml(orderId)}</span>`)}
            ${renderKvRow('Clothes Booked', `${count} cloth(es) (${escHtml(hostel)})`)}
            ${renderKvRow('Total Paid', `INR ${Number(booking.totalAmount || 0).toFixed(2)}`)}
            ${cardHolder ? renderKvRow('Card Holder', `${escHtml(cardHolder.name)} (Rm ${escHtml(cardHolder.roomNumber || '')}, ${escHtml(cardHolder.mobileNumber || '')})`) : ''}
          </table>
        </div>
        <p style="margin:0 0 16px;">
          <a href="${escHtml(SITE_URL)}/dashboard" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">View Booking in Dashboard</a>
        </p>
        <p style="margin:0;color:#71717a;font-size:12px;">Support: <a href="mailto:${SERVICE_SENDER_EMAIL}" style="color:#d94e1f;">${SERVICE_SENDER_EMAIL}</a></p>
      </div>
    `;
    tasks.push(
      sendServiceEmail({
        to: requester.email,
        subject: `Booking Confirmed: ${count} clothes in ${escHtml(hostel)} (${escHtml(orderId)})`,
        html: reqHtml,
      })
    );
  }

  if (cardHolder?.email) {
    const chHtml = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #d4d4d8;border-radius:14px;">
        <div style="font-size:11px;font-weight:700;color:#d94e1f;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:8px;">New Paid Laundry Request</div>
        <h2 style="margin:0 0 10px;font-size:20px;line-height:1.3;">New order assigned to you, ${escHtml(cardHolder.name)}!</h2>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
          A hostel peer has paid for <strong>${count} cloth(es)</strong>. Please collect the clothes, deposit them at the laundry counter, and upload the deposit photo proof.
        </p>
        <div style="padding:12px 14px;border-radius:10px;border:1px solid #d4d4d8;margin-bottom:16px;box-sizing:border-box;">
          <table style="width:100%;table-layout:fixed;border-collapse:collapse;">
            ${renderKvRow('Order ID', `<span style="font-family:monospace;">${escHtml(orderId)}</span>`)}
            ${renderKvRow('Clothes Count', `${count} cloth(es) (${escHtml(hostel)})`)}
            ${renderKvRow('Your Net Payout', `<span style="color:#16a34a;">INR ${Number(booking.cardHolderEarning || 0).toFixed(2)} (to your UPI)</span>`)}
            ${requester ? renderKvRow('Requester', `${escHtml(requester.name)} (Rm ${escHtml(requester.roomNumber || '')}, ${escHtml(requester.mobileNumber || '')})`) : ''}
          </table>
        </div>
        <p style="margin:0 0 16px;">
          <a href="${escHtml(SITE_URL)}/dashboard" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Open Card Holder Dashboard</a>
        </p>
        <p style="margin:0;color:#71717a;font-size:12px;">Support: <a href="mailto:${SERVICE_SENDER_EMAIL}" style="color:#d94e1f;">${SERVICE_SENDER_EMAIL}</a></p>
      </div>
    `;
    tasks.push(
      sendServiceEmail({
        to: cardHolder.email,
        subject: `New Paid Laundry Order: ${count} clothes (Earn INR ${Number(booking.cardHolderEarning || 0).toFixed(2)})`,
        html: chHtml,
      })
    );
  }

  return Promise.all(tasks);
}

export async function sendBookingStageEmail({ booking, recipient, stage, counterPartyName }) {
  if (!recipient?.email) return { sent: false, reason: 'No recipient email' };
  const orderId = booking.paymentOrderId || String(booking._id);
  const count = Number(booking.clothCount || 0);
  const stageCopy = {
    deposited: {
      subject: `Clothes Deposited at Counter (${orderId})`,
      heading: 'Your clothes have been deposited at the laundry counter',
      body: `${escHtml(counterPartyName || 'Your Card Holder')} uploaded deposit counter proof for your ${count} cloth(es). Expected return is in 3 days.`,
    },
    returned: {
      subject: `Clothes Ready for Pickup! (${orderId})`,
      heading: 'Your washed clothes are ready for pickup!',
      body: `${escHtml(counterPartyName || 'Your Card Holder')} uploaded return proof for your ${count} cloth(es). Please collect them and confirm receipt in your dashboard.`,
    },
    confirmed: {
      subject: `Pickup Confirmed — Payout INR ${Number(booking.cardHolderEarning || 0).toFixed(2)} Queued`,
      heading: 'Requester confirmed pickup!',
      body: `${escHtml(counterPartyName || 'Your peer')} confirmed receiving the ${count} cloth(es) for order ${escHtml(orderId)}. Your net payout of INR ${Number(booking.cardHolderEarning || 0).toFixed(2)} is now queued for UPI settlement.`,
    },
    cancelled: {
      subject: `Booking Cancelled & Refund Initiated (${orderId})`,
      heading: 'Laundry booking cancelled',
      body: `Order ${escHtml(orderId)} (${count} cloth(es) in ${escHtml(booking.hostel || '')}) has been cancelled before deposit. Any Cashfree payment will refund to the original payment method.`,
    },
  };
  const copy = stageCopy[stage];
  if (!copy) return { sent: false, reason: 'Unknown stage' };

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #d4d4d8;border-radius:14px;">
      <div style="font-size:11px;font-weight:700;color:#d94e1f;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:8px;">LaundryShare Booking Update</div>
      <h2 style="margin:0 0 10px;font-size:20px;line-height:1.3;">${copy.heading}</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">${copy.body}</p>
      <p style="margin:0 0 16px;">
        <a href="${escHtml(SITE_URL)}/dashboard" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Open Dashboard</a>
      </p>
      <p style="margin:0;color:#71717a;font-size:12px;">Sent from <a href="mailto:${SERVICE_SENDER_EMAIL}" style="color:#d94e1f;">${SERVICE_SENDER_EMAIL}</a></p>
    </div>
  `;

  return sendServiceEmail({
    to: recipient.email,
    subject: copy.subject,
    html,
  });
}

export async function sendBookingsDigestEmail({ user, bookings }) {
  if (!user?.email || !Array.isArray(bookings) || bookings.length === 0) {
    return { sent: false, reason: 'No bookings to send' };
  }
  const cards = bookings
    .map(
      (b) => `
      <div style="padding:12px 14px;border-radius:10px;border:1px solid #d4d4d8;margin-bottom:12px;box-sizing:border-box;">
        <table style="width:100%;table-layout:fixed;border-collapse:collapse;">
          ${renderKvRow('Order ID', `<span style="font-family:monospace;font-size:12px;">${escHtml(b.paymentOrderId || String(b._id))}</span>`)}
          ${renderKvRow('Role', escHtml(b.roleLabel))}
          ${renderKvRow('Clothes', `${Number(b.clothCount || 0)} (${escHtml(b.hostel || user.hostel)})`)}
          ${renderKvRow('Status', `<span style="color:#16a34a;">${escHtml(b.statusLabel)}</span>`)}
          ${renderKvRow('Amount', escHtml(b.amountLabel))}
        </table>
      </div>`
    )
    .join('');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;width:100%;box-sizing:border-box;margin:0 auto;padding:20px;border:1px solid #d4d4d8;border-radius:14px;">
      <div style="font-size:11px;font-weight:700;color:#d94e1f;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:8px;">LaundryShare Bookings Summary</div>
      <h2 style="margin:0 0 10px;font-size:20px;line-height:1.3;">Your LaundryShare Bookings, ${escHtml(user.name)}</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
        Here is a summary of your ${bookings.length} recorded booking(s) on LaundryShare:
      </p>
      ${cards}
      <p style="margin:4px 0 16px;">
        <a href="${escHtml(SITE_URL)}/dashboard" style="display:inline-block;background:#d94e1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Open Dashboard</a>
      </p>
      <p style="margin:0;color:#71717a;font-size:12px;">Support: <a href="mailto:${SERVICE_SENDER_EMAIL}" style="color:#d94e1f;">${SERVICE_SENDER_EMAIL}</a></p>
    </div>
  `;

  return sendServiceEmail({
    to: user.email,
    subject: `Your LaundryShare Bookings Summary (${bookings.length} order${bookings.length === 1 ? '' : 's'})`,
    html,
  });
}
