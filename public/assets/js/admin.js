import {
  VALID_DAYS,
  STATUS_META,
  TICKET_STATUS_META,
  state,
  esc,
  fmtInr,
  roundMoney,
  getHostels,
  getFeeRates,
  calculateOrderPricing,
  renderSkeletonCards,
  openModal,
  getClientScheduleStatus,
  formatCouponExpiry,
} from './core.js?v=20261226f';

const PROMO_SITE_URL = 'https://laundry-sharing-platform.onrender.com';
const PROMO_REG_URL = 'https://laundry-sharing-platform.onrender.com/register';

const PROMO_POSTERS = [
  {
    id: 'editorial',
    title: 'Editorial Studio Launch',
    badge: '3:4 • WhatsApp & Print',
    desc: 'Sunlit folded linen photography, tilted 1 FREE CLOTH seal, frosted bottom QR dock.',
    url: '/assets/promo/poster_pro_1_editorial.png?v=20261226a',
    download: 'laundryshare-poster-editorial.png',
    targetUrl: PROMO_SITE_URL,
    caption: 'Fresh clothes. Zero hassle. Book verified peers in your hostel at ₹10/cloth (1st cloth FREE on 2+) or earn ₹8/cloth straight to UPI!\n' + PROMO_SITE_URL,
  },
  {
    id: 'luxury_story',
    title: 'Luxury Obsidian Story',
    badge: '9:16 • Status & Stories',
    desc: 'Matte-black 3D floating card rim-lit in burnt vermilion with dark glass stats and white QR dock.',
    url: '/assets/promo/poster_pro_2_luxury_story.png?v=20261226a',
    download: 'laundryshare-poster-story.png',
    targetUrl: PROMO_SITE_URL,
    caption: 'Your card. Earning. Don\'t let unused laundry slots expire every week — earn ₹8/cloth direct to UPI or book at ₹10/cloth!\n' + PROMO_SITE_URL,
  },
  {
    id: 'referral_gold',
    title: 'Weekly Referral Challenge',
    badge: '3:4 • Referral Promo',
    desc: '3D satin-gold trophy campaign — REFER. WIN. REPEAT. — pointing to registration.',
    url: '/assets/promo/poster_pro_3_referral_gold.png?v=20261226a',
    download: 'laundryshare-poster-referral.png',
    targetUrl: PROMO_REG_URL,
    caption: 'REFER. WIN. REPEAT. Refer hostel friends on LaundryShare — #1 every week wins 1 Day FREE Laundry! New friends also get 1 Cloth FREE (2+).\n' + PROMO_REG_URL,
  },
  {
    id: 'swiss_print',
    title: 'Swiss Notice Board Poster',
    badge: '3:4 • High-Impact Print',
    desc: 'Bold vermilion SKIP THE QUEUE. exhibition poster with museum-framed QR code.',
    url: '/assets/promo/poster_pro_4_swiss_poster.png?v=20261226a',
    download: 'laundryshare-poster-swiss.png',
    targetUrl: PROMO_SITE_URL,
    caption: 'Skip the queue! Verified hostel laundry at ₹10/cloth (1st cloth FREE on 2+) • Daily 7 AM – 7 PM IST (cutoff 6:15 PM).\n' + PROMO_SITE_URL,
  },
];

const PROMO_QR_ASSETS = [
  {
    id: 'qr_site',
    title: 'Home QR (White Card)',
    badge: '900×900 • Level H',
    url: '/assets/promo/qr_laundryshare_site.png?v=20261226a',
    download: 'qr-laundryshare-site.png',
    targetUrl: PROMO_SITE_URL,
  },
  {
    id: 'qr_site_trans',
    title: 'Home QR (Transparent — Canva)',
    badge: '900×900 • Transparent PNG',
    url: '/assets/promo/qr_laundryshare_site_transparent.png?v=20261226a',
    download: 'qr-laundryshare-site-transparent.png',
    targetUrl: PROMO_SITE_URL,
  },
  {
    id: 'qr_reg',
    title: 'Register QR (White Card)',
    badge: '900×900 • Level H',
    url: '/assets/promo/qr_laundryshare_register.png?v=20261226a',
    download: 'qr-laundryshare-register.png',
    targetUrl: PROMO_REG_URL,
  },
];

const PROMO_MESSAGE_TEMPLATES = [
  {
    id: 'wa_group',
    title: 'WhatsApp Hostel Group (All-in-One)',
    text: `Laundry piling up before your next deposit day?\nWhy keep your laundry card idle when it can earn back for you?\n\nWelcome to LaundryShare — hostel-to-hostel laundry sharing:\n- Need washing? Book verified peers in your own hostel at Rs 10/cloth\n- First Booking Offer: 1 Cloth FREE (Rs 10 off) on orders of 2+ clothes\n- Have spare card slots? Earn Rs 8/cloth (minus standard fee & GST) direct to your UPI\n- Privacy protected: phone & room stay hidden until Cashfree payment verifies\n- Daily hours: 7:00 AM - 7:00 PM IST (booking closes at 6:15 PM IST)\n\nOpen or scan the poster QR:\n${PROMO_SITE_URL}\n\n(Independent student peer utility — not an LPU official app)`,
  },
  {
    id: 'short_status',
    title: 'Short Status / Story Caption',
    text: `Your card. Earning.\nBook: Rs 10/cloth (1st cloth FREE on 2+ clothes)\nEarn: Rs 8/cloth straight to UPI on your deposit days\nOpen 7 AM - 7 PM IST | Cutoff 6:15 PM\n${PROMO_SITE_URL}`,
  },
  {
    id: 'card_holder',
    title: 'Card Holder Recruitment',
    text: `Have unused clothes left on your laundry card every week?\nTurn those spare slots into pocket money inside your own hostel!\n\n- List up to 9 spare slots on your 2 weekly deposit days\n- Availability stays OFF until you upload today's cloth count (zero accidental bookings)\n- Earn Rs 8/cloth (minus fee & GST) paid straight to your UPI\n- Strict hostel isolation + photo proof at deposit & return\n\nRegister as a Card Holder:\n${PROMO_REG_URL}`,
  },
  {
    id: 'referral',
    title: 'Weekly Referral Challenge',
    text: `REFER. WIN. REPEAT. — Weekly LaundryShare Challenge!\nShare your link -> Friend joins & completes their 1st paid booking -> Climb the leaderboard!\n\nThe #1 student every week wins 1 DAY FREE LAUNDRY (awarded by admin), then a fresh round begins next week!\nPlus, every new friend gets 1 Cloth FREE (Rs 10 off) on their first booking of 2+ clothes.\n\nJoin & grab your sharing link:\n${PROMO_REG_URL}`,
  },
  {
    id: 'exam_week',
    title: 'Exam / Busy Week Reminder',
    text: `Skip the queue this week.\nGet 1-9 clothes washed through verified students right inside your hostel for Rs 10/cloth — and get your 1st cloth FREE on your first order (2+ clothes)!\n\nDaily booking closes at 6:15 PM IST.\nBook now: ${PROMO_SITE_URL}`,
  },
  {
    id: 'headlines',
    title: 'Short Email / Notice Headlines',
    text: `Fresh clothes. Zero hassle. (1 Cloth FREE on LaundryShare)\nYour card. Earning Rs 8/cloth on deposit days.\nSkip the queue — hostel laundry open 7 AM - 6:15 PM IST\nREFER. WIN. REPEAT. — Win 1 Day FREE Laundry weekly`,
  },
];

export       function renderAdminDashboard() {
        const pendingUsers = state.adminPendingUsers;
        const disputedCount = state.adminBookings.filter((b) => b.status === 'disputed').length;
        const openTicketsCount = state.adminTickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
        const payoutQueue = state.adminBookings.filter(
          (b) => b.paymentStatus === 'PAID' && b.status === 'confirmed'
        );
        const pendingPayoutCount = payoutQueue.filter((b) => b.payoutStatus !== 'PAID_OUT').length;
  const userSearch = String(state.adminUserQuery || '').trim().toLowerCase();
  const bookingSearch = String(state.adminBookingQuery || '').trim().toLowerCase();
  const filteredUsers = userSearch
    ? state.adminUsers.filter((u) => `${u.name} ${u.email} ${u.registrationNumber} ${u.hostel} ${u.mobileNumber}`.toLowerCase().includes(userSearch))
    : state.adminUsers;
  const filteredBookings = bookingSearch
    ? state.adminBookings.filter((b) => {
        const rq = b.requester || {};
        const ch = b.cardHolder || {};
        return `${b.paymentOrderId} ${rq.name} ${rq.registrationNumber} ${ch.name} ${ch.registrationNumber} ${b.status}`.toLowerCase().includes(bookingSearch);
      })
    : state.adminBookings;
  const usersLimit = Math.max(25, Number(state.adminUsersVisibleCount || 25));
  const bookingsLimit = Math.max(25, Number(state.adminBookingsVisibleCount || 25));

        const tabBtn = (id, label) => `
          <button data-admin-tab="${id}" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
            state.adminTab === id ? 'bg-[#d94e1f] text-white' : 'btn-secondary'
          }">${label}</button>
        `;

        let bodyHtml = '';
        if (state.adminTab === 'pending') {
          bodyHtml =
            pendingUsers.length === 0
              ? `<div class="surface-card p-8 text-center space-y-3">
                  <div class="text-sm text-zinc-500">All student selfies are verified!</div>
                  <button data-action="admin-send-approval-report" class="btn-secondary px-3.5 py-1.5 text-xs cursor-pointer">Send Approval Report to durgasravan21@gmail.com</button>
                </div>`
              : `<div class="space-y-3">
                  <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-2 bg-[#fdf2ee]/60 border-[#f5d5c8]">
                    <div class="text-xs text-zinc-700">
                      <strong>${pendingUsers.length} waiting</strong> &bull; Morning (9:00 AM IST) &amp; Evening (7:00 PM IST) reports sent to <span class="font-mono">durgasravan21@gmail.com</span>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button data-action="admin-send-approval-report" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Email Approval List to Me</button>
                      <button data-action="admin-approve-all" class="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer">One-Click Approve All (${pendingUsers.length})</button>
                    </div>
                  </div>
                  ${pendingUsers
                    .map(
                      (u) => `
                      <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div class="font-bold text-zinc-900 flex flex-wrap items-center gap-1.5">
                            <span>${esc(u.name)}</span>
                            <span class="text-xs font-semibold text-[#be4016]">(${u.isCardHolder ? 'Card Holder' : 'Requester'})</span>
                            <span class="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-800 text-[11px] font-mono font-semibold">Reg: ${esc(u.registrationNumber || 'N/A')}</span>
                            ${
                              u.isVerified
                                ? `<span class="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">ACTIVE • AWAITING REVIEW</span>`
                                : `<span class="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">RESUBMITTED • LOCKED UNTIL APPROVED</span>`
                            }
                          </div>
                          <div class="text-xs text-zinc-500 mt-0.5">${esc(u.email)} • Reg: <span class="font-mono text-zinc-700">${esc(u.registrationNumber || 'N/A')}</span> • ${esc(u.hostel)} Room ${esc(u.roomNumber)} • ${esc(u.mobileNumber)}</div>
                          ${u.isCardHolder ? `<div class="text-xs text-zinc-500 mt-0.5">Card: ${esc(u.laundryCardNumber)} • UPI: <span class="font-mono text-zinc-800">${esc(u.upiId || 'N/A')}</span> • Days: ${(u.depositDays || []).join(', ')}</div>` : ''}
                        </div>
                        <div class="flex flex-wrap gap-2">
                          <button data-view-id="${u._id}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">View Selfie</button>
                          <button data-approve-user="${u._id}" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">Approve</button>
                          <button data-open-reject-user="${u._id}" class="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer">Reject (Ask Resubmit)</button>
                        </div>
                      </div>
                    `
                    )
                    .join('')}
                </div>`;
        } else if (state.adminTab === 'payouts') {
          bodyHtml =
            payoutQueue.length === 0
              ? `<div class="surface-card p-8 text-center text-sm text-zinc-500">No confirmed bookings awaiting Card Holder UPI payout yet.</div>`
              : `<div class="space-y-3">
                  ${payoutQueue
                    .map((b) => {
                      const ch = b.cardHolder || {};
                      const upi = ch.upiId || '';
                      const amt = roundMoney(b.cardHolderEarning !== undefined ? b.cardHolderEarning : b.clothCount * 8);
                      const upiLink = upi
                        ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(ch.name || 'Card Holder')}&am=${amt.toFixed(2)}&cu=INR&tn=${encodeURIComponent('LaundryShare Payout ' + b.paymentOrderId)}`
                        : '';
                      const isPaidOut = b.payoutStatus === 'PAID_OUT';
                      return `
                        <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div class="flex flex-wrap items-center gap-2 tabular-nums">
                              <span class="font-bold text-sm text-zinc-900">Pay ₹${fmtInr(amt)} to ${esc(ch.name)}</span>
                              <span class="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-800 text-[11px] font-mono font-semibold">Reg: ${esc(ch.registrationNumber || 'N/A')}</span>
                              <span class="px-2 py-0.5 rounded-full text-xs font-semibold border ${
                                isPaidOut
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                              }">${isPaidOut ? 'Paid Out' : 'Pending UPI'}</span>
                            </div>
                            <div class="text-xs text-zinc-600 mt-1">
                              UPI ID: <strong class="font-mono text-zinc-900">${esc(upi || 'Missing UPI ID')}</strong> • ${esc(ch.hostel)} • ${b.clothCount} clothes (Your net commission: ₹${fmtInr(b.platformFee ?? b.clothCount * 2)})
                            </div>
                            ${b.payoutReference ? `<div class="text-[11px] text-zinc-500 mt-0.5 font-mono">Ref: ${esc(b.payoutReference)}</div>` : ''}
                          </div>
                          <div class="flex flex-wrap gap-2">
                            ${upi ? `<button data-copy-upi="${esc(upi)}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Copy UPI</button>` : ''}
                            ${!isPaidOut && upiLink ? `<a href="${upiLink}" class="btn-primary px-3 py-1.5 text-xs inline-flex items-center">Pay ₹${fmtInr(amt)} via UPI</a>` : ''}
                            ${!isPaidOut ? `<button data-open-payout="${b._id}" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">Mark Paid</button>` : ''}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`;
        } else if (state.adminTab === 'perf') {
          const p = state.adminPerf;
          if (!p) {
            bodyHtml = renderSkeletonCards(2);
          } else {
            const c = p.cache || {};
            const q = p.queue || {};
            const t = p.telemetry || {};
            const v = t.webVitals || {};
            const bl = t.backendLatency || {};
            const vitalCard = (label, key, unit) => {
              const s = v[key] || { count: 0, p75: 0, p95: 0 };
              return `<div class="surface-card p-3.5 tabular-nums">
                <div class="text-[11px] font-semibold text-zinc-500">${label}</div>
                <div class="text-lg font-extrabold text-zinc-900 mt-0.5">${s.count ? `${s.p75}${unit}` : '—'}</div>
                <div class="text-[10px] text-zinc-400">p75 • p95: ${s.count ? `${s.p95}${unit}` : '—'} (${s.count} samples)</div>
              </div>`;
            };
            bodyHtml = `<div class="space-y-4">
              <div class="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
                <div class="surface-card p-4">
                  <div class="text-xs text-zinc-500">Cache (${esc(c.backend || 'memory')})</div>
                  <div class="text-2xl font-extrabold text-emerald-700 mt-1">${c.hitRatePercent ?? 0}%</div>
                  <div class="text-[11px] text-zinc-400">${c.hits ?? 0} hits / ${c.misses ?? 0} misses (${c.memoryEntries ?? 0} keys)</div>
                </div>
                <div class="surface-card p-4">
                  <div class="text-xs text-zinc-500">Background Job Queue</div>
                  <div class="text-2xl font-extrabold text-zinc-900 mt-1">${q.queued ?? 0} queued</div>
                  <div class="text-[11px] text-zinc-400">${q.active ?? 0} active • ${q.completed ?? 0} done • ${q.failed ?? 0} failed</div>
                </div>
                <div class="surface-card p-4">
                  <div class="text-xs text-zinc-500">API Latency (p75 / p95)</div>
                  <div class="text-2xl font-extrabold text-[#d94e1f] mt-1">${bl.p75 ?? 0}ms</div>
                  <div class="text-[11px] text-zinc-400">p95: ${bl.p95 ?? 0}ms • RSS: ${p.memoryMb ?? 0} MB</div>
                </div>
                <div class="surface-card p-4">
                  <div class="text-xs text-zinc-500">OTel Slow Traces (&ge;${t.slowThresholdMs ?? 250}ms)</div>
                  <div class="text-2xl font-extrabold text-zinc-900 mt-1">${(t.slowTraces || []).length}</div>
                  <div class="text-[11px] text-zinc-400">Uptime: ${p.uptimeSeconds ?? 0}s</div>
                </div>
              </div>
              <div class="surface-card p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-sm font-bold text-zinc-900">Real-User Core Web Vitals (RUM)</h3>
                  <button data-action="refresh-perf" class="btn-secondary px-3 py-1 text-xs cursor-pointer">Refresh Telemetry</button>
                </div>
                <div class="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                  ${vitalCard('LCP (Largest Paint)', 'LCP', 'ms')}
                  ${vitalCard('INP (Interaction)', 'INP', 'ms')}
                  ${vitalCard('CLS (Layout Shift)', 'CLS', '')}
                  ${vitalCard('FCP (First Paint)', 'FCP', 'ms')}
                  ${vitalCard('TTFB (Server)', 'TTFB', 'ms')}
                </div>
              </div>
              <div class="surface-card p-4 space-y-2">
                <h3 class="text-sm font-bold text-zinc-900">Recent Slow Backend Spans (OpenTelemetry)</h3>
                ${
                  (t.slowTraces || []).length === 0
                    ? '<p class="text-xs text-zinc-500">No slow spans recorded above threshold.</p>'
                    : t.slowTraces.slice(0, 10).map((sp) => `
                      <div class="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-[#e6e4df] pb-1.5 last:border-0">
                        <span class="font-mono text-zinc-800">${esc(sp.name)} (${sp.statusCode})</span>
                        <span class="font-bold text-[#be4016] tabular-nums">${sp.durationMs}ms &bull; trace:${esc((sp.traceId || '').slice(0, 12))}</span>
                      </div>`).join('')
                }
              </div>
            </div>`;
          }
        } else if (state.adminTab === 'bookings') {
          const visibleBookings = filteredBookings.slice(0, bookingsLimit);
          const moreBookings = Math.max(0, filteredBookings.length - visibleBookings.length);
          bodyHtml = `
            <div class="space-y-3">
              <div class="surface-card p-3 flex flex-wrap items-center justify-between gap-2">
                <input id="adminBookingSearchInput" type="search" value="${esc(state.adminBookingQuery || '')}" placeholder="Search bookings by Order ID, student name, reg no, or status..." class="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-[#e6e4df] text-xs focus:outline-none focus:border-[#d94e1f]"/>
                <span class="text-xs text-zinc-500 tabular-nums">${filteredBookings.length} booking(s)</span>
              </div>
              ${filteredBookings.length === 0
                ? `<div class="surface-card p-8 text-center text-sm text-zinc-500">No matching bookings recorded yet.</div>`
                : visibleBookings
                    .map((b) => {
                    const req = b.requester || {};
                    const ch = b.cardHolder || {};
                    const meta = STATUS_META[b.status] || STATUS_META.pending;
                    return `
                      <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div class="flex flex-wrap items-center gap-2 tabular-nums">
                            <span class="font-bold text-sm text-zinc-900">${b.clothCount} clothes • Paid ₹${fmtInr(b.totalAmount)} (Your Fee: ₹${fmtInr(b.platformFee ?? b.clothCount * 2)})</span>
                            <span class="px-2 py-0.5 rounded-full text-xs font-semibold border ${meta.bg} ${meta.border} ${meta.text}">${meta.label}</span>
                          </div>
                          <div class="text-xs text-zinc-500 mt-1">${esc(req.name)} (<span class="font-mono text-zinc-700">Reg: ${esc(req.registrationNumber || 'N/A')}</span>, ${esc(req.hostel)}, ${esc(req.mobileNumber)}) → ${esc(ch.name)} (<span class="font-mono text-zinc-700">Reg: ${esc(ch.registrationNumber || 'N/A')}</span>, ${esc(ch.hostel)}, ${esc(ch.mobileNumber)}, UPI: <span class="font-mono">${esc(ch.upiId || 'N/A')}</span>)</div>
                          ${b.reportReason ? `<div class="text-xs text-red-700 font-medium mt-1">Dispute: ${esc(b.reportReason)}</div>` : ''}
                        </div>
                        ${
                          b.status === 'disputed'
                            ? `<div class="flex flex-wrap gap-1.5">
                                <button data-resolve-booking="${b._id}" data-resolve-status="confirmed" class="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer">Resolve: Confirmed</button>
                                <button data-resolve-booking="${b._id}" data-resolve-status="returned" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">Resolve: Returned</button>
                                <button data-resolve-booking="${b._id}" data-resolve-status="cancelled" class="px-2.5 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer">Resolve: Cancelled</button>
                              </div>`
                            : ''
                        }
                      </div>
                    `;
                  })
                  .join('')}
              ${moreBookings > 0 ? `<div class="text-center pt-2" data-virtual-sentinel="admin-bookings"><button data-action="admin-more-bookings" class="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer">Load More Bookings (${moreBookings} remaining)</button></div>` : ''}
            </div>`;
        } else if (state.adminTab === 'settings') {
          const hostels = getHostels();
          const active = state.config.serviceActive !== false;
          const rates = getFeeRates();
          const preview4 = calculateOrderPricing(4);
          const ms = state.adminMailStatus || {};
          const mailOk = Boolean(ms.canSendToClientsViaHttps || (ms.hasGmailAppPassword && !ms.isRender));
          bodyHtml = `
            <div class="space-y-4">
              <!-- Email Delivery & Cashfree Diagnostics -->
              <div class="surface-card p-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div class="flex items-center gap-2">
                      <h3 class="text-base font-bold text-zinc-900">Email Delivery &amp; Cashfree Status</h3>
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        mailOk ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'
                      }">${mailOk ? 'CLIENT EMAILS ACTIVE' : 'ACTION NEEDED FOR CLIENT MAILS'}</span>
                    </div>
                    <p class="text-xs text-zinc-500 mt-0.5">
                      Cashfree: <strong>${esc(state.config.cashfreeMode || 'sandbox')}</strong> (${state.config.cashfreeConfigured ? 'configured' : 'missing keys'}) &bull; Mail Provider: <span class="font-mono text-zinc-800">${esc(ms.activeProvider || 'checking')}</span> &bull; Approval Reports: <strong>9:00 AM &amp; 7:00 PM IST</strong> → <span class="font-mono">durgasravan21@gmail.com</span>
                    </p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <input id="adminTestMailTo" type="email" placeholder="Test email (default: service)" class="px-2.5 py-1.5 rounded-lg border border-[#e6e4df] text-xs min-w-[180px]"/>
                    <button data-action="admin-test-mail" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Send Test Mail</button>
                    <button data-action="admin-send-approval-report" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Send Approval Report Now</button>
                    <button data-action="admin-resend-onboarding" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Send Welcome Mail to All Students</button>
                    <button data-action="admin-send-offer-mail" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">Send 1-Cloth-Free Offer Mail</button>
                    <button data-action="admin-send-referral-mail" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Send Referral Mail to All Students</button>
                  </div>
                </div>
                ${
                  state.adminMailReport
                    ? `<div class="p-3.5 rounded-xl border text-xs space-y-1 ${
                        state.adminMailReport.failedCount > 0 ? 'bg-amber-50 border-amber-200 text-amber-950' : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      }">
                        <div class="font-bold">${esc(state.adminMailReport.summary)}</div>
                        ${state.adminMailReport.sentTo?.length ? `<div>Delivered (${state.adminMailReport.sentTo.length}): <span class="font-mono">${esc(state.adminMailReport.sentTo.join(', '))}</span></div>` : ''}
                        ${state.adminMailReport.failed?.length ? `<div class="text-red-800">Failed: ${esc(state.adminMailReport.failed.map((f) => `${f.email} (${f.reason})`).join('; '))}</div>` : ''}
                        ${state.adminMailReport.skippedAlreadyBooked ? `<div class="text-zinc-600">Skipped ${state.adminMailReport.skippedAlreadyBooked} student(s) who already placed a paid booking.</div>` : ''}
                        ${state.adminMailReport.skippedCount ? `<div class="text-zinc-600">Skipped ${state.adminMailReport.skippedCount} banned/test/duplicate address(es). If a student does not see it in Primary, ask them to check Updates/Spam and check Sent in <span class="font-mono">laundryshareservice@gmail.com</span>.</div>` : ''}
                      </div>`
                    : ''
                }
                ${
                  ms.blockedSmtpLikely
                    ? `<div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2 leading-relaxed">
                        <div><strong>Why client emails failed on Render Free Tier:</strong> Render Free blocks outbound SMTP ports (465/587), so Gmail App Password times out, while Resend's <span class="font-mono">onboarding@resend.dev</span> only delivers to <span class="font-mono">laundryshareservice@gmail.com</span>.</div>
                        <div class="flex flex-wrap items-center gap-2">
                          <span>Fix for <strong>₹0</strong> (sends from <span class="font-mono">laundryshareservice@gmail.com</span> over HTTPS 443): deploy the 10-line Google Apps Script under your Gmail and set <span class="font-mono">GMAIL_APPS_SCRIPT_URL</span> on Render (or set <span class="font-mono">BREVO_API_KEY</span>).</span>
                          <button type="button" data-action="copy-apps-script" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">Copy Apps Script Code</button>
                        </div>
                      </div>`
                    : ''
                }
              </div>

              <!-- Service On/Off Toggle -->
              <div class="surface-card p-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div class="flex items-center gap-2">
                      <h3 class="text-base font-bold text-zinc-900">Platform Service Status</h3>
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }">${active ? 'SERVICE ON (LIVE)' : 'SERVICE STOPPED'}</span>
                    </div>
                    <p class="text-xs text-zinc-500 mt-0.5">When turned OFF, students see a maintenance screen ("${esc(state.config.serviceMessage)}") while Admin still has full access.</p>
                  </div>
                  <button data-action="toggle-service" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    active ? 'bg-red-700 hover:bg-red-800 text-white' : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }">${active ? 'Turn Service OFF' : 'Turn Service ON'}</button>
                </div>

                <form id="serviceMsgForm" class="flex flex-wrap gap-2 pt-2 border-t border-[#e6e4df]">
                  <input name="serviceMessage" value="${esc(state.config.serviceMessage)}" placeholder="Service has stopped. Will come back soon." class="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[#e6e4df] text-xs"/>
                  <button type="submit" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">Save Message</button>
                </form>
              </div>

              <!-- Referral Leaderboard On/Off Toggle -->
              <div class="surface-card p-5 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div class="flex items-center gap-2">
                      <h3 class="text-base font-bold text-zinc-900">Referral Competition &amp; Client Leaderboard</h3>
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        state.config.referralProgramActive !== false
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }">${state.config.referralProgramActive !== false ? `ON • ROUND #${Number(state.config.referralRound || 1)}` : 'OFF (HIDDEN)'}</span>
                    </div>
                    <p class="text-xs text-zinc-500 mt-0.5">Show or hide the referral sharing link, Home Page referral section, and separate client leaderboard.</p>
                  </div>
                  <button data-action="toggle-referral" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    state.config.referralProgramActive !== false ? 'bg-red-700 hover:bg-red-800 text-white' : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }">${state.config.referralProgramActive !== false ? 'Turn Referral Board OFF' : 'Turn Referral Board ON'}</button>
                </div>
              </div>

              <!-- Gateway Fee & GST Protection (Zero Out-of-Pocket) -->
              <div class="surface-card p-5 space-y-3">
                <div>
                  <h3 class="text-base font-bold text-zinc-900">Order Fees &amp; GST Protection (Zero Out-of-Pocket)</h3>
                  <p class="text-xs text-zinc-500 mt-0.5">Gateway processing fees and GST are charged to the Customer at checkout and deducted from Card Holder payouts so your <strong>₹2/cloth</strong> commission is never reduced.</p>
                </div>
                <form id="feeSettingsForm" class="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">Customer Gateway Fee (%)</label>
                    <input type="number" step="0.1" min="0" max="15" name="customerGatewayFeePercent" value="${rates.customerGatewayFeePercent}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">Card Holder Fee (%)</label>
                    <input type="number" step="0.1" min="0" max="15" name="cardHolderFeePercent" value="${rates.cardHolderFeePercent}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">GST on Fees (%)</label>
                    <input type="number" step="0.1" min="0" max="28" name="gstPercent" value="${rates.gstPercent}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                  </div>
                  <button type="submit" class="btn-primary px-4 py-2.5 text-xs cursor-pointer">Save Fee &amp; GST Rates</button>
                </form>
                <div class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] text-xs text-zinc-600 tabular-nums">
                  Example (4 clothes): Customer pays <strong>₹${fmtInr(preview4.totalAmount)}</strong> (₹40 wash + ₹${fmtInr(preview4.customerTotalFee)} fee/GST) → Card Holder receives <strong>₹${fmtInr(preview4.cardHolderEarning)}</strong> (₹32 − ₹${fmtInr(preview4.cardHolderTotalFee)} fee/GST) → Your net commission: <strong class="text-emerald-700">₹${fmtInr(preview4.platformFee)}</strong>.
                </div>
              </div>

              <!-- Add / Manage Hostels -->
              <div class="surface-card p-5 space-y-3">
                <div>
                  <h3 class="text-base font-bold text-zinc-900">Hostels in Dropdown (${hostels.length})</h3>
                  <p class="text-xs text-zinc-500 mt-0.5">Any hostel added here immediately appears in Registration, Yearly Update, and Admin Reset dropdowns.</p>
                </div>
                <form id="addHostelForm" class="flex flex-wrap gap-2">
                  <input name="hostel" required placeholder="e.g. BH-9 or GH-7" class="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                  <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">+ Add Hostel</button>
                </form>
                <div class="flex flex-wrap gap-2 pt-1">
                  ${hostels
                    .map(
                      (h) => `
                    <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f9f8f6] border border-[#e6e4df] text-xs font-semibold text-zinc-800">
                      ${esc(h)}
                      <button type="button" data-remove-hostel="${esc(h)}" title="Remove hostel" class="text-zinc-400 hover:text-red-700 font-bold cursor-pointer">&times;</button>
                    </span>
                  `
                    )
                    .join('')}
                </div>
              </div>

              <!-- New Academic Year Bulk Reset -->
              <div class="surface-card p-5 space-y-3">
                <div>
                  <h3 class="text-base font-bold text-zinc-900">New Academic Year Reset (All Students)</h3>
                  <p class="text-xs text-zinc-500 mt-0.5">Prompts students on next login to update their Hostel, Room No, Laundry Card No, 2 Deposit Days, and new Student ID Photo. <strong>Lifetime approvals stay saved</strong> until you remove or revoke them.</p>
                </div>
                <div class="flex flex-wrap gap-2">
                  <button data-action="annual-bulk-reset" class="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer">
                    Start New Year Update for All Students
                  </button>
                </div>
              </div>
            </div>
          `;
        } else if (state.adminTab === 'referrals') {
          const refData = state.adminReferrals;
          const refActive = refData ? refData.active !== false : state.config.referralProgramActive !== false;
          const round = Number(refData?.round || state.config.referralRound || 1);
          const rows = Array.isArray(refData?.leaderboard) ? refData.leaderboard : [];
          const winners = Array.isArray(refData?.winners) ? refData.winners : [];
          const creditHolders = Array.isArray(refData?.creditHolders) ? refData.creditHolders : [];
          const topLeader = rows.find((r) => Number(r.qualifiedCount || 0) > 0) || null;

          bodyHtml = !refData
            ? renderSkeletonCards(2)
            : `<div class="space-y-4">
                <div class="surface-card p-5 space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div class="flex flex-wrap items-center gap-2">
                        <h3 class="text-base font-bold text-zinc-900">Referral Competition &amp; Leaderboard Interface</h3>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          refActive ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'
                        }">${refActive ? `ON (LIVE) • ROUND #${round}` : 'OFF (HIDDEN FROM CLIENTS)'}</span>
                      </div>
                      <p class="text-xs text-zinc-500 mt-0.5">
                        Toggle ON/OFF to control visibility on Home Page, Client Dashboards, and <span class="font-mono">/leaderboard</span>. Points count on every referral's 1st paid booking.
                      </p>
                    </div>
                    <button data-action="toggle-referral" class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      refActive ? 'bg-red-700 hover:bg-red-800 text-white' : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }">${refActive ? 'Turn Referral Interface OFF' : 'Turn Referral Interface ON'}</button>
                  </div>

                  <div class="pt-3 border-t border-[#e6e4df] flex flex-wrap items-center justify-between gap-3">
                    <div class="text-xs text-zinc-600 tabular-nums">
                      Round #${round} &bull; <strong>${Number(refData.totalQualifiedThisRound || 0)}</strong> qualified 1st booking(s) &bull; <strong>${rows.length}</strong> participant(s)
                      ${topLeader ? ` &bull; Current Leader: <strong class="text-[#be4016]">${esc(topLeader.name)} (${topLeader.qualifiedCount} pts)</strong>` : ''}
                    </div>
                    <div class="flex flex-wrap gap-2">
                      ${
                        topLeader
                          ? `<button data-action="admin-award-winner" class="btn-primary px-3.5 py-2 text-xs cursor-pointer">🏆 Award Top 3 Podium (#1 Free, #2 50%, #3 25%) &amp; Next Round</button>`
                          : `<button disabled class="btn-primary px-3.5 py-2 text-xs opacity-50 cursor-not-allowed">No Qualified Leader Yet</button>`
                      }
                      <button data-action="admin-reset-referral-round" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">Reset &amp; Start Next Round</button>
                      <button data-action="admin-send-referral-mail" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">📧 Email All Students About Referrals</button>
                      <button data-action="admin-send-coupon-reminders" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">⏰ Send Coupon Expiry Reminders</button>
                      <button data-nav="promote" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">📢 Campus Promo Kit &amp; QR Flyers</button>
                    </div>
                  </div>
                  ${
                    state.adminMailReport
                      ? `<div class="p-3 rounded-xl border text-xs space-y-1 ${
                          state.adminMailReport.failedCount > 0 ? 'bg-amber-50 border-amber-200 text-amber-950' : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        }">
                          <div class="font-bold">${esc(state.adminMailReport.summary)}</div>
                          ${state.adminMailReport.sentTo?.length ? `<div>Delivered (${state.adminMailReport.sentTo.length}): <span class="font-mono">${esc(state.adminMailReport.sentTo.join(', '))}</span></div>` : ''}
                          ${state.adminMailReport.failed?.length ? `<div class="text-red-800">Failed: ${esc(state.adminMailReport.failed.map((f) => `${f.email} (${f.reason})`).join('; '))}</div>` : ''}
                        </div>`
                      : ''
                  }
                </div>

                <div class="surface-card overflow-hidden">
                  <div class="px-5 py-3.5 border-b border-[#e6e4df] bg-[#f9f8f6] flex items-center justify-between">
                    <h4 class="text-sm font-bold text-zinc-900">Round #${round} Standings &amp; Referred Names</h4>
                    <span class="text-xs text-zinc-500 tabular-nums">${rows.length} client(s)</span>
                  </div>
                  ${
                    rows.length === 0
                      ? `<div class="p-8 text-center text-sm text-zinc-500">No referral activity recorded in Round #${round} yet.</div>`
                      : `<div class="divide-y divide-zinc-100">
                          ${rows
                            .map(
                              (r) => `
                              <div class="p-4 space-y-2.5">
                                <div class="flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <div class="flex flex-wrap items-center gap-2">
                                      <span class="font-extrabold text-sm text-zinc-900 tabular-nums">#${r.rank}</span>
                                      <span class="font-bold text-sm text-zinc-900">${esc(r.name)}</span>
                                      <span class="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-800 text-[11px] font-mono">Reg: ${esc(r.registrationNumber || 'N/A')}</span>
                                      <span class="px-2 py-0.5 rounded bg-[#fdf2ee] text-[#be4016] text-[11px] font-bold tabular-nums">${r.qualifiedCount} qualified • ${r.pendingCount} pending</span>
                                    </div>
                                    <div class="text-xs text-zinc-500 mt-0.5">${esc(r.email)} &bull; ${esc(r.hostel)} &bull; Code: <span class="font-mono">${esc(r.referralCode || 'N/A')}</span></div>
                                  </div>
                                  <div class="flex flex-wrap gap-1.5">
                                    <button data-action="admin-award-winner" data-winner-user-id="${esc(r.userId)}" data-winner-rank="1" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">
                                      🥇 #1 Free Day
                                    </button>
                                    <button data-action="admin-award-winner" data-winner-user-id="${esc(r.userId)}" data-winner-rank="2" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">
                                      🥈 #2 50% Off
                                    </button>
                                    <button data-action="admin-award-winner" data-winner-user-id="${esc(r.userId)}" data-winner-rank="3" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">
                                      🥉 #3 25% Off
                                    </button>
                                  </div>
                                </div>
                                ${
                                  Array.isArray(r.referrals) && r.referrals.length > 0
                                    ? `<div class="pl-4 border-l-2 border-[#f5d5c8] flex flex-wrap gap-1.5">
                                        ${r.referrals
                                          .map(
                                            (child) => {
                                              const doneLabel =
                                                child.qualificationType === 'first_slot_upload' || child.isCardHolder
                                                  ? 'Slots Uploaded ✓'
                                                  : '1st Booking Done';
                                              const waitLabel = child.isCardHolder
                                                ? 'Pending 1st Slot Upload'
                                                : 'Pending 1st Booking';
                                              return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] border ${
                                                child.qualified
                                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                                              }">
                                                <strong>${esc(child.name)}</strong> (${esc(child.hostel)}${child.isCardHolder ? ' • Holder' : ''}${child.registrationNumber ? ` • ${esc(child.registrationNumber)}` : ''}) — ${child.qualified ? doneLabel : waitLabel}
                                              </span>`;
                                            }
                                          )
                                          .join('')}
                                      </div>`
                                    : ''
                                }
                              </div>
                            `
                            )
                            .join('')}
                        </div>`
                  }
                </div>

                ${
                  Array.isArray(refData.allTimeReferrers) && refData.allTimeReferrers.length > 0
                    ? `<div class="surface-card p-5 space-y-3">
                        <h4 class="text-sm font-bold text-zinc-900">All-Time Referrals Directory (${refData.allTimeReferrers.length} Referrer(s))</h4>
                        <div class="space-y-2.5">
                          ${refData.allTimeReferrers
                            .map(
                              (ar) => `<div class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] space-y-1.5 text-xs">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                  <div><strong>${esc(ar.name)}</strong> (${esc(ar.hostel)} • <span class="font-mono">${esc(ar.registrationNumber || 'N/A')}</span> • Code: <span class="font-mono">${esc(ar.referralCode || '')}</span>)</div>
                                  <span class="font-bold text-[#be4016] tabular-nums">${ar.qualifiedCount} qualified • ${ar.pendingCount} pending</span>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                  ${(ar.referrals || [])
                                    .map(
                                      (child) => `<span class="px-2 py-0.5 rounded bg-white border border-[#e6e4df] text-[11px] text-zinc-700">
                                        ${esc(child.name)} (${esc(child.hostel)}${child.isCardHolder ? ' • Holder' : ''}) — <strong class="${child.qualified ? 'text-emerald-700' : 'text-amber-700'}">${child.qualified ? (child.qualificationType === 'first_slot_upload' ? 'Slots Uploaded' : 'Done') : (child.isCardHolder ? 'Pending Upload' : 'Pending')}</strong>
                                      </span>`
                                    )
                                    .join('')}
                                </div>
                              </div>`
                            )
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }

                ${
                  Array.isArray(refData.activeCoupons) && refData.activeCoupons.length > 0
                    ? `<div class="surface-card p-5 space-y-2.5 border-amber-200 bg-amber-50/30">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <h4 class="text-sm font-bold text-zinc-900">Active Winner Coupons — 7-Day Expiry &amp; Daily Reminders (${refData.activeCoupons.length})</h4>
                          <span class="text-[11px] font-semibold text-amber-800">Auto-emails daily (8 AM–8 PM IST) until claimed</span>
                        </div>
                        <div class="space-y-2">
                          ${refData.activeCoupons
                            .map((ac) => {
                              const leftLabel = formatCouponExpiry(ac.expiresAt) || 'Active';
                              const remCount = Number(ac.reminderCount || 0);
                              const lastRem = ac.lastReminderDateIST ? ` • Last mail: ${esc(ac.lastReminderDateIST)}` : '';
                              return `<div class="p-3 rounded-xl bg-white border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div>
                                  <strong>${esc(ac.userName)}</strong> (<span class="font-mono">${esc(ac.userEmail)}</span> • ${esc(ac.hostel)})
                                  <div class="text-[11px] text-zinc-500 mt-0.5">Round #${ac.round} • Rank #${ac.rank || 1} • ${esc(ac.rewardLabel || '')} • Reminded ${remCount}×${lastRem}</div>
                                </div>
                                <span class="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 font-bold text-amber-900 tabular-nums">Expires: ${esc(leftLabel)}</span>
                              </div>`;
                            })
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }

                ${
                  creditHolders.length > 0
                    ? `<div class="surface-card p-5 space-y-2.5">
                        <h4 class="text-sm font-bold text-zinc-900">Students With Active Referral Reward Passes (${creditHolders.length})</h4>
                        <div class="space-y-2">
                          ${creditHolders
                            .map((c) => {
                              const tags = [];
                              if (c.freeLaundryDayCredits > 0) tags.push(`${c.freeLaundryDayCredits}× 1-Day FREE`);
                              if (c.referralDiscount50Credits > 0) tags.push(`${c.referralDiscount50Credits}× 50% Off`);
                              if (c.referralDiscount25Credits > 0) tags.push(`${c.referralDiscount25Credits}× 25% Off`);
                              return `<div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div><strong>${esc(c.name)}</strong> (<span class="font-mono">${esc(c.registrationNumber || 'N/A')}</span> • ${esc(c.hostel)} • ${esc(c.email)})</div>
                                <span class="px-2.5 py-0.5 rounded-full bg-white border border-emerald-300 font-bold text-emerald-800">${tags.join(' • ')}</span>
                              </div>`;
                            })
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }

                ${
                  winners.length > 0
                    ? `<div class="surface-card p-5 space-y-2.5">
                        <h4 class="text-sm font-bold text-zinc-900">Past Weekly Podium Winners (${winners.length})</h4>
                        <div class="space-y-2">
                          ${winners
                            .map((w) => {
                              const wRank = Number(w.rank || 1);
                              const medal = wRank === 1 ? '🥇' : wRank === 2 ? '🥈' : '🥉';
                              const rLabel = w.rewardLabel || (wRank === 2 ? '50% Discount' : wRank === 3 ? '25% Discount' : '1 Day FREE Laundry');
                              const st = w.status || 'active';
                              const badgeHtml =
                                st === 'claimed'
                                  ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">CLAIMED</span>`
                                  : st === 'expired'
                                  ? `<span class="px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-300 text-zinc-600 text-[10px] font-bold">EXPIRED</span>`
                                  : `<span class="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-bold">ACTIVE${w.expiresAt ? ` • ${esc(formatCouponExpiry(w.expiresAt))}` : ''}</span>`;
                              return `<div class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div class="flex flex-wrap items-center gap-2">${medal} <strong>Round #${w.round} (#${wRank} • ${esc(rLabel)}): ${esc(w.userName)}</strong> (<span class="font-mono">${esc(w.registrationNumber || 'N/A')}</span> • ${esc(w.hostel)}) ${badgeHtml}</div>
                                <div class="text-zinc-500 tabular-nums">${w.qualifiedCount} referral(s) &bull; ${new Date(w.awardedAt).toLocaleDateString()}${w.reminderCount ? ` &bull; ${w.reminderCount} reminder(s)` : ''}</div>
                              </div>`;
                            })
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }
              </div>`;
        } else if (state.adminTab === 'tickets') {
          const tSearch = String(state.adminTicketQuery || '').trim().toLowerCase();
          const tStatus = String(state.adminTicketStatus || 'all');
          const tCat = String(state.adminTicketCategory || 'all');
          const cats = [
            'Payment / Refund',
            'Payout / UPI Settlement',
            'Referral & Leaderboard Reward',
            'Laundry Quality / Damage',
            'Slot / Delay Issue',
            'Account / Role / Hostel',
            'Login / Verification / Selfie Help',
            'General / Contact Query',
            'Other',
          ];
          const filteredTickets = (state.adminTickets || []).filter((t) => {
            if (tStatus !== 'all' && t.status !== tStatus) return false;
            if (tCat !== 'all' && t.category !== tCat) return false;
            if (tSearch) {
              const hay = `${t.subject} ${t.description} ${t.category} ${t.userName} ${t.userEmail} ${t.registrationNumber || ''} ${t.hostel || ''} ${t.source || ''}`.toLowerCase();
              if (!hay.includes(tSearch)) return false;
            }
            return true;
          });
          bodyHtml = `<div class="space-y-3">
            <div class="surface-card p-3 flex flex-wrap items-center gap-2">
              <input id="adminTicketSearchInput" type="search" value="${esc(state.adminTicketQuery || '')}" placeholder="Search all queries by name, email, reg no, category, or text..." class="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#e6e4df] text-xs focus:outline-none focus:border-[#d94e1f]"/>
              <select id="adminTicketStatusFilter" class="px-2.5 py-1.5 rounded-lg border border-[#e6e4df] text-xs bg-white">
                <option value="all" ${tStatus === 'all' ? 'selected' : ''}>All Statuses</option>
                <option value="open" ${tStatus === 'open' ? 'selected' : ''}>Open</option>
                <option value="in_progress" ${tStatus === 'in_progress' ? 'selected' : ''}>In Progress</option>
                <option value="resolved" ${tStatus === 'resolved' ? 'selected' : ''}>Resolved</option>
                <option value="closed" ${tStatus === 'closed' ? 'selected' : ''}>Closed</option>
              </select>
              <select id="adminTicketCategoryFilter" class="px-2.5 py-1.5 rounded-lg border border-[#e6e4df] text-xs bg-white">
                <option value="all" ${tCat === 'all' ? 'selected' : ''}>All Query Categories</option>
                ${cats.map((c) => `<option value="${esc(c)}" ${tCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
              <span class="text-xs text-zinc-500 tabular-nums">${filteredTickets.length} query(ies)</span>
            </div>
            ${
              filteredTickets.length === 0
                ? `<div class="surface-card p-8 text-center text-sm text-zinc-500">No queries or support tickets match your filter.</div>`
                : `<div class="space-y-3">
                    ${filteredTickets
                      .map((t) => {
                        const tMeta = TICKET_STATUS_META[t.status] || TICKET_STATUS_META.open;
                        const ticketUser = state.adminUsers.find((x) => String(x._id) === String(t.userId));
                        const roleLabel =
                          t.userRole === 'guest'
                            ? 'Guest / Contact'
                            : t.userRole === 'cardHolder'
                            ? 'Card Holder'
                            : 'Requester';
                        const srcBadge = t.source && t.source !== 'dashboard' ? `<span class="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold uppercase">${esc(t.source)}</span>` : '';
                        return `
                          <div class="surface-card p-4 flex flex-wrap items-start justify-between gap-3">
                            <div class="space-y-1 flex-1 min-w-[240px]">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="font-bold text-sm text-zinc-900">${esc(t.subject)}</span>
                                <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tMeta.bg} ${tMeta.border} ${tMeta.text}">${tMeta.label}</span>
                                <span class="px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-semibold">${esc(t.category)}</span>
                                ${srcBadge}
                              </div>
                              <div class="text-xs text-zinc-500">
                                From: <strong class="text-zinc-800">${esc(t.userName)}</strong>${t.registrationNumber ? ` (<span class="font-mono text-zinc-700">Reg: ${esc(t.registrationNumber)}</span>)` : ''} (${esc(t.userEmail)} • ${roleLabel} • ${esc(ticketUser?.hostel || t.hostel || 'N/A')}${ticketUser?.isCardHolder && Array.isArray(ticketUser.depositDays) && ticketUser.depositDays.length ? ` • Days: ${ticketUser.depositDays.map((d) => d.slice(0, 3)).join(' & ')}` : ''})
                                ${t.bookingId ? ` • Booking: <span class="font-mono">${esc(t.bookingId)}</span>` : ''}
                              </div>
                              <p class="text-xs text-zinc-700 pt-1">${esc(t.description)}</p>
                              ${
                                t.adminReply
                                  ? `<div class="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"><strong>Your Reply:</strong> ${esc(t.adminReply)}</div>`
                                  : ''
                              }
                            </div>
                            <div class="flex flex-wrap gap-1.5">
                              ${
                                ticketUser && !ticketUser.isAdmin
                                  ? `<button data-open-user-reset="${ticketUser._id}" data-from-ticket-id="${t._id}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Change Hostel / Days</button>`
                                  : ''
                              }
                              <button data-open-ticket-resolve="${t._id}" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">${t.status === 'resolved' || t.status === 'closed' ? 'Update Reply' : 'Solve / Reply'}</button>
                            </div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
            }
          </div>`;
        } else if (state.adminTab === 'feedbacks') {
          const avg = Number(state.adminFeedbackMeta?.averageRating || 0);
          bodyHtml = `
            <div class="space-y-3">
              <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div class="text-xs text-zinc-500">Average Student Rating</div>
                  <div class="text-2xl font-extrabold text-zinc-900 mt-0.5 tabular-nums">${avg > 0 ? `★ ${avg.toFixed(1)} / 5.0` : 'No ratings yet'}</div>
                </div>
                <div class="text-xs text-zinc-500 tabular-nums">${state.adminFeedbacks.length} feedback submission(s)</div>
              </div>
              ${
                state.adminFeedbacks.length === 0
                  ? `<div class="surface-card p-8 text-center text-sm text-zinc-500">No student feedback submitted yet.</div>`
                  : state.adminFeedbacks
                      .map((fb) => {
                        const stars = '★'.repeat(Number(fb.rating || 5)) + '☆'.repeat(Math.max(0, 5 - Number(fb.rating || 5)));
                        return `
                          <div class="surface-card p-4 space-y-1.5">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="font-bold text-sm text-amber-600">${stars}</span>
                                <span class="font-bold text-sm text-zinc-900">${esc(fb.userName)}</span>
                                ${fb.registrationNumber ? `<span class="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-800 text-[11px] font-mono font-semibold">Reg: ${esc(fb.registrationNumber)}</span>` : ''}
                                <span class="text-xs text-zinc-500">(${esc(fb.userEmail)} • ${esc(fb.hostel || 'Hostel')})</span>
                              </div>
                              <span class="text-[11px] text-zinc-400 tabular-nums">${new Date(fb.createdAt).toLocaleDateString()}</span>
                            </div>
                            <p class="text-xs text-zinc-700 leading-relaxed">${esc(fb.comment)}</p>
                          </div>
                        `;
                      })
                      .join('')
              }
            </div>
          `;
        } else if (state.adminTab === 'coupons') {
          const cData = state.adminCoupons;
          const offer = cData?.firstBookingOffer || state.config.firstBookingOffer || { active: true, limit: 0, usedCount: 0, remaining: null, limitReached: false, available: true };
          const coupons = Array.isArray(cData?.coupons) ? cData.coupons : [];
          const offerPct = offer.limit > 0 ? Math.min(100, Math.round((Number(offer.usedCount || 0) / offer.limit) * 100)) : 0;

          bodyHtml = !cData
            ? renderSkeletonCards(2)
            : `<div class="space-y-5">
                <!-- Card 1: First-Booking Welcome Offer Member Limit -->
                <div class="surface-card p-5 space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div class="flex flex-wrap items-center gap-2">
                        <h3 class="text-base font-bold text-zinc-900">Welcome Offer Limit (1st Cloth FREE)</h3>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          offer.available
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-red-50 border-red-200 text-red-800'
                        }">${
                          !offer.active
                            ? 'OFF (PAUSED)'
                            : offer.limitReached
                            ? 'LIMIT REACHED (STOPPED)'
                            : offer.limit > 0
                            ? `ACTIVE • ${offer.remaining} LEFT`
                            : 'ACTIVE • UNLIMITED'
                        }</span>
                      </div>
                      <p class="text-xs text-zinc-500 mt-0.5">Set a specific max members count (e.g., <strong>25</strong>). Once that many students claim the 1st-cloth-FREE offer, it <strong>stops working automatically</strong>. Set <strong>0</strong> for unlimited.</p>
                    </div>
                  </div>
                  <div class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] space-y-2 text-xs">
                    <div class="flex items-center justify-between tabular-nums">
                      <span>Used by members: <strong class="text-zinc-900">${Number(offer.usedCount || 0)}</strong>${offer.limit > 0 ? ` / ${offer.limit}` : ' (no cap)'}</span>
                      ${offer.limit > 0 ? `<span class="font-bold ${offer.limitReached ? 'text-red-700' : 'text-emerald-700'}">${offer.remaining} remaining</span>` : ''}
                    </div>
                    ${offer.limit > 0 ? `<div class="w-full h-2 rounded-full bg-zinc-200 overflow-hidden"><div class="h-full rounded-full ${offer.limitReached ? 'bg-red-600' : 'bg-[#d94e1f]'}" style="width:${offerPct}%"></div></div>` : ''}
                  </div>
                  <form id="firstOfferLimitForm" class="flex flex-wrap items-end gap-3 pt-1">
                    <label class="flex items-center gap-2 text-xs font-semibold text-zinc-800 cursor-pointer pb-2">
                      <input type="checkbox" name="firstBookingOfferActive" ${offer.active ? 'checked' : ''}/>
                      <span>Offer Enabled</span>
                    </label>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Max Members Limit (0 = unlimited)</label>
                      <input type="number" min="0" max="100000" step="1" name="firstBookingOfferLimit" value="${Number(offer.limit || 0)}" class="w-40 px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                    </div>
                    <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Save Offer Limit</button>
                  </form>
                </div>

                <!-- Card 2: Create Custom Discount Coupon -->
                <div class="surface-card p-5 space-y-3">
                  <div>
                    <h3 class="text-base font-bold text-zinc-900">Create Discount Coupon (With Members Limit)</h3>
                    <p class="text-xs text-zinc-500 mt-0.5">Each coupon works for <strong>1 use per member</strong> and stops automatically once the total claims hit your <strong>Members Limit</strong> or expiry date.</p>
                  </div>
                  <form id="createCouponForm" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Coupon Code *</label>
                      <input name="code" required pattern="[A-Za-z0-9_-]{3,20}" placeholder="e.g. HOSTEL20" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm font-mono uppercase"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Label (Optional)</label>
                      <input name="label" maxlength="80" placeholder="e.g. Launch 20% Off" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Discount Type *</label>
                      <select name="discountType" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                        <option value="percent">Percent Off (%)</option>
                        <option value="flat">Flat Off (₹)</option>
                        <option value="free_clothes">Free Clothes (count)</option>
                      </select>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Value (% / ₹ / cloths) *</label>
                      <input type="number" name="discountValue" required min="1" max="100" step="1" placeholder="20" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Members Limit *</label>
                      <input type="number" name="maxUses" required min="1" max="100000" step="1" value="10" placeholder="10" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Min Clothes (1–9)</label>
                      <input type="number" name="minClothes" min="1" max="9" step="1" value="1" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Min Price (₹, 0 = none)</label>
                      <input type="number" name="minAmount" min="0" max="900" step="1" value="0" placeholder="e.g. 50" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Expires in Days (optional)</label>
                      <input type="number" name="expiresInDays" min="1" max="365" step="1" placeholder="7" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm tabular-nums"/>
                    </div>
                    <div class="sm:col-span-2 lg:col-span-4 flex justify-end pt-1">
                      <button type="submit" class="btn-primary px-5 py-2.5 text-xs cursor-pointer">+ Create Coupon</button>
                    </div>
                  </form>
                </div>

                <!-- Card 3: Active / Limit Reached Coupons List -->
                <div class="surface-card overflow-hidden">
                  <div class="px-5 py-3.5 border-b border-[#e6e4df] bg-[#f9f8f6] flex items-center justify-between">
                    <h4 class="text-sm font-bold text-zinc-900">Discount Coupons (${coupons.length})</h4>
                    <span class="text-xs text-zinc-500">Enforced server-side at checkout</span>
                  </div>
                  ${
                    coupons.length === 0
                      ? `<div class="p-8 text-center text-xs text-zinc-500">No custom discount coupons created yet. Use the form above to add one with a member limit.</div>`
                      : `<div class="divide-y divide-[#e6e4df]">
                          ${coupons
                            .map((c) => {
                              const pct = Math.min(100, Math.round((Number(c.usedCount || 0) / Math.max(1, Number(c.maxUses || 1))) * 100));
                              const desc =
                                c.discountType === 'percent'
                                  ? `${c.discountValue}% off`
                                  : c.discountType === 'flat'
                                  ? `₹${fmtInr(c.discountValue)} off`
                                  : `${c.discountValue} free cloth(es)`;
                              const statusBadge =
                                c.effectiveStatus === 'active'
                                  ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">ACTIVE</span>`
                                  : c.effectiveStatus === 'limit_reached'
                                  ? `<span class="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-800 text-[10px] font-bold">LIMIT REACHED</span>`
                                  : c.effectiveStatus === 'expired'
                                  ? `<span class="px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-300 text-zinc-600 text-[10px] font-bold">EXPIRED</span>`
                                  : `<span class="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-bold">PAUSED</span>`;
                              const expLabel = c.expiresAt ? ` • Expires: ${esc(formatCouponExpiry(c.expiresAt))}` : ' • No expiry';
                              const minAmtLabel = Number(c.minAmount || 0) > 0 ? ` • Min ₹${fmtInr(c.minAmount)}` : '';
                              return `<div class="p-4 flex flex-col gap-2.5 text-xs">
                                <div class="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div class="flex flex-wrap items-center gap-2">
                                      <span class="font-mono font-extrabold text-sm text-zinc-900 bg-[#f9f8f6] border border-[#e6e4df] px-2 py-0.5 rounded-md">${esc(c.code)}</span>
                                      ${statusBadge}
                                      <span class="font-bold text-[#be4016]">${esc(desc)}</span>
                                      ${c.label ? `<span class="text-zinc-500">• ${esc(c.label)}</span>` : ''}
                                    </div>
                                    <div class="text-[11px] text-zinc-500 mt-1 tabular-nums">
                                      Min ${c.minClothes || 1} cloth(es)${minAmtLabel}${expLabel} &bull; <strong>${c.usedCount} / ${c.maxUses}</strong> members claimed (${c.remainingUses} left)
                                    </div>
                                  </div>
                                  <div class="flex flex-wrap gap-1.5">
                                    <button type="button" data-toggle-coupon="${c._id}" data-next-active="${c.active ? 'false' : 'true'}" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">${c.active ? 'Pause' : 'Resume'}</button>
                                    <button type="button" data-edit-coupon-limit="${c._id}" data-current-limit="${c.maxUses}" data-coupon-code="${esc(c.code)}" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">Edit Limit</button>
                                    <button type="button" data-delete-coupon="${c._id}" data-coupon-code="${esc(c.code)}" class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-semibold cursor-pointer">Delete</button>
                                  </div>
                                </div>
                                <div class="w-full h-1.5 rounded-full bg-zinc-200 overflow-hidden">
                                  <div class="h-full rounded-full ${c.limitReached ? 'bg-red-600' : 'bg-emerald-600'}" style="width:${pct}%"></div>
                                </div>
                              </div>`;
                            })
                            .join('')}
                        </div>`
                  }
                </div>
              </div>`;
        } else if (state.adminTab === 'promos') {
          bodyHtml = `<div class="space-y-6">
            <div class="surface-card p-5 flex flex-wrap items-center justify-between gap-3">
              <div class="space-y-1">
                <h3 class="text-base font-bold text-zinc-900">Pro Promo Posters, QR Scanners &amp; Message Templates</h3>
                <p class="text-xs text-zinc-500">All 4 posters carry verified Level-H scannable QR codes pointing directly to your live site. Use <strong>Share Poster</strong> on mobile to send directly to WhatsApp / Instagram, or <strong>Download PNG</strong> for print &amp; Canva.</p>
              </div>
              <a href="/promote" target="_blank" rel="noopener noreferrer" class="btn-secondary px-3 py-1.5 text-xs shrink-0">Open /promote Kit</a>
            </div>

            <div class="space-y-3">
              <h4 class="text-sm font-bold text-zinc-900">Pro Promo Posters (4 Designs)</h4>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${PROMO_POSTERS.map(
                  (p) => `
                  <div class="surface-card p-4 flex flex-col gap-3">
                    <button type="button" data-preview-promo="${esc(p.id)}" class="block w-full rounded-xl overflow-hidden border border-[#e6e4df] bg-zinc-50 cursor-pointer hover:opacity-95 transition">
                      <img loading="lazy" decoding="async" src="${esc(p.url)}" alt="${esc(p.title)}" class="w-full h-72 object-contain"/>
                    </button>
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <div class="font-bold text-sm text-zinc-900">${esc(p.title)}</div>
                        <div class="text-xs text-zinc-500 mt-0.5">${esc(p.desc)}</div>
                      </div>
                      <span class="px-2 py-0.5 rounded-md bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-[10px] font-bold shrink-0">${esc(p.badge)}</span>
                    </div>
                    <div class="flex flex-wrap gap-2 pt-1">
                      <button type="button" data-share-promo="${esc(p.id)}" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">Share Poster</button>
                      <a href="${esc(p.url)}" download="${esc(p.download)}" class="btn-secondary px-3 py-1.5 text-xs inline-flex items-center">Download PNG</a>
                      <button type="button" data-preview-promo="${esc(p.id)}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Full View</button>
                      <button type="button" data-copy-promo-url="${esc(p.targetUrl)}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Copy Link</button>
                    </div>
                  </div>
                `
                ).join('')}
              </div>
            </div>

            <div class="space-y-3">
              <div>
                <h4 class="text-sm font-bold text-zinc-900">Standalone QR Scanners (For Canva Upload)</h4>
                <p class="text-xs text-zinc-500">Upload the Transparent PNG directly into Canva and place it over any white/light box.</p>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                ${PROMO_QR_ASSETS.map(
                  (q) => `
                  <div class="surface-card p-4 flex flex-col items-center text-center gap-2.5">
                    <div class="w-36 h-36 rounded-xl border border-[#e6e4df] bg-zinc-100 flex items-center justify-center p-2">
                      <img loading="lazy" decoding="async" src="${esc(q.url)}" alt="${esc(q.title)}" class="w-full h-full object-contain"/>
                    </div>
                    <div>
                      <div class="font-bold text-xs text-zinc-900">${esc(q.title)}</div>
                      <div class="text-[11px] text-zinc-500">${esc(q.badge)}</div>
                    </div>
                    <div class="flex flex-wrap justify-center gap-1.5">
                      <a href="${esc(q.url)}" download="${esc(q.download)}" class="btn-primary px-2.5 py-1 text-[11px] inline-flex items-center">Download</a>
                      <button type="button" data-share-qr="${esc(q.id)}" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">Share</button>
                      <button type="button" data-copy-promo-url="${esc(q.targetUrl)}" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">Copy URL</button>
                    </div>
                  </div>
                `
                ).join('')}
              </div>
            </div>

            <div class="space-y-3">
              <h4 class="text-sm font-bold text-zinc-900">Ready-to-Paste Promo Templates (WhatsApp / Status / Email)</h4>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${PROMO_MESSAGE_TEMPLATES.map(
                  (m) => `
                  <div class="surface-card p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div class="font-bold text-xs text-zinc-900 mb-2">${esc(m.title)}</div>
                      <pre class="whitespace-pre-wrap font-sans text-xs text-zinc-600 bg-[#f9f8f6] border border-[#e6e4df] rounded-xl p-3 leading-relaxed">${esc(m.text)}</pre>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" data-copy-promo-msg="${esc(m.id)}" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">Copy Message</button>
                      <a href="https://wa.me/?text=${encodeURIComponent(m.text)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center">Share on WhatsApp</a>
                    </div>
                  </div>
                `
                ).join('')}
              </div>
            </div>
          </div>`;
        } else {
          const visibleUsers = filteredUsers.slice(0, usersLimit);
          const moreUsers = Math.max(0, filteredUsers.length - visibleUsers.length);
          bodyHtml = `<div class="space-y-2.5">
            <div class="surface-card p-3 flex flex-wrap items-center justify-between gap-2">
              <input id="adminUserSearchInput" type="search" value="${esc(state.adminUserQuery || '')}" placeholder="Search students by name, reg no, email, mobile, or hostel..." class="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-[#e6e4df] text-xs focus:outline-none focus:border-[#d94e1f]"/>
              <span class="text-xs text-zinc-500 tabular-nums">${filteredUsers.length} user(s)</span>
            </div>
            ${visibleUsers
              .map(
                (u) => `
                <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-bold text-sm text-zinc-900">${esc(u.name)}</span>
                      <span class="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-800 text-[11px] font-mono font-semibold">Reg: ${esc(u.registrationNumber || 'N/A')}</span>
                      ${
                        u.isAdmin
                          ? `<span class="px-2 py-0.5 rounded bg-[#fdf2ee] text-[#be4016] text-[10px] font-bold">ADMIN</span>`
                          : u.verificationStatus === 'rejected' || (!u.isVerified && u.verificationStatus === 'rejected')
                          ? `<span class="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-800 text-[10px] font-bold">REJECTED • RESUBMIT NEEDED</span>`
                          : !u.isVerified
                          ? `<span class="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">RESUBMITTED • LOCKED</span>`
                          : u.verificationStatus === 'pending_review'
                          ? `<span class="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">ACTIVE • REVIEW PENDING</span>`
                          : `<span class="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">APPROVED (LIFETIME)</span>`
                      }
                      ${u.needsAnnualUpdate ? `<span class="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">NEEDS YEAR UPDATE</span>` : ''}
                      ${u.isBanned ? `<span class="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold">BANNED</span>` : ''}
                    </div>
                    <div class="text-xs text-zinc-500 mt-0.5">
                      Reg: <span class="font-mono text-zinc-700">${esc(u.registrationNumber || 'N/A')}</span> • ${esc(u.email)} • ${esc(u.mobileNumber || 'No Mobile')} • ${esc(u.hostel)} Room ${esc(u.roomNumber)} • ${u.isAdmin ? 'Admin' : u.isCardHolder ? `Card Holder (${esc(u.laundryCardNumber)}, UPI: ${esc(u.upiId || 'No UPI')}, Days: ${(u.depositDays || []).join(', ')})` : 'Requester'} • Reports: ${u.reportCount}
                    </div>
                    ${
                      u.referredByName || (Array.isArray(u.referredStudents) && u.referredStudents.length > 0)
                        ? `<div class="text-[11px] text-zinc-600 mt-1 flex flex-wrap gap-2">
                            ${u.referredByName ? `<span class="px-2 py-0.5 rounded bg-[#f9f8f6] border border-[#e6e4df]">Referred by: <strong>${esc(u.referredByName)}</strong></span>` : ''}
                            ${
                              Array.isArray(u.referredStudents) && u.referredStudents.length > 0
                                ? `<span class="px-2 py-0.5 rounded bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016]">Referrals (${u.referredStudents.length}): ${u.referredStudents.map((c) => `${esc(c.name)} (${c.qualified ? 'Done' : 'Pending'})`).join(', ')}</span>`
                                : ''
                            }
                          </div>`
                        : ''
                    }
                  </div>
                  ${
                    !u.isAdmin
                      ? `<div class="flex flex-wrap gap-1.5">
                          <button data-open-role-modal="${u._id}" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">${u.isCardHolder ? 'Switch to Requester' : 'Make Card Holder'}</button>
                          <button data-open-user-reset="${u._id}" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">Hostel / Days / Reset</button>
                          <button data-open-reset-pwd="${u._id}" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">Reset Pass</button>
                          <button data-view-id="${u._id}" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">Selfie</button>
                          ${
                            u.isVerified && u.verificationStatus === 'approved'
                              ? `<button data-open-reject-user="${u._id}" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">Reject / Ask Resubmit</button>`
                              : `<button data-approve-user="${u._id}" class="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer">Approve</button>
                                 ${u.verificationStatus !== 'rejected' ? `<button data-open-reject-user="${u._id}" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">Reject</button>` : ''}`
                          }
                          <button data-ban-user="${u._id}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            u.isBanned ? 'bg-emerald-700 text-white' : 'bg-amber-700 text-white'
                          }">${u.isBanned ? 'Unban' : 'Ban'}</button>
                          <button data-delete-user="${u._id}" class="px-2.5 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer">Remove</button>
                        </div>`
                      : ''
                  }
                </div>
              `
              )
              .join('')}
            ${moreUsers > 0 ? `<div class="text-center pt-2" data-virtual-sentinel="admin-users"><button data-action="admin-more-users" class="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer">Load More Users (${moreUsers} remaining)</button></div>` : ''}
          </div>`;
        }

        const sched = getClientScheduleStatus();
        const schedBadge = !sched.isWithinServiceHours
          ? '<span class="px-2.5 py-1 rounded-lg bg-zinc-100 border border-zinc-300 text-zinc-800 text-xs font-bold">Client Hours: Closed (7 PM–7 AM IST)</span>'
          : !sched.isBookingOpenToday
          ? '<span class="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">Client Hours: Open • Booking Closed (&gt;6:15 PM IST)</span>'
          : '<span class="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">Client Hours: Open (7 AM–7 PM • Booking Until 6:15 PM)</span>';

        return `
          <div class="fade-in space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="text-2xl font-extrabold text-zinc-900">Admin Control Center</h2>
                <p class="text-sm text-zinc-500 mt-0.5">Verified Administrator • ₹2/cloth commission settles in your Cashfree account with payment alerts sent to <span class="font-mono text-zinc-700">laundryshareservice@gmail.com</span>.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                ${schedBadge}
                <button data-action="toggle-referral" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  state.config.referralProgramActive !== false
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-zinc-100 border border-zinc-300 text-zinc-700 hover:bg-zinc-200'
                }">${state.config.referralProgramActive !== false ? 'Referral Board: ON' : 'Referral Board: OFF'}</button>
                <button data-action="toggle-service" class="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  state.config.serviceActive !== false
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-red-700 text-white hover:bg-red-800'
                }">${state.config.serviceActive !== false ? 'Service: ON (Click to Stop)' : 'Service: STOPPED (Click to Resume)'}</button>
              </div>
            </div>

            <div class="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Your Net Commission (₹2/cloth)</div>
                <div class="text-2xl font-extrabold text-[#d94e1f] mt-1">₹${fmtInr(state.adminLedger.platformFees)}</div>
                <div class="text-[11px] text-zinc-400 mt-0.5">Fees/GST covered: ₹${fmtInr(state.adminLedger.gatewayFeesCollected || 0)}</div>
              </div>
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Pending Holder UPI Payouts</div>
                <div class="text-2xl font-extrabold text-emerald-700 mt-1">₹${fmtInr(state.adminLedger.pendingPayoutsAmount || 0)}</div>
              </div>
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Approvals Queue</div>
                <div class="text-2xl font-extrabold text-zinc-900 mt-1">${pendingUsers.length}</div>
              </div>
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Open Tickets / Disputes</div>
                <div class="text-2xl font-extrabold text-red-700 mt-1">${openTicketsCount} / ${disputedCount}</div>
              </div>
            </div>

            <div class="flex flex-wrap gap-2">
              ${tabBtn('pending', `Approvals (${pendingUsers.length})`)}
              ${tabBtn('payouts', `UPI Payouts (${pendingPayoutCount})`)}
              ${tabBtn('referrals', `🏆 Referral Board (${state.adminReferrals?.leaderboard?.length ?? 0})`)}
              ${tabBtn('coupons', `Coupons &amp; Limits`)}
              ${tabBtn('tickets', `Queries &amp; Tickets (${openTicketsCount})`)}
              ${tabBtn('feedbacks', `Feedbacks (${state.adminFeedbacks.length})`)}
              ${tabBtn('bookings', `All Bookings (${state.adminBookings.length})`)}
              ${tabBtn('users', `All Users (${state.adminUsers.length})`)}
              ${tabBtn('promos', `Promo &amp; Posters`)}
              ${tabBtn('settings', `Service, Hostels & Year Reset`)}
              ${tabBtn('perf', `Perf &amp; Vitals`)}
            </div>

            ${bodyHtml}
          </div>
        `;
      }


export       function renderAdminResetDaysPills() {
        const container = document.getElementById('adminResetDaysWrap');
        if (!container) return;
        const selected = state.adminResetDays || [];
        container.innerHTML = VALID_DAYS.map((day) => {
          const active = selected.includes(day);
          return `<button type="button" data-admin-reset-day="${day}" class="px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
            active ? 'bg-[#d94e1f] text-white border-[#d94e1f]' : 'bg-white text-zinc-700 border-[#e6e4df]'
          }">${day.slice(0, 3)}</button>`;
        }).join('');
        const counter = document.getElementById('adminResetDaysCount');
        if (counter) counter.textContent = `${selected.length}/2 selected`;
      }

      function openUserResetModal(u, ticket = null) {
        state.adminResetDays = Array.isArray(u.depositDays) ? [...u.depositDays] : [];
        openModal(`
          <div class="surface-card max-w-lg w-full p-6 shadow-2xl fade-in max-h-[92vh] overflow-y-auto">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-lg font-extrabold text-zinc-900">Change Hostel / Days — ${esc(u.name)}</h3>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <p class="text-xs text-zinc-500 mb-3">Reg No: <strong class="font-mono text-zinc-800">${esc(u.registrationNumber || 'N/A')}</strong> • ${u.isCardHolder ? 'Card Holder' : 'Requester'} • Lifetime approval stays active.</p>
            ${
              ticket
                ? `<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1 mb-3">
                    <div class="font-bold">Ticket Request: ${esc(ticket.subject)}</div>
                    <div>${esc(ticket.description)}</div>
                  </div>`
                : ''
            }
            <form id="userResetForm" data-user-id="${u._id}" data-is-card-holder="${u.isCardHolder ? 'true' : 'false'}" data-ticket-id="${ticket ? esc(ticket._id) : ''}" class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Hostel</label>
                  <select name="hostel" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                    ${getHostels().map((h) => `<option value="${h}" ${u.hostel === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Room Number</label>
                  <input name="roomNumber" required value="${esc(u.roomNumber)}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                </div>
              </div>
              ${
                u.isCardHolder
                  ? `<div class="space-y-3 p-3.5 rounded-xl bg-[#f9f8f6] border border-[#e6e4df]">
                      <div>
                        <label class="block text-xs font-semibold text-zinc-700 mb-1">Laundry Card Number</label>
                        <input name="laundryCardNumber" value="${esc(u.laundryCardNumber)}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                      </div>
                      <div>
                        <div class="flex items-center justify-between mb-1.5">
                          <label class="block text-xs font-semibold text-zinc-700">2 Weekly Deposit Days (Change Directly)</label>
                          <span id="adminResetDaysCount" class="text-[11px] font-semibold text-[#be4016]">${state.adminResetDays.length}/2 selected</span>
                        </div>
                        <div id="adminResetDaysWrap" class="flex flex-wrap gap-1.5"></div>
                      </div>
                      <label class="flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
                        <input type="checkbox" name="unlockDepositDays" ${!u.depositDaysLocked ? 'checked' : ''}/>
                        <span>Unlock Deposit Days so Card Holder can choose new days themselves</span>
                      </label>
                    </div>`
                  : ''
              }
              <label class="flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
                <input type="checkbox" name="requireAnnualUpdate"/>
                <span>Prompt student to update live selfie &amp; yearly details on next login</span>
              </label>
              ${
                ticket
                  ? `<div class="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                      <label class="flex items-center gap-2 text-xs font-semibold text-emerald-950 cursor-pointer">
                        <input type="checkbox" name="markTicketResolved" checked/>
                        <span>Also mark this ticket Resolved &amp; reply to student</span>
                      </label>
                      <input name="ticketReply" placeholder="Optional custom note (auto-filled with updated Hostel / Days if blank)" class="w-full px-3 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs"/>
                    </div>`
                  : ''
              }
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">${ticket ? 'Save Changes & Update Ticket' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        `);
        if (u.isCardHolder) renderAdminResetDaysPills();
      }

      function renderAdminRoleDaysPills() {
        const container = document.getElementById('adminRoleDaysWrap');
        if (!container) return;
        const selected = state.adminRoleDays || [];
        container.innerHTML = VALID_DAYS.map((day) => {
          const active = selected.includes(day);
          return `<button type="button" data-admin-role-day="${day}" class="px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
            active ? 'bg-[#d94e1f] text-white border-[#d94e1f]' : 'bg-white text-zinc-700 border-[#e6e4df]'
          }">${day.slice(0, 3)}</button>`;
        }).join('');
      }

      function openRoleSwitchModal(u) {
        const targetCardHolder = !u.isCardHolder;
        const todayName = state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
        const secondName = VALID_DAYS[(VALID_DAYS.indexOf(todayName) + 3) % 7];
        state.adminRoleDays =
          Array.isArray(u.depositDays) && u.depositDays.length === 2
            ? [...u.depositDays]
            : [todayName, secondName];

        openModal(`
          <div class="surface-card max-w-lg w-full p-6 shadow-2xl fade-in">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-lg font-extrabold text-zinc-900">${targetCardHolder ? 'Switch to Card Holder' : 'Switch to Requester'} — ${esc(u.name)}</h3>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <p class="text-xs text-zinc-500 mb-4">Reg No: <strong class="font-mono text-zinc-800">${esc(u.registrationNumber || 'N/A')}</strong> • ${
              targetCardHolder
                ? `Promote ${esc(u.email)} (${esc(u.hostel)}) from Requester to Card Holder. Lifetime approval stays active and their dashboard updates on refresh.`
                : `Switch ${esc(u.email)} (${esc(u.hostel)}) from Card Holder back to Requester while keeping lifetime approval.`
            }</p>
            <form id="roleSwitchForm" data-user-id="${u._id}" data-target-card-holder="${targetCardHolder ? 'true' : 'false'}" class="space-y-3">
              ${
                targetCardHolder
                  ? `<div class="space-y-3 p-3.5 rounded-xl bg-[#f9f8f6] border border-[#e6e4df]">
                      <div>
                        <label class="block text-xs font-semibold text-zinc-700 mb-1">Laundry Card Number *</label>
                        <input name="laundryCardNumber" required value="${esc(u.laundryCardNumber || `LC-${u.hostel}-${String(u.roomNumber || '01').replace(/\s+/g, '')}`)}" placeholder="e.g. LC-BH1-912" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                      </div>
                      <div>
                        <label class="block text-xs font-semibold text-zinc-700 mb-1">Payout UPI ID * (required for payouts)</label>
                        <input name="upiId" required value="${esc(u.upiId || '')}" placeholder="student@okicici" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm font-mono bg-white"/>
                      </div>
                      <div>
                        <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Pick 2 Deposit Days</label>
                        <div id="adminRoleDaysWrap" class="flex flex-wrap gap-1.5"></div>
                      </div>
                    </div>`
                  : ''
              }
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">${targetCardHolder ? 'Save & Switch to Card Holder' : 'Confirm Switch to Requester'}</button>
              </div>
            </form>
          </div>
        `);
        if (targetCardHolder) renderAdminRoleDaysPills();
      }


export       function openResolveTicketModal(t) {
        const ticketUser = state.adminUsers.find((x) => String(x._id) === String(t.userId));
        openModal(`
          <div class="surface-card max-w-lg w-full p-6 shadow-2xl fade-in">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-lg font-extrabold text-zinc-900">Solve Ticket — ${esc(t.userName)}</h3>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <div class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] text-xs space-y-1.5 mb-3">
              <div><strong>Subject:</strong> ${esc(t.subject)} (${esc(t.category)})</div>
              <div class="text-zinc-600">${esc(t.description)}</div>
              ${
                ticketUser && !ticketUser.isAdmin
                  ? `<div class="pt-1.5 border-t border-[#e6e4df] flex flex-wrap items-center justify-between gap-2">
                      <span class="text-zinc-600">Current: <strong>${esc(ticketUser.hostel)}</strong> Rm <strong>${esc(ticketUser.roomNumber)}</strong>${ticketUser.isCardHolder ? ` • Days: <strong>${(ticketUser.depositDays || []).map((d) => d.slice(0, 3)).join(' & ') || 'None'}</strong>` : ''}</span>
                      <button type="button" data-open-user-reset="${ticketUser._id}" data-from-ticket-id="${t._id}" class="btn-secondary px-2.5 py-1 text-[11px] cursor-pointer">Change Hostel / Days</button>
                    </div>`
                  : ''
              }
            </div>
            <form id="resolveTicketForm" data-ticket-id="${t._id}" class="space-y-3">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Ticket Status</label>
                <select name="status" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                  <option value="resolved" ${t.status === 'resolved' ? 'selected' : ''}>Resolved</option>
                  <option value="in_progress" ${t.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
                  <option value="closed" ${t.status === 'closed' ? 'selected' : ''}>Closed</option>
                  <option value="open" ${t.status === 'open' ? 'selected' : ''}>Open</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Resolution Reply (visible to user)</label>
                <textarea name="adminReply" rows="3" required placeholder="Explain how the ticket was solved..." class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm">${esc(t.adminReply || '')}</textarea>
              </div>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Save &amp; Update Ticket</button>
              </div>
            </form>
          </div>
        `);
      }

      function openRejectUserModal(u) {
        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-lg font-extrabold text-zinc-900">Reject Selfie &amp; Ask Resubmit</h3>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <p class="text-xs text-zinc-500 mb-3">
              Student: <strong class="text-zinc-900">${esc(u.name)}</strong> (<span class="font-mono">${esc(u.registrationNumber || 'N/A')}</span>) • Ordering &amp; hosting access will pause immediately and an email will be sent from <span class="font-mono">laundryshareservice@gmail.com</span> asking them to resubmit a clear selfie.
            </p>
            <form id="rejectUserForm" data-user-id="${u._id}" class="space-y-3">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Reason for Rejection (shown to student)</label>
                <textarea name="reason" rows="3" required placeholder="e.g. Selfie is blurry or dark. Please take a clear front-camera selfie in good lighting." class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm">Selfie was unclear or face was not clearly visible. Please take a clear front-camera selfie and resubmit.</textarea>
              </div>
              <div class="flex justify-end gap-2 pt-1">
                <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                <button type="submit" class="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer">Reject &amp; Request Resubmit</button>
              </div>
            </form>
          </div>
        `);
      }


      function openAdminResetPasswordModal(u) {
        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-lg font-extrabold text-zinc-900">Reset Student Password — ${esc(u.name)}</h3>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <p class="text-xs text-zinc-500 mb-3">Reg No: <strong class="font-mono text-zinc-800">${esc(u.registrationNumber || 'N/A')}</strong> • Set a temporary login password for <span class="font-mono">${esc(u.email)}</span>.</p>
            <form id="adminResetPwdForm" data-user-id="${u._id}" class="space-y-3">
              <input name="newPassword" type="password" minlength="6" required placeholder="New password (min 6 chars)" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
              <div class="flex justify-end gap-2 pt-1">
                <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Reset Password</button>
              </div>
            </form>
          </div>
        `);
      }

function getPromoPosterById(id) {
  return PROMO_POSTERS.find((p) => p.id === id) || null;
}

function getPromoQrById(id) {
  return PROMO_QR_ASSETS.find((q) => q.id === id) || null;
}

function getPromoMessageById(id) {
  return PROMO_MESSAGE_TEMPLATES.find((m) => m.id === id) || null;
}

function openPromoPreviewModal(poster) {
  if (!poster) return;
  openModal(`
    <div class="surface-card max-w-2xl w-full p-5 shadow-2xl fade-in max-h-[92vh] overflow-y-auto space-y-3">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-base font-extrabold text-zinc-900">${esc(poster.title)}</h3>
          <p class="text-xs text-zinc-500">${esc(poster.badge)} • ${esc(poster.desc)}</p>
        </div>
        <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
      </div>
      <div class="rounded-xl border border-[#e6e4df] bg-zinc-50 p-2 flex items-center justify-center">
        <img src="${esc(poster.url)}" alt="${esc(poster.title)}" class="max-h-[65vh] w-auto object-contain rounded-lg"/>
      </div>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" data-copy-promo-url="${esc(poster.targetUrl)}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Copy Link</button>
        <a href="${esc(poster.url)}" download="${esc(poster.download)}" class="btn-secondary px-3 py-1.5 text-xs inline-flex items-center">Download PNG</a>
        <button type="button" data-share-promo="${esc(poster.id)}" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">Share Poster</button>
      </div>
    </div>
  `);
}

export {
  openUserResetModal,
  renderAdminRoleDaysPills,
  openRoleSwitchModal,
  openRejectUserModal,
  openAdminResetPasswordModal,
  getPromoPosterById,
  getPromoQrById,
  getPromoMessageById,
  openPromoPreviewModal,
};

