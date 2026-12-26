import {
  state,
  esc,
  getHostels,
  defaultViewForUser,
  getReferralShareUrl,
  showToast,
} from './core.js?v=20261226f';
import qrcode from './qrcode.mjs';

function buildPromoUrl(user, refCode, hostel = 'ALL') {
  const code = user?.isAdmin ? '' : String(refCode || user?.referralCode || state.myReferralStats?.referralCode || '').trim();
  const cleanHostel = hostel && hostel !== 'ALL' ? String(hostel).trim() : '';
  const base = code ? getReferralShareUrl(code, cleanHostel) : `${window.location.origin}/register`;
  if (!code && cleanHostel) {
    return `${base}?hostel=${encodeURIComponent(cleanHostel)}`;
  }
  return base;
}

function getPromoTemplates(shareUrl, hostelLabel) {
  const blockTag = hostelLabel && hostelLabel !== 'ALL' ? `in ${hostelLabel}` : 'in LPU Hostels (BH-1..8, GH-1..6, Apts)';
  const titleTag = hostelLabel && hostelLabel !== 'ALL' ? `${hostelLabel} Laundry Share` : 'LPU Hostel Laundry Share';

  return [
    {
      id: 'whatsapp',
      title: 'Hostel WhatsApp Group Post',
      badge: 'Highest Conversion',
      text: `🧺 *${titleTag} — ₹10/Cloth + 1st Cloth FREE!*\n\nNeed extra clothes washed ${blockTag} or have spare slots on your laundry card?\n✅ Requesters: Pay *₹10/cloth* (*1st Cloth FREE* on 2+ clothes)\n✅ Card Holders: Earn *₹8/cloth* on spare 9-cloth slots via UPI\n🏆 Refer friends & win *1 Day FREE Laundry (#1)*, *50% Off (#2)*, or *25% Off (#3)* weekly!\n\n👉 Join here: ${shareUrl}`,
    },
    {
      id: 'telegram',
      title: 'Telegram Freshers / Hostel Channel Post',
      badge: 'Broadcast Ready',
      text: `🎓 LPU Hostel Peer Laundry Sharing (${hostelLabel === 'ALL' ? 'BH-1..8 / GH-1..6 / Apts' : hostelLabel})\n\n• Wash @ ₹10/cloth (1st Cloth FREE on your first booking!)\n• Earn ₹8/cloth directly to UPI by sharing unused 9-cloth card slots\n• Weekly Referral Leaderboard: #1 = 1 Day FREE (₹0), #2 = 50% Off, #3 = 25% Off\n• Hostel-isolated matching + deposit & return photo proof\n\nRegister Free: ${shareUrl}`,
    },
    {
      id: 'instagram',
      title: 'Instagram Story / College Page DM',
      badge: 'Free Shoutout Pitch',
      text: `Students in ${hostelLabel === 'ALL' ? 'LPU hostels' : hostelLabel}: Stop wasting unused laundry card slots or overpaying! Share & book verified hostel slots @ ₹10/cloth (1st Cloth FREE) + earn ₹8/cloth on UPI 👉 ${shareUrl}`,
    },
    {
      id: 'notice',
      title: 'Short Notice-Board / Class Bench Note',
      badge: 'Offline / Sticker',
      text: `LPU ${hostelLabel === 'ALL' ? 'Hostel' : hostelLabel} Laundry @ ₹10/cloth (1st FREE) | Card Holders earn ₹8/cloth UPI | Join: ${shareUrl}`,
    },
  ];
}

export function drawCampusPosterCanvas(canvas, { shareUrl, hostel = 'ALL', refCode = '' } = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;

  const roundRect = (x, y, w, h, r, fill, stroke, lineWidth = 2) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  };

  ctx.fillStyle = '#f9f8f6';
  ctx.fillRect(0, 0, W, H);
  roundRect(36, 36, W - 72, H - 72, 32, '#ffffff', '#e6e4df', 4);

  roundRect(36, 36, W - 72, 214, 32, '#d94e1f');
  ctx.fillStyle = '#d94e1f';
  ctx.fillRect(36, 200, W - 72, 50);

  const scopeText = hostel && hostel !== 'ALL' ? `${hostel} HOSTEL SPECIAL` : 'LPU STUDENT HOSTELS';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`LAUNDRYSHARE  •  ${scopeText}`, 82, 92);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('₹10 / Cloth  |  Earn ₹8 / Cloth', 82, 162);

  ctx.fillStyle = '#fff7ed';
  ctx.font = '22px sans-serif';
  ctx.fillText('Hostel-Isolated Peer Laundry Card Sharing  •  Photo Proof & Upfront Cashfree', 82, 212);

  const cards = [
    ['#fdf2ee', '#f5d5c8', '#be4016', 'NEED EXTRA WASHING? PAY LESS!', '₹10/cloth + 1st Cloth FREE on your first booking (2+ clothes).'],
    ['#ecfdf5', '#a7f3d0', '#065f46', 'HAVE AN IDLE LAUNDRY CARD? EARN ₹8/CLOTH!', 'Share spare 9-cloth slots on your 2 deposit days & earn via UPI.'],
    ['#fffbeb', '#fde68a', '#92400e', 'WEEKLY REFERRAL LEADERBOARD PRIZES!', '#1: 1 Day FREE (₹0)  •  #2: 50% Discount  •  #3: 25% Discount'],
  ];
  let y = 278;
  for (const [bg, bd, fg, t1, t2] of cards) {
    roundRect(80, y, W - 160, 110, 20, bg, bd, 2);
    ctx.fillStyle = fg;
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(t1, 108, y + 42);
    ctx.fillStyle = '#18181b';
    ctx.font = '21px sans-serif';
    ctx.fillText(t2, 108, y + 82);
    y += 130;
  }

  // Generate QR matrix
  const qr = qrcode(0, 'M');
  qr.addData(shareUrl || 'https://laundry-sharing-platform.onrender.com/register');
  qr.make();
  const n = qr.getModuleCount();
  const qrTarget = 430;
  const cell = Math.max(6, Math.floor(qrTarget / n));
  const qrPx = n * cell;
  const pad = 22;
  const boxSz = qrPx + pad * 2;
  const qx = Math.round((W - boxSz) / 2);
  const qy = 692;

  roundRect(qx, qy, boxSz, boxSz, 24, '#ffffff', '#18181b', 4);
  ctx.fillStyle = '#18181b';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect(qx + pad + c * cell, qy + pad + r * cell, cell, cell);
      }
    }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#d94e1f';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText('SCAN QR TO JOIN & CLAIM 1ST CLOTH FREE', W / 2, qy + boxSz + 46);

  ctx.fillStyle = '#52525b';
  const displayUrl = shareUrl || 'https://laundry-sharing-platform.onrender.com/register';
  ctx.font = displayUrl.length > 54 ? '17px sans-serif' : '20px sans-serif';
  ctx.fillText(displayUrl, W / 2, qy + boxSz + 82);

  if (hostel && hostel !== 'ALL') {
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(`Hostel Auto-Selected: ${hostel}${refCode ? `  •  Ref: ${refCode}` : ''}`, W / 2, qy + boxSz + 118);
  } else if (refCode) {
    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(`Referral Code Locked: ${refCode} (+1 point when you place your 1st booking)`, W / 2, qy + boxSz + 118);
  }
  ctx.textAlign = 'left';
}

export function renderPromoCanvasPreview() {
  const canvas = document.getElementById('promoPosterCanvas');
  if (!canvas) return;
  const user = state.user;
  const refCode = user && !user.isAdmin ? (user.referralCode || state.myReferralStats?.referralCode || '') : '';
  const selectedHostel = state.promoHostel || (user?.hostel && !user?.isAdmin ? user.hostel : 'ALL');
  const shareUrl = buildPromoUrl(user, refCode, selectedHostel);
  drawCampusPosterCanvas(canvas, {
    shareUrl,
    hostel: selectedHostel,
    refCode,
  });
}

export function downloadPromoPosterPng() {
  const canvas = document.getElementById('promoPosterCanvas');
  if (!canvas) return;
  renderPromoCanvasPreview();
  const a = document.createElement('a');
  const hostelSlug = String(state.promoHostel || 'LPU').replace(/[^A-Za-z0-9_-]/g, '');
  a.download = `LaundryShare-${hostelSlug}-Hostel-QR-Poster.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
  showToast('Downloaded Hostel QR Poster PNG! Share on WhatsApp Status, Groups, or print for notice boards.');
}

export function printPromoPoster() {
  const canvas = document.getElementById('promoPosterCanvas');
  if (!canvas) return;
  renderPromoCanvasPreview();
  const dataUrl = canvas.toDataURL('image/png');
  const win = window.open('', '_blank', 'width=800,height=950');
  if (!win) {
    showToast('Allow popups to open A4 print preview, or click Download PNG Poster.', 'info');
    return;
  }
  win.document.write(`<!doctype html><html><head><title>Print LaundryShare Hostel Flyer</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#fff}img{max-width:100%;max-height:98vh;object-fit:contain}@media print{body{margin:0}img{width:100%;height:auto}}</style></head><body><img src="${dataUrl}" onload="setTimeout(()=>window.print(),150)"/></body></html>`);
  win.document.close();
}

export function renderPromotePage() {
  const user = state.user;
  const hostels = getHostels();
  const refCode = user && !user.isAdmin ? (user.referralCode || state.myReferralStats?.referralCode || '') : '';
  const selectedHostel = state.promoHostel || (user?.hostel && !user?.isAdmin ? user.hostel : 'ALL');
  const shareUrl = buildPromoUrl(user, refCode, selectedHostel);
  const templates = getPromoTemplates(shareUrl, selectedHostel);
  const backTarget = user ? defaultViewForUser(user) : 'home';

  return `
    <div class="max-w-5xl mx-auto space-y-5 fade-in">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-[11px] font-extrabold uppercase">
            Free College Promotion Kit (₹0)
          </span>
          <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900 mt-1">Promote Inside LPU Campus &amp; Earn</h1>
          <p class="text-xs text-zinc-500 mt-0.5">
            ${
              refCode
                ? `Your personal referral code <strong class="font-mono text-[#be4016]">${esc(refCode)}</strong> is auto-embedded below — every signup&apos;s 1st booking earns you +1 point toward 1 Day FREE / 50% / 25% Off!`
                : 'Ready-to-post WhatsApp, Telegram, Instagram messages & printable QR hostel posters to advertise for ₹0 across LPU hostels.'
            }
          </p>
        </div>
        <button data-nav="${backTarget}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">← ${user ? 'Dashboard' : 'Home'}</button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- Left: AI Illustrated Poster + Scannable QR Flyer -->
        <div class="lg:col-span-5 space-y-4">
          <div class="surface-card p-5 space-y-3 border-[#f5d5c8] bg-gradient-to-b from-[#fffaf7] to-white">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-sm font-extrabold text-zinc-900">🎨 AI Campus Poster</h2>
              <span class="px-2 py-0.5 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-[10px] font-bold">WhatsApp / Insta Ready</span>
            </div>
            <div class="rounded-xl border border-[#e6e4df] bg-[#f9f8f6] p-2 flex justify-center">
              <img src="/assets/ai-campus-poster.jpg?v=20261226a" alt="LaundryShare LPU Campus Promotional Poster" class="w-full max-w-[340px] h-auto rounded-lg shadow-sm" loading="lazy" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <a href="/assets/ai-campus-poster.jpg?v=20261226a" download="LaundryShare-AI-Campus-Poster.jpg" class="btn-primary py-2 px-3 text-xs text-center">
                ⬇ Download AI Poster
              </a>
              <a href="/assets/ai-campus-poster.jpg?v=20261226a" target="_blank" rel="noopener noreferrer" class="btn-secondary py-2 px-3 text-xs text-center">
                Open Full Image ↗
              </a>
            </div>
          </div>

          <div class="surface-card p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-sm font-extrabold text-zinc-900">Scannable Hostel QR Flyer</h2>
              <select id="promoHostelSelect" class="px-2.5 py-1.5 rounded-lg border border-[#e6e4df] text-xs font-semibold bg-white">
                <option value="ALL" ${selectedHostel === 'ALL' ? 'selected' : ''}>All LPU Hostels</option>
                ${hostels.map((h) => `<option value="${esc(h)}" ${selectedHostel === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}
              </select>
            </div>
            <div class="rounded-xl border border-[#e6e4df] bg-[#f9f8f6] p-2 flex justify-center">
              <canvas id="promoPosterCanvas" class="w-full max-w-[340px] h-auto rounded-lg shadow-sm"></canvas>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" data-action="download-promo-poster" class="btn-primary py-2 px-3 text-xs cursor-pointer">
                ⬇ Download QR PNG
              </button>
              <button type="button" data-action="print-promo-poster" class="btn-secondary py-2 px-3 text-xs cursor-pointer">
                🖨 Print A4 Flyer
              </button>
            </div>
            <a href="/assets/campus-flyer.png" download="LaundryShare-Campus-Flyer.png" class="block text-center text-[11px] font-semibold text-[#be4016] hover:underline">
              Download General Campus Flyer Image →
            </a>
          </div>
        </div>

        <!-- Right: 1-Click Free Promo Posts & Free Channels Playbook -->
        <div class="lg:col-span-7 space-y-3.5">
          ${templates
            .map(
              (tpl) => `
            <div class="surface-card p-4 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-extrabold text-zinc-900">${esc(tpl.title)}</span>
                <span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">${esc(tpl.badge)}</span>
              </div>
              <pre class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] text-[11px] text-zinc-800 whitespace-pre-wrap font-sans leading-relaxed">${esc(tpl.text)}</pre>
              <div class="flex flex-wrap gap-2">
                <button type="button" data-copy-promo="${esc(tpl.id)}" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">Copy Text</button>
                <a href="https://wa.me/?text=${encodeURIComponent(tpl.text)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center">WhatsApp</a>
                <a href="https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(tpl.text)}" target="_blank" rel="noopener noreferrer" class="btn-secondary px-3 py-1.5 text-xs inline-flex items-center">Telegram</a>
              </div>
            </div>`
            )
            .join('')}

          <div class="surface-card p-4 space-y-2 bg-[#fffaf7] border-[#f5d5c8]">
            <h3 class="text-xs font-extrabold text-zinc-900 uppercase tracking-wide">Top ₹0 Places to Post Inside College (LPU)</h3>
            <ul class="text-xs text-zinc-700 space-y-1 list-disc pl-4 leading-relaxed">
              <li><strong>Hostel Block &amp; Floor WhatsApp Groups:</strong> Paste the WhatsApp post in BH-1..BH-8, GH-1..GH-6, and floor groups before 6:15 PM deposit cutoff.</li>
              <li><strong>Hostel Notice Boards, Water Coolers &amp; Lift Lobbies:</strong> Print the A4 QR flyer above &amp; stick near laundry pickup notice areas (₹0 digital / ~₹2 printout).</li>
              <li><strong>LPU Telegram &amp; Freshers / Class Groups:</strong> Share the Telegram post + rich preview card (<span class="font-mono">og-share.png</span> auto-renders!).</li>
              <li><strong>LPU Student Instagram / Meme / Confession Pages:</strong> DM the short Instagram pitch + poster PNG — many student pages repost campus money-saving utilities for free.</li>
              <li><strong>Peer Card-Holder Pitch:</strong> Recruit 1 Card Holder per hostel floor to earn <strong>₹8/cloth</strong> — every Card Holder brings their own roommates!</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  `;
}

export { getPromoTemplates };
