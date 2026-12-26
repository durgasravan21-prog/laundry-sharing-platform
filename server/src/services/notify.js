import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { env } from '../config/env.js';

let cachedResendClient = null;
let cachedResendKey = '';
let cachedGmailTransport = null;
let cachedGmailCredKey = '';

const SERVICE_SENDER_EMAIL = 'laundryshareservice@gmail.com';
const SITE_URL =
  env.clientUrl &&
  !env.clientUrl.includes('vercel.app') &&
  !env.clientUrl.includes('localhost') &&
  !env.clientUrl.includes('127.0.0.1')
    ? env.clientUrl.replace(/\/$/, '')
    : 'https://laundry-sharing-platform.onrender.com';

const BLOCKED_TEST_DOMAINS = ['@test.edu', '@test.com', '@example.com', '@example.org', '@example.net', '@localhost'];
function isBlockedTestRecipient(email) {
  const lower = String(email || '').trim().toLowerCase();
  if (!lower || !lower.includes('@')) return true;
  if (BLOCKED_TEST_DOMAINS.some((d) => lower.endsWith(d))) return true;
  if (lower.endsWith('.test') || lower.endsWith('.invalid') || lower.endsWith('.local')) return true;
  return false;
}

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

async function sendViaBrevo({ to, subject, html, text }) {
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
        sender: { name: 'LaundryShare', email: senderEmail },
        to: [{ email: to }],
        replyTo: { email: SERVICE_SENDER_EMAIL, name: 'LaundryShare' },
        subject,
        textContent: text || stripHtmlToText(html),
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

export async function sendServiceEmail({ to, subject, html, text }) {
  const cleanTo = String(to || '').trim();
  if (!cleanTo) return { sent: false, reason: 'Missing recipient email' };
  if (process.env.NODE_ENV === 'test' && process.env.ALLOW_TEST_EMAILS !== 'true') {
    return { sent: true, provider: 'test_noop', skipped: true };
  }
  if (isBlockedTestRecipient(cleanTo)) {
    return { sent: false, skipped: true, reason: `Skipped reserved/test recipient domain (${cleanTo})` };
  }
  const plainText = text || stripHtmlToText(html);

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
    const brevoRes = await sendViaBrevo({ to: cleanTo, subject, html, text: plainText });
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
      ? `"LaundryShare" <${env.notifyFromEmail}>`
      : 'LaundryShare <onboarding@resend.dev>';
    try {
      const result = await resend.emails.send({
        from: effectiveFrom,
        replyTo: SERVICE_SENDER_EMAIL,
        to: cleanTo,
        subject,
        text: plainText,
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
        from: `"LaundryShare" <${gmail.user}>`,
        replyTo: SERVICE_SENDER_EMAIL,
        to: cleanTo,
        subject,
        text: plainText,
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

export function wrapCleanInboxHtml(paragraphsHtml) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#18181b;max-width:560px;">${paragraphsHtml}</div>`;
}

export async function sendTestEmail({ to, requestedBy }) {
  const recipient = String(to || env.notifyToEmail || SERVICE_SENDER_EMAIL).trim();
  const status = getMailStatus();
  const html = wrapCleanInboxHtml(`
    <p>Hi,</p>
    <p>This is a quick delivery check from LaundryShare confirming emails can reach ${escHtml(recipient)}.</p>
    <p>Triggered by: ${escHtml(requestedBy || 'Admin')} (provider: ${escHtml(status.activeProvider)})</p>
    <p>Regards,<br/>LaundryShare</p>
  `);
  return sendServiceEmail({
    to: recipient,
    subject: 'LaundryShare mail delivery test',
    html,
  });
}

export async function sendOnboardingEmail({ email, name, hostel, isCardHolder, depositDays }) {
  const roleLabel = isCardHolder ? 'Card Holder' : 'Requester';
  const daysLine =
    isCardHolder && Array.isArray(depositDays) && depositDays.length
      ? `<p>Deposit days: <strong>${escHtml(depositDays.join(' and '))}</strong></p>`
      : '';

  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name)},</p>
    <p>Your LaundryShare student account for <strong>${escHtml(hostel)}</strong> is now active as a <strong>${escHtml(roleLabel)}</strong>. You can explore verified peers in your hostel and place or accept orders right away.</p>
    ${daysLine}
    <p>Our team will review your verification selfie in the background. You already have access to use the platform while review is pending.</p>
    <p>Open your dashboard: <a href="${escHtml(SITE_URL)}" style="color:#b45309;">${escHtml(SITE_URL)}</a></p>
    <p>Need help? Reply to this email anytime.<br/>Regards,<br/>LaundryShare Student Team</p>
  `);

  return sendServiceEmail({
    to: email,
    subject: `Your LaundryShare account is active (${hostel || 'Hostel'})`,
    html,
  });
}

export async function sendFirstBookingOfferEmail({ email, name, hostel, isCardHolder }) {
  const safeHostel = hostel || 'your hostel';
  const roleNote = isCardHolder
    ? `<p>Have spare laundry slots on your deposit day? Confirm today's cloth count in your dashboard to turn availability ON and earn INR 8/cloth (minus standard fee &amp; GST) to your UPI.</p>`
    : '';

  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name || 'Student')},</p>
    <p>Quick update from LaundryShare for ${escHtml(safeHostel)}: your first-booking welcome benefit is active on your account.</p>
    <p>When you book <strong>2 or more clothes</strong> on your first order, <strong>1 cloth (INR 10) is automatically free</strong> at checkout &mdash; no promo code needed.</p>
    <p>Sign in to claim it: <a href="${escHtml(SITE_URL)}/login" style="color:#b45309;">${escHtml(SITE_URL)}/login</a></p>
    <p>Daily hours: 7:00 AM &ndash; 7:00 PM IST (deposit booking closes at 6:15 PM IST). All hostel peers remain masked until payment is verified.</p>
    ${roleNote}
    <p>You are receiving this because you have a registered student account on LaundryShare. Questions? Just reply to this email.</p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);

  const text = `Hi ${name || 'Student'},\n\nQuick update from LaundryShare for ${safeHostel}: your first-booking welcome benefit is active on your account.\n\nBook 2 or more clothes on your first order and 1 cloth (INR 10) is automatically free at checkout — no promo code needed.\n\nSign in to claim it: ${SITE_URL}/login\n\nDaily hours: 7:00 AM – 7:00 PM IST (deposit booking closes at 6:15 PM IST).\n\nYou are receiving this because you have a registered student account on LaundryShare. Reply anytime if you need help.\n\nRegards,\nLaundryShare Student Team`;

  return sendServiceEmail({
    to: email,
    subject: `Your first-booking benefit on LaundryShare (${safeHostel})`,
    html,
    text,
  });
}

export async function sendVerificationRejectedEmail({ email, name, reason }) {
  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name)},</p>
    <p>During our selfie check, we could not verify your photo clearly, so ordering and hosting are paused temporarily.</p>
    <p><strong>Note:</strong> ${escHtml(reason || 'Please take a clearer front-camera selfie in good lighting.')}</p>
    <p>Sign in to upload a new selfie: <a href="${escHtml(SITE_URL)}/login" style="color:#b45309;">${escHtml(SITE_URL)}/login</a></p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);

  return sendServiceEmail({
    to: email,
    subject: 'Please retake your LaundryShare verification selfie',
    html,
  });
}

export async function sendVerificationApprovedEmail({ email, name }) {
  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name)},</p>
    <p>Your LaundryShare selfie verification is approved. Your account remains permanently verified unless changed by an admin.</p>
    <p>Dashboard: <a href="${escHtml(SITE_URL)}" style="color:#b45309;">${escHtml(SITE_URL)}</a></p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);

  return sendServiceEmail({
    to: email,
    subject: 'Your LaundryShare selfie verification is complete',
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
  const html = wrapCleanInboxHtml(`
    <p><strong>New Cashfree Payment Verified</strong></p>
    <p>Order ID: ${escHtml(orderId)}<br/>
    Hostel: ${escHtml(hostel)}<br/>
    Clothes: ${Number(clothCount || 0)}<br/>
    Customer Paid: INR ${Number(totalAmount).toFixed(2)} (Wash INR ${Number(baseAmount).toFixed(2)} + Fee/GST INR ${Number(customerTotalFee).toFixed(2)})<br/>
    Holder Net Payout: INR ${Number(cardHolderEarning).toFixed(2)} (${escHtml(cardHolderName || 'Card Holder')})<br/>
    Platform Fee: INR ${Number(platformFee).toFixed(2)}<br/>
    Requester: ${escHtml(requesterName || 'Verified Student')}</p>
  `);

  return sendServiceEmail({
    to: env.notifyToEmail || SERVICE_SENDER_EMAIL,
    subject: `Payment verified INR ${Number(totalAmount).toFixed(2)} (${Number(clothCount || 0)} clothes, ${hostel})`,
    html,
  });
}

export async function sendBookingConfirmationEmails({ booking, requester, cardHolder }) {
  const orderId = booking.paymentOrderId || String(booking._id);
  const shortId = orderId.slice(-6);
  const count = Number(booking.clothCount || 0);
  const hostel = booking.hostel || requester?.hostel || '';
  const tasks = [];

  if (requester?.email) {
    const reqHtml = wrapCleanInboxHtml(`
      <p>Hi ${escHtml(requester.name)},</p>
      <p>Your laundry booking (${count} clothes in ${escHtml(hostel)}) is confirmed after payment verification.</p>
      <p>Order ID: ${escHtml(orderId)}<br/>
      Total Paid: INR ${Number(booking.totalAmount || 0).toFixed(2)}<br/>
      ${cardHolder ? `Card Holder: ${escHtml(cardHolder.name)} (Room ${escHtml(cardHolder.roomNumber || '')}, ${escHtml(cardHolder.mobileNumber || '')})` : ''}</p>
      <p>View your order: <a href="${escHtml(SITE_URL)}/dashboard" style="color:#b45309;">${escHtml(SITE_URL)}/dashboard</a></p>
      <p>Regards,<br/>LaundryShare Student Team</p>
    `);
    tasks.push(
      sendServiceEmail({
        to: requester.email,
        subject: `Laundry booking ${shortId} confirmed (${count} clothes)`,
        html: reqHtml,
      })
    );
  }

  if (cardHolder?.email) {
    const chHtml = wrapCleanInboxHtml(`
      <p>Hi ${escHtml(cardHolder.name)},</p>
      <p>A student in ${escHtml(hostel)} booked ${count} clothes on your laundry card. Please coordinate pickup and upload deposit proof once deposited at the counter.</p>
      <p>Order ID: ${escHtml(orderId)}<br/>
      Your Net Payout: INR ${Number(booking.cardHolderEarning || 0).toFixed(2)} (to your UPI)<br/>
      ${requester ? `Requester: ${escHtml(requester.name)} (Room ${escHtml(requester.roomNumber || '')}, ${escHtml(requester.mobileNumber || '')})` : ''}</p>
      <p>Open dashboard: <a href="${escHtml(SITE_URL)}/dashboard" style="color:#b45309;">${escHtml(SITE_URL)}/dashboard</a></p>
      <p>Regards,<br/>LaundryShare Student Team</p>
    `);
    tasks.push(
      sendServiceEmail({
        to: cardHolder.email,
        subject: `New laundry request ${shortId} (${count} clothes, ${hostel})`,
        html: chHtml,
      })
    );
  }

  return Promise.all(tasks);
}

export async function sendBookingStageEmail({ booking, recipient, stage, counterPartyName }) {
  if (!recipient?.email) return { sent: false, reason: 'No recipient email' };
  const orderId = booking.paymentOrderId || String(booking._id);
  const shortId = orderId.slice(-6);
  const count = Number(booking.clothCount || 0);
  const stageCopy = {
    deposited: {
      subject: `Laundry order ${shortId} deposited at counter`,
      body: `${escHtml(counterPartyName || 'Your Card Holder')} uploaded deposit proof for your ${count} clothes (order ${escHtml(orderId)}). Expected return is in 3 days.`,
    },
    returned: {
      subject: `Laundry order ${shortId} ready for pickup`,
      body: `${escHtml(counterPartyName || 'Your Card Holder')} uploaded return proof for your ${count} clothes (order ${escHtml(orderId)}). Please collect them and confirm receipt in your dashboard.`,
    },
    confirmed: {
      subject: `Pickup confirmed for order ${shortId}`,
      body: `${escHtml(counterPartyName || 'Your peer')} confirmed receiving the ${count} clothes for order ${escHtml(orderId)}. Your net payout of INR ${Number(booking.cardHolderEarning || 0).toFixed(2)} is queued for UPI settlement.`,
    },
    cancelled: {
      subject: `Laundry order ${shortId} cancelled`,
      body: `Order ${escHtml(orderId)} (${count} clothes in ${escHtml(booking.hostel || '')}) was cancelled before deposit. Paid orders refund automatically to the original payment method.`,
    },
  };
  const copy = stageCopy[stage];
  if (!copy) return { sent: false, reason: 'Unknown stage' };

  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(recipient.name || 'Student')},</p>
    <p>${copy.body}</p>
    <p>Dashboard: <a href="${escHtml(SITE_URL)}/dashboard" style="color:#b45309;">${escHtml(SITE_URL)}/dashboard</a></p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);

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
  const rows = bookings
    .map(
      (b) =>
        `<p>Order ${escHtml(b.paymentOrderId || String(b._id))}: ${escHtml(b.roleLabel)}, ${Number(b.clothCount || 0)} clothes (${escHtml(b.hostel || user.hostel)}), status ${escHtml(b.statusLabel)}, ${escHtml(b.amountLabel)}</p>`
    )
    .join('');

  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(user.name)},</p>
    <p>Here is a summary of your ${bookings.length} booking(s) on LaundryShare:</p>
    ${rows}
    <p>Dashboard: <a href="${escHtml(SITE_URL)}/dashboard" style="color:#b45309;">${escHtml(SITE_URL)}/dashboard</a></p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);

  return sendServiceEmail({
    to: user.email,
    subject: `Your LaundryShare bookings summary (${bookings.length})`,
    html,
  });
}

export async function sendOtpEmail({ email, name, code, purpose = 'login' }) {
  const label = purpose === 'reset' ? 'Password Reset' : 'Sign-In';
  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name || 'Student')},</p>
    <p>Your LaundryShare ${escHtml(label)} verification code is:</p>
    <p style="font-size:26px;font-weight:700;letter-spacing:6px;color:#111827;margin:12px 0;">${escHtml(code)}</p>
    <p>This code expires in <strong>10 minutes</strong>. For security, only 1 code can be requested per minute.</p>
    <p>If you did not request this code, you can safely ignore this message.</p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);
  return sendServiceEmail({
    to: email,
    subject: `${code} is your LaundryShare ${label} code`,
    html,
    text: `Your LaundryShare ${label} code is ${code}. It expires in 10 minutes.`,
  });
}

export async function sendReferralProgramEmail({ email, name, hostel, isCardHolder, referralCode, round = 1 }) {
  if (!email) return { sent: false, reason: 'No recipient email' };
  const safeHostel = hostel || 'your hostel';
  const shareUrl = referralCode ? `${SITE_URL}/register?ref=${encodeURIComponent(referralCode)}` : `${SITE_URL}/leaderboard`;
  const roleBenefit = isCardHolder
    ? `<p><strong>Card Holder benefit:</strong> More referrals in ${escHtml(safeHostel)} fill your spare 9-cloth daily slots faster, and you still earn your normal <strong>INR 8/cloth</strong> payout (minus fee &amp; GST) even on Free-Day winner bookings.</p>`
    : `<p><strong>Welcome perk for friends:</strong> Every new friend gets <strong>1st cloth FREE (INR 10)</strong> on their first booking of 2+ clothes.</p>`;

  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name || 'Student')},</p>
    <p>Our <strong>Weekly Referral Leaderboard (Round #${Number(round || 1)})</strong> is now live on LaundryShare! Share your personal link with hostel friends to win weekly laundry rewards:</p>
    <p><strong>Weekly Podium Prizes:</strong><br/>
    🥇 <strong>1st Rank:</strong> 1 Day FREE Laundry (1–9 clothes for INR 0)<br/>
    🥈 <strong>2nd Rank:</strong> 50% Discount on 1 laundry booking<br/>
    🥉 <strong>3rd Rank:</strong> 25% Discount on 1 laundry booking</p>
    <p><strong>Your personal sharing link:</strong><br/>
    <a href="${escHtml(shareUrl)}" style="color:#b45309;">${escHtml(shareUrl)}</a></p>
    <p><strong>How it works:</strong><br/>
    1. Share your link with friends in ${escHtml(safeHostel)} or other LPU hostels.<br/>
    2. When a friend joins with your link and completes their <strong>first paid booking</strong> (or, if they join as a <strong>Card Holder</strong>, uploads their first open slots for students to book), you earn <strong>+1 point</strong> on the live leaderboard (and see their name under your dashboard &amp; Leaderboard).<br/>
    3. At the end of the week, Admin awards Top 3 podium rewards, and then the next round begins!</p>
    ${roleBenefit}
    <p>Check live standings anytime: <a href="${escHtml(SITE_URL)}/leaderboard" style="color:#b45309;">${escHtml(SITE_URL)}/leaderboard</a></p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);

  const text = `Hi ${name || 'Student'},\n\nOur Weekly Referral Leaderboard (Round #${Number(round || 1)}) is live on LaundryShare! Share your link to win weekly prizes:\n- #1 Rank: 1 Day FREE Laundry (1-9 clothes for INR 0)\n- #2 Rank: 50% Discount\n- #3 Rank: 25% Discount\n\nYour personal sharing link: ${shareUrl}\n\nHow it works:\n1. Share your link with hostel friends.\n2. Whenever a friend joins and completes their first paid booking (or uploads their first open slots as a Card Holder), you get +1 point (and Requesters get 1st cloth FREE on 2+ clothes).\n3. Top 3 winners at the end of the week receive their rewards from Admin, then a new round starts.\n\nView Leaderboard: ${SITE_URL}/leaderboard\n\nRegards,\nLaundryShare Student Team`;

  return sendServiceEmail({
    to: email,
    subject: `Refer friends & win Free Laundry or 50%/25% Off on LaundryShare (${safeHostel})`,
    html,
    text,
  });
}

function formatISTDateTime(dateInput) {
  if (!dateInput) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(dateInput)) + ' IST';
  } catch {
    return String(dateInput);
  }
}

export async function sendReferralWinnerEmail({
  email,
  name,
  hostel,
  round,
  rank = 1,
  discountPercent,
  rewardLabel,
  qualifiedCount,
  expiresAt,
}) {
  if (!email) return { sent: false, reason: 'No winner email' };
  const cleanRank = [1, 2, 3].includes(Number(rank)) ? Number(rank) : 1;
  const pct = Number(discountPercent || (cleanRank === 1 ? 100 : cleanRank === 2 ? 50 : 25));
  const label =
    rewardLabel ||
    (cleanRank === 1 ? '1 Day FREE Laundry (1–9 clothes for INR 0)' : `${pct}% Discount Pass`);
  const claimDesc =
    pct === 100
      ? `your account has been credited with <strong>1 Day FREE Laundry</strong> (valid for 1–9 clothes on a Card Holder slot in ${escHtml(hostel || 'your hostel')} for INR 0).`
      : `your account has been credited with a <strong>${pct}% Discount Pass</strong> (valid on your next booking of 1–9 clothes in ${escHtml(hostel || 'your hostel')}).`;
  const expiryText = expiresAt
    ? formatISTDateTime(expiresAt)
    : '7 days from today';

  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name || 'Student')},</p>
    <p>Congratulations! You finished <strong>#${cleanRank} on the LaundryShare Referral Leaderboard (Round #${Number(round || 1)})</strong> with <strong>${Number(qualifiedCount || 0)} qualified referral(s)</strong>.</p>
    <p>Admin has awarded your Rank #${cleanRank} prize: ${claimDesc}</p>
    <p><strong>Important — Valid for 7 Days:</strong> This reward coupon expires on <strong>${escHtml(expiryText)}</strong>. We will send you a daily email reminder until you claim it.</p>
    <p>Open your booking page to claim your ${escHtml(label)}: <a href="${escHtml(SITE_URL)}/search" style="color:#b45309;">${escHtml(SITE_URL)}/search</a></p>
    <p>The next weekly referral round has started — keep sharing your link to climb to #1!</p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);
  return sendServiceEmail({
    to: email,
    subject: `You finished #${cleanRank} & won ${label} on LaundryShare (Round #${Number(round || 1)})!`,
    html,
    text: `Congrats ${name}! You finished #${cleanRank} in Round #${Number(round || 1)} of the LaundryShare Referral Leaderboard (${qualifiedCount} referrals) and won ${label}. Valid for 7 days (expires ${expiryText}). Visit ${SITE_URL}/search to claim it.`,
  });
}

export async function sendCouponExpiryReminderEmail({
  email,
  name,
  hostel,
  round,
  rank = 1,
  discountPercent,
  rewardLabel,
  expiresAt,
  hoursLeft,
}) {
  if (!email) return { sent: false, reason: 'No recipient email' };
  const cleanRank = [1, 2, 3].includes(Number(rank)) ? Number(rank) : 1;
  const pct = Number(discountPercent || (cleanRank === 1 ? 100 : cleanRank === 2 ? 50 : 25));
  const label =
    rewardLabel ||
    (cleanRank === 1 ? '1 Day FREE Laundry (INR 0)' : `${pct}% Discount Pass`);
  const expiryStr = formatISTDateTime(expiresAt);
  const safeHours = Math.max(1, Math.round(Number(hoursLeft || 24)));
  const timeLeftLabel =
    safeHours >= 48
      ? `${Math.floor(safeHours / 24)} day(s) ${safeHours % 24} hr(s)`
      : `${safeHours} hour(s)`;
  const urgencyPrefix = safeHours <= 24 ? 'FINAL DAY: ' : 'Reminder: ';

  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name || 'Student')},</p>
    <p>Friendly reminder — you still have an unclaimed LaundryShare winner coupon from <strong>Round #${Number(round || 1)} (Rank #${cleanRank})</strong>:</p>
    <p><strong>Reward:</strong> ${escHtml(label)} (${escHtml(hostel || 'your hostel')})<br/>
    <strong>Time left:</strong> ${escHtml(timeLeftLabel)}<br/>
    <strong>Expires on:</strong> ${escHtml(expiryStr)}</p>
    <p>After this deadline, the coupon will automatically expire and can no longer be redeemed. Claim it before the 6:15 PM IST daily booking cutoff:</p>
    <p><a href="${escHtml(SITE_URL)}/search" style="color:#b45309;font-weight:700;">Claim My Reward Now (${escHtml(SITE_URL)}/search)</a></p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);

  const text = `Hi ${name || 'Student'},\n\nReminder: Your LaundryShare Round #${Number(round || 1)} (#${cleanRank}) winner coupon (${label}) is still unclaimed!\nTime left: ${timeLeftLabel}\nExpires on: ${expiryStr}\n\nClaim it before it expires (daily booking cutoff 6:15 PM IST): ${SITE_URL}/search\n\nRegards,\nLaundryShare Student Team`;

  return sendServiceEmail({
    to: email,
    subject: `${urgencyPrefix}Claim your ${label} — expires in ${timeLeftLabel}`,
    html,
    text,
  });
}

export async function sendTicketReplyEmail({ email, name, subject, category, adminReply, status }) {
  if (!email || !adminReply) return { sent: false, reason: 'No recipient or reply' };
  const cleanStatus = String(status || 'resolved').replace('_', ' ').toUpperCase();
  const html = wrapCleanInboxHtml(`
    <p>Hi ${escHtml(name || 'Student')},</p>
    <p>Our LaundryShare Support Team has updated your query/ticket (<strong>${escHtml(cleanStatus)}</strong>):</p>
    <p><strong>Category:</strong> ${escHtml(category || 'General')}<br/>
    <strong>Subject:</strong> ${escHtml(subject || '')}</p>
    <p><strong>Admin Reply:</strong><br/>${escHtml(adminReply)}</p>
    <p>Open LaundryShare anytime: <a href="${escHtml(SITE_URL)}" style="color:#b45309;">${escHtml(SITE_URL)}</a></p>
    <p>Regards,<br/>LaundryShare Student Team</p>
  `);
  return sendServiceEmail({
    to: email,
    subject: `Re: ${subject || 'Your LaundryShare Support Query'} [${cleanStatus}]`,
    html,
    text: `Hi ${name || 'Student'},\n\nUpdate on your LaundryShare query (${category || 'General'} - ${subject || ''}) [${cleanStatus}]:\n\nAdmin Reply: ${adminReply}\n\nRegards,\nLaundryShare Student Team`,
  });
}

