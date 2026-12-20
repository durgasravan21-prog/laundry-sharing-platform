import { ADMIN_EMAIL, env } from '../config/env.js';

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
  if (!env.resendApiKey) return { sent: false, reason: 'RESEND_API_KEY not configured' };

  try {
    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #e6e4df;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#18181b;">New Cashfree Payment Received — LaundryShare</h2>
        <p style="margin:0 0 16px;color:#52525b;font-size:14px;">A student laundry booking payment has been verified by Cashfree.</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <tr><td style="padding:6px 0;color:#71717a;">Order ID</td><td style="padding:6px 0;font-weight:600;">${orderId}</td></tr>
          <tr><td style="padding:6px 0;color:#71717a;">Hostel</td><td style="padding:6px 0;font-weight:600;">${hostel}</td></tr>
          <tr><td style="padding:6px 0;color:#71717a;">Clothes</td><td style="padding:6px 0;font-weight:600;">${clothCount}</td></tr>
          <tr><td style="padding:6px 0;color:#71717a;">Customer Paid</td><td style="padding:6px 0;font-weight:700;color:#18181b;">INR ${Number(totalAmount).toFixed(2)} (Wash INR ${Number(baseAmount).toFixed(2)} + Fee/GST INR ${Number(customerTotalFee).toFixed(2)})</td></tr>
          <tr><td style="padding:6px 0;color:#71717a;">Card Holder Net Payout</td><td style="padding:6px 0;font-weight:700;color:#15803d;">INR ${Number(cardHolderEarning).toFixed(2)} (${cardHolderName || 'Card Holder'})</td></tr>
          <tr><td style="padding:6px 0;color:#71717a;">Your Net Commission</td><td style="padding:6px 0;font-weight:700;color:#d94e1f;">INR ${Number(platformFee).toFixed(2)}</td></tr>
          <tr><td style="padding:6px 0;color:#71717a;">Requester</td><td style="padding:6px 0;">${requesterName || 'Verified Student'}</td></tr>
        </table>
      </div>
    `;

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.resendApiKey}`,
      },
      body: JSON.stringify({
        from: env.notifyFromEmail || 'LaundryShare <onboarding@resend.dev>',
        to: [ADMIN_EMAIL],
        subject: `[LaundryShare] Paid INR ${Number(totalAmount).toFixed(2)} (${clothCount} clothes, ${hostel})`,
        html,
      }),
    });
    return { sent: resp.ok, status: resp.status };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}
