import { Resend } from 'resend';
import { env } from '../config/env.js';

let cachedResendClient = null;
let cachedResendKey = '';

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
  const resend = getResendClient();
  if (!resend) return { sent: false, reason: 'RESEND_API_KEY not configured' };

  try {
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

    const result = await resend.emails.send({
      from: env.notifyFromEmail || 'onboarding@resend.dev',
      to: env.notifyToEmail || 'laundryshareservice@gmail.com',
      subject: `[LaundryShare] Paid INR ${Number(totalAmount).toFixed(2)} (${Number(clothCount || 0)} clothes, ${escHtml(hostel)})`,
      html,
    });

    if (result?.error) {
      return { sent: false, reason: result.error.message || 'Resend send failed' };
    }
    return { sent: true, id: result?.data?.id || '' };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}
