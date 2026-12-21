import crypto from 'crypto';
import { env } from '../config/env.js';

const CASHFREE_API_VERSION = '2023-08-01';

export function isCashfreeConfigured() {
  return Boolean(env.cashfreeAppId && env.cashfreeSecretKey);
}

export function getCashfreeBaseUrl() {
  return env.cashfreeEnv === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
}

function buildHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-api-version': CASHFREE_API_VERSION,
    'x-client-id': env.cashfreeAppId,
    'x-client-secret': env.cashfreeSecretKey,
  };
}

export async function ensureCashfreeVendor(holder) {
  if (!isCashfreeConfigured() || !holder?.upiId) return null;
  if (holder.cashfreeVendorId) return holder.cashfreeVendorId;

  const vendorId = `ls_v_${String(holder._id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}`;
  const phone = String(holder.mobileNumber || '9999999999').replace(/\D/g, '').slice(-10) || '9999999999';

  const resp = await fetch(`${getCashfreeBaseUrl()}/easy-split/vendors`, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify({
      vendor_id: vendorId,
      status: 'ACTIVE',
      name: String(holder.name || 'Card Holder').slice(0, 100),
      email: holder.email,
      phone,
      verify_account: false,
      dashboard_access: false,
      schedule_option: 1,
      upi: {
        vpa: holder.upiId,
        account_holder: String(holder.name || 'Card Holder').slice(0, 100),
      },
      kyc_details: {
        account_type: 'INDIVIDUAL',
        business_type: 'Education',
      },
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (resp.ok || resp.status === 409) {
    return vendorId;
  }
  const errData = await resp.json().catch(() => ({}));
  const err = new Error(errData.message || `Cashfree Easy Split vendor setup failed (HTTP ${resp.status}).`);
  err.status = 502;
  throw err;
}

export async function createCashfreeOrder({
  orderId,
  amount,
  customerId,
  customerName,
  customerEmail,
  customerPhone,
  orderNote,
  orderSplits,
  orderTags,
  returnOrigin,
}) {
  if (!isCashfreeConfigured()) {
    const err = new Error(
      'Cashfree credentials are not configured on the server. Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY.'
    );
    err.status = 503;
    throw err;
  }

  const sanitizedPhone = String(customerPhone || '9999999999').replace(/\D/g, '').slice(-10) || '9999999999';
  const payload = {
    order_id: orderId,
    order_amount: Number(amount),
    order_currency: 'INR',
    customer_details: {
      customer_id: String(customerId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48),
      customer_name: String(customerName || 'LPU Student').slice(0, 100),
      customer_email: String(customerEmail || 'student@lpu.in'),
      customer_phone: sanitizedPhone,
    },
    order_note: orderNote || 'LaundryShare LPU cloth booking',
  };

  if (orderTags && typeof orderTags === 'object') {
    payload.order_tags = orderTags;
  }

  if (Array.isArray(orderSplits) && orderSplits.length > 0) {
    payload.order_splits = orderSplits;
  }

  // Guardrail: Cashfree rejects http://localhost return_url; _modal checkout works without it.
  const baseReturnUrl =
    returnOrigin && returnOrigin.startsWith('https://')
      ? returnOrigin
      : env.clientUrl && env.clientUrl.startsWith('https://')
      ? env.clientUrl
      : '';
  if (baseReturnUrl) {
    payload.order_meta = {
      return_url: `${baseReturnUrl.replace(/\/$/, '')}/?order_id={order_id}`,
    };
  }

  const response = await fetch(`${getCashfreeBaseUrl()}/orders`, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || `Cashfree order creation failed (HTTP ${response.status}).`);
    err.status = response.status >= 400 && response.status < 500 ? 400 : 502;
    throw err;
  }
  return data;
}

export async function getCashfreeOrder(orderId) {
  if (!isCashfreeConfigured()) {
    const err = new Error('Cashfree credentials are not configured on the server.');
    err.status = 503;
    throw err;
  }

  const response = await fetch(
    `${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}`,
    {
      method: 'GET',
      headers: buildHeaders(),
      signal: AbortSignal.timeout(12000),
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || `Cashfree order lookup failed (HTTP ${response.status}).`);
    err.status = response.status === 404 ? 404 : 502;
    throw err;
  }
  return data;
}

export async function getCashfreeOrderPayments(orderId) {
  if (!isCashfreeConfigured()) return [];
  const response = await fetch(
    `${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}/payments`,
    {
      method: 'GET',
      headers: buildHeaders(),
      signal: AbortSignal.timeout(12000),
    }
  );
  if (!response.ok) return [];
  const data = await response.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

export async function refundCashfreeOrder({ orderId, refundAmount, refundId, refundNote }) {
  if (!isCashfreeConfigured()) return null;
  const response = await fetch(
    `${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}/refunds`,
    {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify({
        refund_amount: Number(refundAmount),
        refund_id: refundId,
        refund_note: refundNote || 'LaundryShare booking cancelled before deposit',
      }),
      signal: AbortSignal.timeout(12000),
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || `Cashfree refund failed (HTTP ${response.status}).`);
    err.status = 502;
    throw err;
  }
  return data;
}

export function verifyCashfreeWebhookSignature({ rawBody, timestamp, signature }) {
  if (!env.cashfreeSecretKey || !rawBody || !timestamp || !signature) {
    return false;
  }
  const signedPayload = `${timestamp}${rawBody}`;
  const expected = crypto
    .createHmac('sha256', env.cashfreeSecretKey)
    .update(signedPayload)
    .digest('base64');

  const sigBuf = Buffer.from(String(signature));
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
