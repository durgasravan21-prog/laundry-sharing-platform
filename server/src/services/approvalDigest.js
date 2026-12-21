import crypto from 'crypto';
import { ADMIN_EMAIL, env, getTodayIST } from '../config/env.js';
import { db } from '../db/store.js';
import {
  getMailStatus,
  sendServiceEmail,
  sendVerificationApprovedEmail,
  wrapCleanInboxHtml,
} from './notify.js';
import { enqueueJob } from './jobQueue.js';

let digestInFlight = false;

function b64uEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function b64uDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getHourIST(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(date);
  const hourPart = parts.find((p) => p.type === 'hour')?.value || '0';
  const h = Number(hourPart);
  return h === 24 ? 0 : h;
}

export function getCurrentDigestSlotIST(date = new Date()) {
  const todayIST = getTodayIST(date);
  const hour = getHourIST(date);
  if (hour >= 7 && hour < 13) {
    return { slot: `${todayIST}_AM`, label: 'Morning' };
  }
  if (hour >= 17 && hour <= 23) {
    return { slot: `${todayIST}_PM`, label: 'Evening' };
  }
  return null;
}

export function signAdminApprovalActionToken({ action, userId = '', expiresInSeconds = 48 * 3600 }) {
  const payload = {
    act: action,
    uid: String(userId || ''),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
  };
  const body = b64uEncode(JSON.stringify(payload));
  const sig = b64uEncode(
    crypto.createHmac('sha256', env.authSecret).update(`admin_approval:${body}`).digest()
  );
  return `${body}.${sig}`;
}

export function verifyAdminApprovalActionToken(token) {
  try {
    const parts = String(token || '').trim().split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = b64uEncode(
      crypto.createHmac('sha256', env.authSecret).update(`admin_approval:${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(b64uDecode(body).toString('utf8'));
    if (!payload || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!['approve_user', 'approve_all'].includes(payload.act)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getPendingApprovalUsers() {
  const allStudents = await db.listUsers({ isAdmin: false }, '-idCardPhoto -passwordHash');
  return allStudents.filter(
    (u) => u.verificationStatus === 'pending_review' || (!u.isVerified && u.verificationStatus !== 'rejected')
  );
}

export async function approveUserByIdAndNotify(userId) {
  const user = await db.findUserById(userId);
  if (!user) return { found: false };
  const wasAlreadyApproved = user.verificationStatus === 'approved' && user.isVerified;
  if (wasAlreadyApproved) {
    return { found: true, alreadyApproved: true, user };
  }
  const updated = await db.updateUserById(user._id, {
    isVerified: true,
    verificationStatus: 'approved',
    rejectionReason: '',
  });
  if (!updated.isAdmin) {
    enqueueJob('one-click-approve-email', () => sendVerificationApprovedEmail({ email: updated.email, name: updated.name }))
      .catch((err) => {
        console.error('[MAIL] One-click approve notification error:', err?.message || err);
      });
  }
  return { found: true, alreadyApproved: false, user: updated };
}

export async function approveAllPendingUsersAndNotify() {
  const pending = await getPendingApprovalUsers();
  const approved = [];
  for (const u of pending) {
    const res = await approveUserByIdAndNotify(u._id);
    if (res.found && !res.alreadyApproved) {
      approved.push(res.user);
    }
  }
  return { totalPending: pending.length, approvedCount: approved.length, approved };
}

export async function sendAdminApprovalReportEmail({
  slotLabel = 'Daily',
  pendingUsers = [],
  baseUrl,
} = {}) {
  const cleanBase = String(baseUrl || getMailStatus().siteUrl || 'https://laundry-sharing-platform.onrender.com').replace(/\/$/, '');
  const count = pendingUsers.length;
  const dateLabel = getTodayIST();

  let bodyHtml = '';
  if (count === 0) {
    bodyHtml = wrapCleanInboxHtml(`
      <p>Hi Admin,</p>
      <p><strong>${escHtml(slotLabel)} Approval Report (${escHtml(dateLabel)} IST):</strong> 0 students waiting for approval right now.</p>
      <p>Admin dashboard: <a href="${escHtml(cleanBase)}/admin" style="color:#b45309;">${escHtml(cleanBase)}/admin</a></p>
      <p>Regards,<br/>LaundryShare</p>
    `);
  } else {
    const approveAllToken = signAdminApprovalActionToken({ action: 'approve_all' });
    const approveAllUrl = `${cleanBase}/api/admin/one-click-approve?token=${encodeURIComponent(approveAllToken)}`;

    const itemsHtml = pendingUsers
      .map((u, idx) => {
        const userToken = signAdminApprovalActionToken({
          action: 'approve_user',
          userId: String(u._id),
        });
        const approveUrl = `${cleanBase}/api/admin/one-click-approve?token=${encodeURIComponent(userToken)}`;
        const role = u.isCardHolder ? 'Card Holder' : 'Requester';
        const statusTag = !u.isVerified ? 'Resubmitted (locked)' : 'Pending review';
        const cardLine = u.isCardHolder
          ? `<br/>Card: ${escHtml(u.laundryCardNumber || 'N/A')} | UPI: ${escHtml(u.upiId || 'N/A')} | Days: ${escHtml((u.depositDays || []).join(', '))}`
          : '';
        return `
          <p style="margin:0 0 12px 0;">
            <strong>${idx + 1}. ${escHtml(u.name)}</strong> (${role}, ${statusTag})<br/>
            Reg: ${escHtml(u.registrationNumber || 'N/A')} | Hostel: ${escHtml(u.hostel)} Rm ${escHtml(u.roomNumber || '')}<br/>
            Email: ${escHtml(u.email)} | Mobile: ${escHtml(u.mobileNumber || 'N/A')}${cardLine}<br/>
            One-click accept: <a href="${escHtml(approveUrl)}" style="color:#15803d;font-weight:bold;">Approve ${escHtml(u.name)}</a>
          </p>
        `;
      })
      .join('');

    bodyHtml = wrapCleanInboxHtml(`
      <p>Hi Admin,</p>
      <p><strong>${escHtml(slotLabel)} Approval Report (${escHtml(dateLabel)} IST):</strong> ${count} student${count === 1 ? '' : 's'} waiting for selfie approval.</p>
      ${
        count >= 2
          ? `<p>One-click accept all (${count}): <a href="${escHtml(approveAllUrl)}" style="color:#15803d;font-weight:bold;">Approve All ${count} Waiting Students</a></p>`
          : ''
      }
      ${itemsHtml}
      <p>Review selfies in Admin dashboard: <a href="${escHtml(cleanBase)}/admin" style="color:#b45309;">${escHtml(cleanBase)}/admin</a></p>
      <p>Regards,<br/>LaundryShare</p>
    `);
  }

  const subject =
    count === 0
      ? `LaundryShare ${slotLabel} approval report: 0 waiting (${dateLabel})`
      : `LaundryShare ${slotLabel} approval report: ${count} waiting (${dateLabel})`;

  return sendServiceEmail({
    to: ADMIN_EMAIL,
    subject,
    html: bodyHtml,
  });
}

export async function runScheduledApprovalDigest({ force = false, slotLabelOverride = '', baseUrl } = {}) {
  if (digestInFlight) {
    return { triggered: false, reason: 'Digest already in progress' };
  }
  digestInFlight = true;
  try {
    const slotInfo = getCurrentDigestSlotIST();
    if (!force && !slotInfo) {
      return { triggered: false, reason: 'Outside morning/evening IST digest window' };
    }

    const settings = await db.getSettings();
    if (!force && settings.lastApprovalDigestSlot === slotInfo.slot) {
      return { triggered: false, alreadySentSlot: slotInfo.slot };
    }

    const pendingUsers = await getPendingApprovalUsers();
    const label = slotLabelOverride || slotInfo?.label || (getHourIST() < 14 ? 'Morning' : 'Evening');
    const mailResult = await sendAdminApprovalReportEmail({
      slotLabel: label,
      pendingUsers,
      baseUrl,
    });

    if (mailResult?.sent && slotInfo?.slot) {
      await db.updateSettings({ lastApprovalDigestSlot: slotInfo.slot });
    }

    return {
      triggered: true,
      slot: slotInfo?.slot || 'MANUAL',
      slotLabel: label,
      pendingCount: pendingUsers.length,
      mailResult,
    };
  } finally {
    digestInFlight = false;
  }
}
