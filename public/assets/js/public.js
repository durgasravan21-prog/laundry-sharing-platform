import {
  VALID_DAYS,
  state,
  esc,
  fmtInr,
  roundMoney,
  getHostels,
  getFeeRates,
  calculateOrderPricing,
  openModal,
  closeModal,
  render,
  renderSelfieCaptureWidget,
  defaultViewForUser,
  getClientScheduleStatus,
  getReferralShareUrl,
} from './core.js?v=20261226f';

      function openWelcomeOfferModal() {
        const user = state.user;
        const targetView = user ? 'search' : 'register';
        const ctaLabel = user ? 'Find Card Holders (1 Cloth Free)' : 'Claim 1 Cloth Free & Register';
        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in space-y-4 relative overflow-hidden">
            <div class="flex items-start justify-between gap-2">
              <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                <span>🎉 WELCOME OFFER • 1 CLOTH FREE</span>
              </div>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <div>
              <h3 class="text-xl font-extrabold text-zinc-900 leading-snug">Pay Less &amp; Use More on Your First Booking!</h3>
              <p class="text-sm text-zinc-600 mt-2 leading-relaxed">
                Why keep your laundry card idle when you aren’t using it? Let it earn back something for you — that’s <strong class="text-zinc-900">LaundryShare</strong>!
              </p>
            </div>
            <div class="p-3.5 rounded-xl bg-[#fdf2ee] border border-[#f5d5c8] space-y-1 text-xs text-zinc-800">
              <div class="font-bold text-[#be4016]">First Booking Reward: Get 1 Cloth FREE (₹10 value)</div>
              <div>Book <strong>2 or more clothes</strong> on your first order and pay wash charges for <strong>1 fewer cloth</strong> automatically at Cashfree checkout!</div>
            </div>
            <div class="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Maybe Later</button>
              <button type="button" data-claim-welcome="${targetView}" class="btn-primary px-4 py-2 text-xs cursor-pointer">${ctaLabel}</button>
            </div>
          </div>
        `);
      }

export       function maybeOpenWelcomeOfferModal() {
        try {
          if (sessionStorage.getItem('ls_welcome_offer_seen')) return;
          const sched = getClientScheduleStatus();
          if (state.config.serviceActive === false || !sched.isWithinServiceHours) return;
          if (['paymentFailed', 'notFound', 'login', 'register'].includes(state.activeView)) return;
          const modalRoot = document.getElementById('modalRoot');
          if (modalRoot && !modalRoot.classList.contains('hidden')) return;
          const user = state.user;
          const eligible =
            !user ||
            (!user.isAdmin &&
              user.isFirstBookingEligible &&
              user.isVerified &&
              user.hasPassword &&
              !user.needsAnnualUpdate &&
              !user.isBanned);
          if (!eligible) return;
          sessionStorage.setItem('ls_welcome_offer_seen', '1');
          openWelcomeOfferModal();
        } catch {}
      }

export       function renderHome() {
        const count = state.homeSimClothes;
        const sim = calculateOrderPricing(count);
        const ownSample = 3;
        const openSample = Math.max(0, 9 - ownSample - count);
        const cfStatus = state.config.cashfreeConfigured
          ? `Cashfree ${state.config.cashfreeMode === 'production' ? 'Live' : 'Sandbox'} Connected`
          : 'Cashfree Ready (Add Keys)';
        const todayName = state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
        const sched = getClientScheduleStatus();
        const homeScheduleNotice = !sched.isWithinServiceHours
          ? `<div class="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-3 text-amber-950">
              <i data-lucide="moon" class="w-5 h-5 text-amber-700 shrink-0 mt-0.5"></i>
              <div class="text-xs sm:text-sm leading-relaxed">
                <strong class="font-extrabold text-amber-900">Laundry service has closed for today. Please come back in the morning.</strong>
                <div class="text-xs text-amber-800 mt-0.5">Daily service runs <strong>7:00 AM – 7:00 PM IST</strong> (deposit booking closes at <strong>6:15 PM IST</strong>). Current time: <strong>${esc(sched.istTimeLabel || '')}</strong>. You can still sign in or register below.</div>
              </div>
            </div>`
          : !sched.isBookingOpenToday
          ? `<div class="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-950">
              <i data-lucide="clock" class="w-5 h-5 text-red-700 shrink-0 mt-0.5"></i>
              <div class="text-xs sm:text-sm leading-relaxed">
                <strong class="font-extrabold text-red-900">Deposit booking has closed for today (6:15 PM IST cutoff).</strong>
                <div class="text-xs text-red-800 mt-0.5">No new deposit bookings can be placed after 6:15 PM IST. Bookings reopen tomorrow at <strong>7:00 AM IST</strong>.</div>
              </div>
            </div>`
          : '';

        const homeRefCode = String(state.registerForm?.referralCode || '').trim();
        const refBoardActive = state.config.referralProgramActive !== false;
        const lbData = state.referralLeaderboard || {};
        const topLeaders = Array.isArray(lbData.leaderboard) ? lbData.leaderboard.slice(0, 3) : [];
        const currentRound = Number(lbData.round || state.config.referralRound || 1);
        const homeRefNotice = homeRefCode
          ? `<div class="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-emerald-950 text-xs">
              <span><strong>🎁 Referral <span class="font-mono px-1.5 py-0.5 rounded bg-white border border-emerald-300">${esc(homeRefCode)}</span> applied!</strong> Register &amp; place 1st booking (1st cloth FREE on 2+) to credit your friend.</span>
              <button data-nav="register" class="btn-primary px-3.5 py-1.5 text-xs shrink-0 cursor-pointer">Register →</button>
            </div>`
          : '';

        const referralSectionHtml = refBoardActive
          ? `<!-- Compact Weekly Referral Leaderboard -->
            <section class="surface-card p-4 sm:p-5 bg-gradient-to-r from-[#fdf2ee] via-[#fffaf7] to-[#f4fbf6] border-[#f5d5c8] space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#f5d5c8] text-[#be4016] text-[11px] font-extrabold uppercase">
                    <i data-lucide="trophy" class="w-3 h-3"></i> Round #${currentRound}
                  </span>
                  <h2 class="text-base sm:text-lg font-extrabold text-zinc-900">Refer &amp; Win 1 Day FREE Laundry (₹0)</h2>
                </div>
                <div class="flex flex-wrap gap-2 shrink-0">
                  <button data-nav="leaderboard" class="btn-primary px-3.5 py-1.5 text-xs cursor-pointer">Leaderboard →</button>
                  <button data-nav="${state.user ? 'leaderboard' : 'register'}" class="btn-secondary px-3.5 py-1.5 text-xs cursor-pointer">${state.user ? 'My Link' : 'Join &amp; Share'}</button>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-700">
                <span><strong class="text-[#be4016]">#1:</strong> 1 Day FREE &bull; <strong>#2:</strong> 50% Off &bull; <strong>#3:</strong> 25% Off</span>
                <span><strong class="text-emerald-700">Friends:</strong> 1st cloth FREE (−₹10)</span>
                <span><strong class="text-zinc-900">Card Holders:</strong> Full ₹8/cloth payout</span>
                <span class="text-zinc-500">• Friend's 1st paid booking = +1 pt</span>
              </div>

              ${
                topLeaders.length > 0
                  ? `<div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      ${topLeaders
                        .map((r) => {
                          const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : '🥉';
                          return `<div class="px-3 py-2 rounded-xl bg-white border border-[#e6e4df] flex items-center justify-between gap-2 text-xs">
                            <span class="font-bold text-zinc-900 truncate">${medal} #${r.rank} ${esc(r.name)} <span class="font-normal text-zinc-500">(${esc(r.hostel)})</span></span>
                            <span class="font-extrabold text-[#be4016] tabular-nums shrink-0">${r.qualifiedCount} pt${r.qualifiedCount === 1 ? '' : 's'}</span>
                          </div>`;
                        })
                        .join('')}
                    </div>`
                  : ''
              }
            </section>`
          : '';

        return `
          <div class="fade-in space-y-7">
            ${homeScheduleNotice}
            ${homeRefNotice}
            <!-- Hero Section -->
            <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pt-1">
              <div class="lg:col-span-7 space-y-4">
                <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-xs font-bold">
                  <i data-lucide="shield-check" class="w-3.5 h-3.5"></i>
                  <span>Independent Student Utility • Not an LPU Official App</span>
                </div>

                <h1 class="text-3xl sm:text-[40px] font-extrabold text-zinc-900 leading-[1.1]">
                  Why keep your laundry card idle? Let it earn back for you.
                </h1>

                <p class="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-xl">
                  Book verified hostel Card Holders at <strong class="text-zinc-900">₹10/cloth</strong>, or earn <strong class="text-zinc-900">₹8/cloth</strong> sharing unused 9-cloth slots on your 2 deposit days.
                </p>

                <div class="px-4 py-3 rounded-2xl bg-gradient-to-r from-[#fdf2ee] via-[#fff7f4] to-[#f4fbf6] border border-[#f5d5c8] flex flex-wrap items-center justify-between gap-3 max-w-xl">
                  <p class="text-xs sm:text-sm font-bold text-zinc-900">
                    🎁 <span class="text-[#c84b20]">1st Cloth FREE (−₹10)</span> on your first booking (2+ clothes)!
                  </p>
                  <button data-open-welcome="1" class="btn-primary px-3.5 py-1.5 text-xs shrink-0 cursor-pointer">
                    View Offer
                  </button>
                </div>

                <div class="px-3.5 py-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-950">
                  <strong>Disclaimer:</strong> Independent student-run peer utility — <strong>NOT an official LPU app</strong>. Built strictly to share unused hostel laundry slots.
                </div>

                <div class="flex flex-wrap items-center gap-3 pt-0.5">
                  <button data-action="google-login" class="btn-primary px-5 py-2.5 text-sm flex items-center gap-2 cursor-pointer">
                    <i data-lucide="chrome" class="w-4 h-4"></i>
                    <span>Continue with Google</span>
                  </button>
                  <button data-nav="login" class="btn-secondary px-4 py-2.5 text-sm cursor-pointer">Sign In</button>
                  <button data-nav="register" class="px-3 py-2.5 text-sm font-semibold text-[#d94e1f] hover:underline cursor-pointer">Register →</button>
                </div>

                <div class="flex flex-wrap items-center gap-2.5 text-xs text-zinc-500">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full ${state.backendConnected ? 'bg-emerald-600' : 'bg-amber-500'}"></span>
                    ${state.backendConnected ? 'API Online' : 'Connecting...'}
                  </span>
                  <span>•</span>
                  <span>${esc(todayName)} (IST)</span>
                  <span>•</span>
                  <span>7:00 AM – 7:00 PM IST</span>
                  <span>•</span>
                  <span>${sched.isBookingOpenToday ? 'Booking until 6:15 PM' : '<strong class="text-red-700">Booking Closed (6:15 PM)</strong>'}</span>
                  <span>•</span>
                  <span>${cfStatus}</span>
                </div>
              </div>

              <!-- Interactive Split & 9-Slot Preview Card -->
              <div class="lg:col-span-5">
                <div class="surface-card p-5 space-y-4">
                  <div class="flex items-center justify-between">
                    <div>
                      <div class="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Transparent Split</div>
                      <h2 class="text-lg font-extrabold text-zinc-900 mt-0.5">Live Slot &amp; Fee Calculator</h2>
                    </div>
                    <span class="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold tabular-nums">₹10 / cloth</span>
                  </div>

                  <div>
                    <div class="flex items-center justify-between text-xs font-semibold text-zinc-700 mb-2">
                      <span>Select clothes to share</span>
                      <span class="tabular-nums text-zinc-900">${count} cloth${count > 1 ? 'es' : ''}</span>
                    </div>
                    <div class="grid grid-cols-6 gap-1.5">
                      ${[1, 2, 3, 4, 5, 6]
                        .map(
                          (n) => `<button type="button" data-home-sim="${n}" class="py-2 rounded-lg text-xs font-bold border tabular-nums cursor-pointer transition ${
                            count === n
                              ? 'bg-[#d94e1f] text-white border-[#d94e1f]'
                              : 'bg-[#f9f8f6] text-zinc-700 border-[#e6e4df] hover:bg-zinc-100'
                          }">${n}</button>`
                        )
                        .join('')}
                    </div>
                  </div>

                  <div class="p-4 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] space-y-1.5 text-sm tabular-nums">
                    <div class="flex justify-between text-xs">
                      <span class="text-zinc-500">Wash subtotal (${count} × ₹10)</span>
                      <span class="font-semibold text-zinc-800">₹${fmtInr(sim.baseAmount)}</span>
                    </div>
                    <div class="flex justify-between text-xs">
                      <span class="text-zinc-500">Gateway &amp; GST (${sim.rates.customerGatewayFeePercent}% + ${sim.rates.gstPercent}% GST)</span>
                      <span class="font-semibold text-zinc-800">+ ₹${fmtInr(sim.customerTotalFee)}</span>
                    </div>
                    <div class="flex justify-between pt-1 border-t border-[#e6e4df]">
                      <span class="text-zinc-700 font-semibold">Requester pays upfront</span>
                      <span class="font-extrabold text-zinc-900">₹${fmtInr(sim.totalAmount)}</span>
                    </div>
                    ${(() => {
                      const firstSim = calculateOrderPricing(count, { applyFirstOffer: true });
                      if (firstSim.freeClothes > 0) {
                        return `
                    <div class="flex justify-between items-center pt-1.5 mt-1 border-t border-dashed border-[#f5d5c8] text-xs">
                      <span class="font-bold text-[#be4016]">🎁 1st Booking Offer (1st cloth FREE)</span>
                      <span class="font-extrabold text-[#1f6a48]">₹${fmtInr(firstSim.totalAmount)} <span class="text-[11px] font-semibold text-[#be4016]">(−₹${fmtInr(firstSim.discountAmount)} wash)</span></span>
                    </div>`;
                      }
                      return `
                    <div class="pt-1.5 mt-1 border-t border-dashed border-[#f5d5c8] text-[11px] font-semibold text-[#be4016]">
                      🎁 Select 2+ clothes to preview your 1st-booking 1 Cloth FREE (−₹10) offer!
                    </div>`;
                    })()}
                    <div class="flex justify-between text-xs pt-1">
                      <span class="text-zinc-500">Card holder net payout (−${sim.rates.cardHolderFeePercent}% &amp; GST)</span>
                      <span class="font-bold text-emerald-700">₹${fmtInr(sim.cardHolderEarning)}</span>
                    </div>
                    <div class="flex justify-between text-xs">
                      <span class="text-zinc-500">Platform net fee (₹2/cloth)</span>
                      <span class="font-semibold text-zinc-700">₹${fmtInr(sim.platformFee)}</span>
                    </div>
                  </div>

                  <div>
                    <div class="flex items-center justify-between text-xs text-zinc-600 mb-2">
                      <span class="font-semibold">9-Cloth Daily Card Cap</span>
                      <span class="tabular-nums">${openSample} slot${openSample === 1 ? '' : 's'} open</span>
                    </div>
                    <div class="grid grid-cols-9 gap-1.5">
                      ${Array.from({ length: 9 }, (_, idx) => {
                        if (idx < ownSample) return `<div title="Holder own clothes" class="h-2.5 rounded-full bg-zinc-800"></div>`;
                        if (idx < ownSample + count) return `<div title="Your booking" class="h-2.5 rounded-full bg-[#d94e1f]"></div>`;
                        return `<div title="Open slot" class="h-2.5 rounded-full bg-emerald-500"></div>`;
                      }).join('')}
                    </div>
                    <div class="flex items-center gap-4 mt-2 text-[11px] text-zinc-500 tabular-nums">
                      <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-zinc-800"></span>Own (${ownSample})</span>
                      <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#d94e1f]"></span>Booked (${count})</span>
                      <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Open (${openSample})</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            ${referralSectionHtml}

            <!-- How It Works (Compact) -->
            <section class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div class="surface-card p-4 space-y-1">
                <h3 class="font-bold text-sm text-zinc-900">1. Hostel Isolated</h3>
                <p class="text-xs text-zinc-600">Only match &amp; book students in your own hostel block.</p>
              </div>
              <div class="surface-card p-4 space-y-1">
                <h3 class="font-bold text-sm text-zinc-900">2. Pay First (Cashfree)</h3>
                <p class="text-xs text-zinc-600">Auto-refunded if cancelled before deposit.</p>
              </div>
              <div class="surface-card p-4 space-y-1">
                <h3 class="font-bold text-sm text-zinc-900">3. Photo Proof &amp; 3-Day Clock</h3>
                <p class="text-xs text-zinc-600">Contacts unlock after payment; deposit &amp; return photos verified.</p>
              </div>
            </section>

            <!-- Products & Services (Pricing in INR) -->
            <section id="services" class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-lg font-extrabold text-zinc-900">Pricing in INR (₹10 / cloth + ${sim.rates.customerGatewayFeePercent}% fee &amp; ${sim.rates.gstPercent}% GST)</h2>
                <span class="px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">INR (₹)</span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
                <div class="surface-card p-4 flex items-center justify-between gap-2">
                  <div>
                    <div class="text-xs font-bold text-[#be4016]">Small (1–3 Clothes)</div>
                    <div class="text-[11px] text-zinc-500">Photo proof &amp; hostel lock</div>
                  </div>
                  <span class="text-base font-extrabold text-zinc-900">₹10–30</span>
                </div>

                <div class="surface-card p-4 flex items-center justify-between gap-2">
                  <div>
                    <div class="text-xs font-bold text-[#be4016]">Standard (4–6 Clothes)</div>
                    <div class="text-[11px] text-zinc-500">3-day return tracking</div>
                  </div>
                  <span class="text-base font-extrabold text-zinc-900">₹40–60</span>
                </div>

                <div class="surface-card p-4 flex items-center justify-between gap-2">
                  <div>
                    <div class="text-xs font-bold text-[#be4016]">Full Cap (7–9 Clothes)</div>
                    <div class="text-[11px] text-zinc-500">Max daily card capacity</div>
                  </div>
                  <span class="text-base font-extrabold text-zinc-900">₹70–90</span>
                </div>
              </div>
            </section>

            <!-- Campus Rules Strip -->
            <section class="grid grid-cols-2 md:grid-cols-4 gap-2.5 tabular-nums text-xs">
              <div class="surface-card px-3.5 py-3"><span class="text-zinc-500">Price:</span> <strong class="text-zinc-900">₹10 / cloth</strong></div>
              <div class="surface-card px-3.5 py-3"><span class="text-zinc-500">Daily Limit:</span> <strong class="text-zinc-900">9 clothes max</strong></div>
              <div class="surface-card px-3.5 py-3"><span class="text-zinc-500">Schedule:</span> <strong class="text-zinc-900">2 days/wk</strong></div>
              <div class="surface-card px-3.5 py-3"><span class="text-zinc-500">Return:</span> <strong class="text-zinc-900">3d + 2×2d</strong></div>
            </section>
          </div>
        `;
      }

export function renderLogin() {
  const mode = state.otp?.mode === 'otp' ? 'otp' : 'password';
  const otpCooldown = Number(state.otp?.cooldownSeconds || 0);
  const otpSending = Boolean(state.otp?.sending);
  const otpVerifying = Boolean(state.otp?.verifying);
  const otpSent = Boolean(state.otp?.codeSent);
  const otpEmail = esc(state.otp?.email || '');

  return `
    <div class="max-w-md mx-auto mt-4 surface-card p-7 fade-in">
      <div class="mb-5">
        <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#fdf2ee] text-[#be4016] text-xs font-bold mb-3">Lovely Professional University</div>
        <h1 class="text-2xl font-extrabold text-zinc-900">Sign in to LaundryShare</h1>
        <p class="text-sm text-zinc-500 mt-1">Sign in with Google, password, or a quick 6-digit email OTP.</p>
      </div>

      <button data-action="google-login" class="btn-secondary w-full py-2.5 px-4 text-sm flex items-center justify-center gap-2 cursor-pointer">
        <i data-lucide="chrome" class="w-4 h-4 text-[#d94e1f]"></i>
        <span>Continue with Google</span>
      </button>

      <div class="my-4 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#f4f3ef] border border-[#e6e4df] text-xs font-bold">
        <button type="button" data-login-mode="password" class="py-2 rounded-lg cursor-pointer transition ${
          mode === 'password' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-800'
        }">Email &amp; Password</button>
        <button type="button" data-login-mode="otp" class="py-2 rounded-lg cursor-pointer transition ${
          mode === 'otp' ? 'bg-white text-[#be4016] shadow-sm' : 'text-zinc-500 hover:text-zinc-800'
        }">Fast Email OTP</button>
      </div>

      ${
        mode === 'password'
          ? `<form id="loginForm" class="space-y-4">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Email Address</label>
                <input name="email" type="email" required placeholder="student@lpu.in" class="w-full px-3.5 py-2.5 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Password</label>
                <input name="password" type="password" required placeholder="Enter your password" class="w-full px-3.5 py-2.5 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <button type="submit" class="btn-primary w-full py-2.5 text-sm cursor-pointer">Sign In</button>
            </form>`
          : `<form id="otpLoginForm" class="space-y-4">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Registered Email Address</label>
                <div class="flex gap-2">
                  <input id="otpLoginEmail" name="email" type="email" required value="${otpEmail}" placeholder="student@lpu.in" class="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
                  <button
                    type="button"
                    data-action="send-login-otp"
                    ${otpSending || otpCooldown > 0 ? 'disabled' : ''}
                    class="btn-secondary px-3 py-2 text-xs font-bold shrink-0 cursor-pointer tabular-nums"
                  >
                    ${otpSending ? 'Sending...' : otpCooldown > 0 ? `Resend (${otpCooldown}s)` : (otpSent ? 'Resend OTP' : 'Send OTP')}
                  </button>
                </div>
                <p id="otpStatusLine" class="text-[11px] mt-1.5 ${otpSent ? 'text-emerald-700 font-semibold' : 'text-zinc-500'}">
                  ${esc(state.otp?.statusText || '1 verification code allowed per 60 seconds to prevent inbox spam.')}
                </p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1.5">6-Digit Email Code</label>
                <input name="code" type="text" inputmode="numeric" pattern="\\d{6}" maxlength="6" required placeholder="Enter 6-digit OTP" class="w-full px-3.5 py-2.5 rounded-xl border border-[#e6e4df] text-sm font-mono tracking-widest focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <button type="submit" ${otpVerifying ? 'disabled' : ''} class="btn-primary w-full py-2.5 text-sm cursor-pointer">
                ${otpVerifying ? 'Signing In...' : 'Verify OTP & Sign In'}
              </button>
            </form>`
      }

      <div class="mt-3 text-center">
        <button type="button" data-action="open-forgot-password" class="text-xs font-semibold text-zinc-600 hover:text-[#d94e1f] hover:underline cursor-pointer">
          Forgot or Reset Password?
        </button>
      </div>

      <p class="text-center text-xs text-zinc-500 mt-4">
        First time here?
        <button data-nav="register" class="text-[#d94e1f] font-semibold hover:underline cursor-pointer">Register with LPU ID</button>
      </p>
    </div>
  `;
}

export       function renderRegister() {
        const f = state.registerForm;
        return `
          <div class="max-w-xl mx-auto surface-card p-7 fade-in">
            <h2 class="text-xl font-extrabold text-zinc-900">LPU Student Registration</h2>
            <p class="text-sm text-zinc-500 mt-1 mb-4">Your student ID is verified by the admin. Hostel access is strictly isolated to your selected hostel.</p>

            ${
              !f.firebaseIdToken
                ? `<div class="mb-4 space-y-2.5">
                    <button type="button" data-action="google-login" class="btn-secondary w-full py-2.5 px-4 text-sm flex items-center justify-center gap-2 cursor-pointer">
                      <i data-lucide="chrome" class="w-4 h-4 text-[#d94e1f]"></i>
                      <span>Continue with Google (Auto-Fill Name &amp; Email)</span>
                    </button>
                    <div class="flex items-center gap-3 text-[11px] text-zinc-400">
                      <span class="flex-1 h-px bg-[#e6e4df]"></span>
                      <span>or fill details below</span>
                      <span class="flex-1 h-px bg-[#e6e4df]"></span>
                    </div>
                  </div>`
                : ''
            }

            <form id="registerForm" class="space-y-4">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Choose Role</label>
                <div class="grid grid-cols-2 gap-3">
                  <button type="button" data-reg-role="requester" class="p-3.5 rounded-xl border-2 text-left cursor-pointer transition ${
                    f.role === 'requester' ? 'border-[#d94e1f] bg-[#fdf2ee]' : 'border-[#e6e4df] bg-white'
                  }">
                    <div class="font-bold text-sm text-zinc-900">Requester</div>
                    <div class="text-xs text-zinc-500 mt-0.5">Pay ₹10/cloth upfront via Cashfree</div>
                  </button>
                  <button type="button" data-reg-role="cardHolder" class="p-3.5 rounded-xl border-2 text-left cursor-pointer transition ${
                    f.role === 'cardHolder' ? 'border-[#d94e1f] bg-[#fdf2ee]' : 'border-[#e6e4df] bg-white'
                  }">
                    <div class="font-bold text-sm text-zinc-900">Card Holder</div>
                    <div class="text-xs text-zinc-500 mt-0.5">Earn ₹8/cloth on 2 fixed deposit days</div>
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Full Name</label>
                  <input name="name" required value="${esc(f.name)}" placeholder="Student Name" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Email</label>
                  <input name="email" type="email" required value="${esc(f.email)}" ${f.firebaseIdToken ? 'readonly' : ''} placeholder="student@lpu.in" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm ${f.firebaseIdToken ? 'bg-zinc-50 text-zinc-600' : ''}"/>
                </div>
              </div>

              ${
                f.firebaseIdToken
                  ? `<div class="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">Google account linked (${esc(f.email)})${f.referralCode ? ` &bull; Referral code <span class="font-mono font-bold">${esc(f.referralCode)}</span> applied` : ''}. Set your mandatory password &amp; complete student details below.</div>`
                  : ''
              }
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Password * (mandatory, min 6 chars — never skip)</label>
                <input name="password" type="password" minlength="6" required value="${esc(f.password)}" placeholder="Create password" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Registration Number (Unique)</label>
                  <input name="registrationNumber" required minlength="4" maxlength="20" value="${esc(f.registrationNumber)}" placeholder="12214567" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">10-Digit Mobile Number (Unique)</label>
                  <input name="mobileNumber" type="tel" required minlength="10" maxlength="15" value="${esc(f.mobileNumber)}" placeholder="9876543210" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Hostel</label>
                  <select name="hostel" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                    ${getHostels().map((h) => `<option value="${esc(h)}" ${String(f.hostel || '').toLowerCase() === String(h).toLowerCase() ? 'selected' : ''}>${esc(h)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Room Number</label>
                  <input name="roomNumber" required value="${esc(f.roomNumber)}" placeholder="B-412" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                </div>
              </div>

              ${
                f.role === 'cardHolder'
                  ? `
                <div class="p-4 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] space-y-3">
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Laundry Card Number</label>
                      <input name="laundryCardNumber" required value="${esc(f.laundryCardNumber)}" placeholder="LPU-LC-12345" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Payout UPI ID (₹8/cloth earnings)</label>
                      <input name="upiId" required value="${esc(f.upiId)}" placeholder="student@okicici" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                    </div>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Pick Exactly 2 Deposit Days (${f.depositDays.length}/2 — permanently locked once registered)</label>
                    <div class="flex flex-wrap gap-1.5">
                      ${VALID_DAYS.map((day) => {
                        const sel = f.depositDays.includes(day);
                        return `<button type="button" data-reg-day="${day}" class="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                          sel ? 'bg-[#d94e1f] text-white border-[#d94e1f]' : 'bg-white text-zinc-700 border-[#e6e4df]'
                        }">${day.slice(0, 3)}</button>`;
                      }).join('')}
                    </div>
                  </div>
                </div>
              `
                  : ''
              }

              ${renderSelfieCaptureWidget({ target: 'register', photo: f.idCardPhoto })}

              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">
                  ${f.referralCodeLocked && f.referralCode ? 'Referral Code (Locked from Referral Link)' : "Referral Code (Optional — from a friend's sharing link)"}
                </label>
                <input
                  name="referralCode"
                  value="${esc(f.referralCode || '')}"
                  ${f.referralCodeLocked && f.referralCode ? 'readonly tabindex="-1" aria-readonly="true"' : ''}
                  placeholder="e.g. LS7A9K2M (optional)"
                  class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm font-mono uppercase ${
                    f.referralCodeLocked && f.referralCode
                      ? 'bg-zinc-100 text-zinc-700 cursor-not-allowed focus:outline-none'
                      : 'bg-white'
                  }"
                />
                ${
                  f.referralCode
                    ? `<p class="text-[11px] text-emerald-700 font-semibold mt-1">${
                        f.referralCodeLocked
                          ? f.role === 'cardHolder'
                            ? '🔒 Referral code locked! Upload your first open slots on a deposit day to credit your friend on the leaderboard.'
                            : '🔒 Referral code locked from sharing link! Place your 1st booking after registering to credit your friend on the leaderboard.'
                          : f.role === 'cardHolder'
                          ? 'Referral code applied! Upload your first open slots on a deposit day to credit your friend on the leaderboard.'
                          : 'Referral code applied! Place your 1st booking after registering to credit your friend on the leaderboard.'
                      }</p>`
                    : ''
                }
              </div>

              <button type="submit" class="btn-primary w-full py-2.5 text-sm cursor-pointer">Submit Registration</button>
            </form>
          </div>
        `;
      }


export       function renderServiceStopped() {
        const sched = getClientScheduleStatus();
        const isAdminStopped = state.config.serviceActive === false;
        const closedForNight = !isAdminStopped && !sched.isWithinServiceHours;
        const badgeText = closedForNight ? 'Closed for Today (7:00 PM – 7:00 AM IST)' : 'Service Paused';
        const headingText = closedForNight
          ? 'Laundry service has closed for today. Please come back in the morning.'
          : esc(state.config.serviceMessage || 'Service has stopped. Will come back soon.');
        const subText = closedForNight
          ? `Daily student service operates between <strong>7:00 AM – 7:00 PM IST</strong> (deposit bookings close at <strong>6:15 PM IST</strong>). Current IST time: <strong>${esc(sched.istTimeLabel || '')}</strong>.`
          : 'LaundryShare bookings and registrations are temporarily paused by Admin. Approved accounts and history remain safely stored.';

        return `
          <div class="max-w-lg mx-auto mt-10 surface-card p-8 text-center space-y-4 fade-in">
            <div class="w-12 h-12 rounded-2xl ${closedForNight ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-red-50 border-red-200 text-red-700'} border flex items-center justify-center mx-auto">
              <i data-lucide="${closedForNight ? 'moon' : 'pause-circle'}" class="w-6 h-6"></i>
            </div>
            <div class="inline-flex items-center px-3 py-1 rounded-full ${closedForNight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-red-50 border-red-200 text-red-800'} border text-xs font-bold">
              ${badgeText}
            </div>
            <h1 class="text-2xl font-extrabold text-zinc-900">${headingText}</h1>
            <p class="text-sm text-zinc-500 leading-relaxed">${subText}</p>
          </div>
        `;
      }


export function openForgotPasswordModal() {
  const otpCooldown = Number(state.otp?.cooldownSeconds || 0);
  const otpSending = Boolean(state.otp?.sending);
  const otpEmail = esc(state.otp?.email || '');
  const method = state.otp?.resetMethod === 'google' ? 'google' : 'otp';
  openModal(`
    <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-lg font-extrabold text-zinc-900">Reset Password</h3>
          <p class="text-xs text-zinc-500 mt-1">Verify via fast 6-digit Email OTP (1 code/min) or Google Account.</p>
        </div>
        <button type="button" data-close-modal class="text-zinc-400 hover:text-zinc-700 text-lg leading-none cursor-pointer">&times;</button>
      </div>

      <div class="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#f4f3ef] border border-[#e6e4df] text-xs font-bold">
        <button type="button" data-reset-method="otp" class="py-1.5 rounded-lg cursor-pointer ${method === 'otp' ? 'bg-white text-[#be4016] shadow-sm' : 'text-zinc-500'}">Email OTP</button>
        <button type="button" data-reset-method="google" class="py-1.5 rounded-lg cursor-pointer ${method === 'google' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'}">Google Sign-In</button>
      </div>

      ${
        method === 'otp'
          ? `<form id="forgotOtpPasswordForm" class="mt-4 space-y-3">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Registered Email</label>
                <div class="flex gap-2">
                  <input id="otpResetEmail" name="email" type="email" required value="${otpEmail}" placeholder="student@lpu.in" class="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
                  <button
                    type="button"
                    data-action="send-reset-otp"
                    ${otpSending || otpCooldown > 0 ? 'disabled' : ''}
                    class="btn-secondary px-3 py-2 text-xs font-bold shrink-0 cursor-pointer tabular-nums"
                  >
                    ${otpSending ? 'Sending...' : otpCooldown > 0 ? `${otpCooldown}s` : 'Send OTP'}
                  </button>
                </div>
                ${state.otp?.statusText ? `<p class="text-[11px] text-emerald-700 font-semibold mt-1">${esc(state.otp.statusText)}</p>` : ''}
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">6-Digit OTP Code</label>
                <input name="code" type="text" inputmode="numeric" pattern="\\d{6}" maxlength="6" required placeholder="123456" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm font-mono tracking-widest focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">New Password (min 6 characters)</label>
                <input name="newPassword" type="password" minlength="6" required placeholder="Create new password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Confirm New Password</label>
                <input name="confirmPassword" type="password" minlength="6" required placeholder="Re-enter password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <button type="submit" class="btn-primary w-full py-2.5 text-sm cursor-pointer">Verify OTP &amp; Save Password</button>
            </form>`
          : `<form id="forgotPasswordForm" class="mt-4 space-y-3">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">New Password (min 6 characters)</label>
                <input name="newPassword" type="password" minlength="6" required placeholder="Create new password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Confirm New Password</label>
                <input name="confirmPassword" type="password" minlength="6" required placeholder="Re-enter password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"/>
              </div>
              <button type="submit" class="btn-primary w-full py-2.5 text-sm flex items-center justify-center gap-2 cursor-pointer">
                <i data-lucide="chrome" class="w-4 h-4"></i>
                <span>Verify Google Account &amp; Save Password</span>
              </button>
            </form>`
      }
    </div>
  `);
  if (window.lucide) window.lucide.createIcons();
}

      function renderPolicyShell(title, subtitle, bodyHtml) {
        const backTarget = state.user ? defaultViewForUser(state.user) : 'home';
        const backHref = backTarget === 'admin' ? '/admin' : backTarget === 'home' ? '/' : '/dashboard';
        const backLabel = state.user ? 'Back to Dashboard' : 'Back to LaundryShare Home';
        return `
          <div class="max-w-4xl mx-auto px-4 py-8 space-y-6">
            <div class="flex items-center justify-between gap-4">
              <a href="${backHref}" data-nav="${backTarget}" class="inline-flex items-center gap-2 text-xs font-semibold text-[#1c1b18] hover:text-[#d94e1f] transition-colors cursor-pointer">
                <i data-lucide="arrow-left" class="w-4 h-4"></i> ${backLabel}
              </a>
              <div class="flex flex-wrap items-center gap-3 text-xs font-medium text-zinc-600">
                <a href="/contact" data-nav="contact" class="hover:text-[#d94e1f]">Contact Us</a>
                <span>•</span>
                <a href="/terms" data-nav="terms" class="hover:text-[#d94e1f]">Terms &amp; Conditions</a>
                <span>•</span>
                <a href="/refunds" data-nav="refunds" class="hover:text-[#d94e1f]">Refunds &amp; Cancellations</a>
                <span>•</span>
                <a href="/privacy" data-nav="privacy" class="hover:text-[#d94e1f]">Privacy Policy</a>
              </div>
            </div>

            <div class="surface-card p-6 sm:p-8 bg-white border border-zinc-200/80 rounded-2xl shadow-sm space-y-6">
              <div class="border-b border-zinc-100 pb-5">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#f9f8f6] text-[#d94e1f] border border-[#d94e1f]/20 mb-3">
                  Independent Student Utility Policy (Not an LPU Official App)
                </span>
                <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[#1c1b18]">${title}</h1>
                <p class="text-sm text-zinc-500 mt-1.5">${subtitle}</p>
              </div>
              <div class="space-y-5 text-sm leading-relaxed text-zinc-700">
                ${bodyHtml}
              </div>
            </div>
          </div>
        `;
      }

      function renderContactPage() {
        const u = state.user;
        const preName = u?.name || '';
        const preEmail = u?.email || '';
        const preHostel = u?.hostel || '';
        const preReg = u?.registrationNumber || '';
        const submitted = state.publicQuerySuccess || null;
        const cats = [
          'General / Contact Query',
          'Payment / Refund',
          'Payout / UPI Settlement',
          'Referral & Leaderboard Reward',
          'Laundry Quality / Damage',
          'Slot / Delay Issue',
          'Account / Role / Hostel',
          'Login / Verification / Selfie Help',
          'Other',
        ];
        const preCat = state.queryDraft?.category || 'General / Contact Query';
        const preSubj = state.queryDraft?.subject || '';

        return renderPolicyShell(
          'Contact &amp; Support Queries',
          'Submit Any Query Directly to the LaundryShare Tickets System',
          `
            <div class="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 leading-relaxed">
              <strong>Independent Platform Notice:</strong> LaundryShare is <strong>not an official LPU application</strong> or operated by Lovely Professional University. It is built solely by students to help peers who do not use all their laundry card services share spare slots with fellow students and earn INR payouts.
            </div>

            <!-- Submit Any Query Into Tickets System -->
            <div class="surface-card p-5 space-y-3 border-[#f5d5c8] bg-gradient-to-br from-[#fffaf7] to-white">
              <div>
                <h2 class="text-base font-extrabold text-zinc-900">Submit a Query / Support Ticket</h2>
                <p class="text-xs text-zinc-500 mt-0.5">All payment, referral reward, payout, login, account, or general queries go directly into Admin&apos;s Tickets inbox with email updates.</p>
              </div>
              ${
                submitted
                  ? `<div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                      <div class="font-bold">✅ Query added to the Tickets system!</div>
                      <div>Subject: <strong>${esc(submitted.subject)}</strong> (${esc(submitted.category)}) &bull; Status: <strong class="uppercase">${esc(submitted.status || 'open')}</strong></div>
                      <div>Ticket ID: <span class="font-mono">${esc(submitted._id || '')}</span></div>
                    </div>`
                  : ''
              }
              <form id="publicQueryForm" class="space-y-3">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">Your Name *</label>
                    <input name="name" required value="${esc(preName)}" ${u ? 'readonly' : ''} placeholder="Student Name" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm ${u ? 'bg-zinc-50 text-zinc-600' : 'bg-white'}"/>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">Email Address *</label>
                    <input name="email" type="email" required value="${esc(preEmail)}" ${u ? 'readonly' : ''} placeholder="student@lpu.in" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm ${u ? 'bg-zinc-50 text-zinc-600' : 'bg-white'}"/>
                  </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">Query Category *</label>
                    <select name="category" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                      ${cats.map((c) => `<option value="${esc(c)}" ${preCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">Hostel (optional)</label>
                    <input name="hostel" value="${esc(preHostel)}" placeholder="e.g. BH-1" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-zinc-700 mb-1">Reg No (optional)</label>
                    <input name="registrationNumber" value="${esc(preReg)}" placeholder="e.g. 12214567" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Subject *</label>
                  <input name="subject" required minlength="3" maxlength="140" value="${esc(preSubj)}" placeholder="Brief summary of your query" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Query Details *</label>
                  <textarea name="description" rows="3" required minlength="5" maxlength="2000" placeholder="Include Order ID, referral details, or hostel/account info if relevant..." class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"></textarea>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span class="text-[11px] text-zinc-500">Tracked directly in Admin Tickets (${u ? 'also visible in your Dashboard' : 'replies emailed to you'}).</span>
                  <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Submit Query to Tickets</button>
                </div>
              </form>
            </div>

            <div class="grid sm:grid-cols-2 gap-4">
              <div class="p-4 rounded-xl bg-[#f9f8f6] border border-zinc-200/70 space-y-1.5">
                <div class="text-xs font-semibold uppercase tracking-wider text-zinc-500">Platform &amp; Purpose</div>
                <div class="font-semibold text-[#1c1b18]">LaundryShare (Student Peer Laundry Sharing)</div>
                <p class="text-xs text-zinc-600">Peer-to-peer hostel washing slot &amp; card sharing utility built strictly so students with unused card capacity can help fellow hostel residents and earn.</p>
              </div>
              <div class="p-4 rounded-xl bg-[#f9f8f6] border border-zinc-200/70 space-y-1.5">
                <div class="text-xs font-semibold uppercase tracking-wider text-zinc-500">Support Email &amp; Response Time</div>
                <div class="font-semibold text-[#1c1b18]">
                  <a href="mailto:laundryshareservice@gmail.com" class="text-[#d94e1f] hover:underline">laundryshareservice@gmail.com</a>
                </div>
                <p class="text-xs text-zinc-600">Support Hours: Monday to Sunday, 08:00 AM – 09:00 PM IST. Queries submitted above or from your dashboard are answered within 24 hours.</p>
              </div>
            </div>

            <div class="p-4 rounded-xl bg-[#f9f8f6] border border-zinc-200/70 space-y-1.5">
              <div class="text-xs font-semibold uppercase tracking-wider text-zinc-500">Service Area</div>
              <div class="font-semibold text-[#1c1b18]">Phagwara Student Hostel Blocks (BH-1 to BH-8, GH-1 to GH-6, Apartments)</div>
              <p class="text-xs text-zinc-600">Jalandhar - Delhi G.T. Road, Phagwara, Punjab 144411, India</p>
            </div>
          `
        );
      }

      function renderTermsPage() {
        const rates = getFeeRates();
        return renderPolicyShell(
          'Terms &amp; Conditions',
          'Service Rules, INR Pricing Structure & Eligibility for LaundryShare',
          `
            <div class="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 leading-relaxed">
              <strong>Non-Affiliation Disclaimer:</strong> LaundryShare is an independent student utility and is <strong>NOT an official LPU app</strong> or affiliated with Lovely Professional University in any capacity. It operates purely to help students who are not fully utilizing their laundry quota assist classmates and earn INR 8/cloth (before gateway/order fees &amp; GST).
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">1. Scope of Service &amp; Products Offered (Pricing in INR)</h2>
              <p>LaundryShare facilitates peer laundry slot sharing between verified hostel students ("Requesters") and verified hostel residents holding an active laundry card ("Card Holders").</p>
              <div class="overflow-x-auto rounded-xl border border-zinc-200 mt-2">
                <table class="w-full text-left text-xs">
                  <thead class="bg-[#f9f8f6] text-zinc-600 border-b border-zinc-200">
                    <tr>
                      <th class="py-2.5 px-3 font-semibold">Service Tier</th>
                      <th class="py-2.5 px-3 font-semibold">Cloth Limit</th>
                      <th class="py-2.5 px-3 font-semibold">Base Price (INR)</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-zinc-100">
                    <tr>
                      <td class="py-2.5 px-3 font-medium text-[#1c1b18]">Per-Cloth Standard Wash</td>
                      <td class="py-2.5 px-3">1 cloth (Max 9 clothes / day)</td>
                      <td class="py-2.5 px-3 font-semibold text-[#d94e1f]">INR 10.00 (₹10 / cloth)</td>
                    </tr>
                    <tr>
                      <td class="py-2.5 px-3 font-medium text-[#1c1b18]">Light Wash Pack</td>
                      <td class="py-2.5 px-3">1 – 3 clothes</td>
                      <td class="py-2.5 px-3 font-semibold text-[#1c1b18]">INR 10 – INR 30</td>
                    </tr>
                    <tr>
                      <td class="py-2.5 px-3 font-medium text-[#1c1b18]">Standard Wash Pack</td>
                      <td class="py-2.5 px-3">4 – 6 clothes</td>
                      <td class="py-2.5 px-3 font-semibold text-[#1c1b18]">INR 40 – INR 60</td>
                    </tr>
                    <tr>
                      <td class="py-2.5 px-3 font-medium text-[#1c1b18]">Full Load Wash Pack</td>
                      <td class="py-2.5 px-3">7 – 9 clothes (Daily Cap)</td>
                      <td class="py-2.5 px-3 font-semibold text-[#1c1b18]">INR 70 – INR 90</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="text-xs text-zinc-500 mt-1">Fee split per cloth: INR 8.00 Card Holder base payout (less ${rates.cardHolderFeePercent}% settlement/order fee + ${rates.gstPercent}% GST) + INR 2.00 Platform Commission. A ${rates.customerGatewayFeePercent}% payment gateway fee + ${rates.gstPercent}% GST on fees is added transparently at checkout. All prices are strictly in Indian Rupees (INR).</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">2. Hostel Isolation &amp; Verification</h2>
              <p>Only verified students residing in the exact same hostel block may transact with one another. Cross-hostel bookings are strictly prohibited. Accounts require live front-camera selfie verification, a mandatory login password, a valid UPI ID for Card Holders, and annual academic updates when hostel room or laundry card numbers change.</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">3. Payments &amp; Identity Disclosure</h2>
              <p>All payments are processed securely online in INR via Cashfree Payments (UPI, Cards, Netbanking). Card Holder and Requester contact details (name, room number, phone) remain completely hidden until payment is confirmed and verified by the server &amp; gateway.</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">4. Governing Law &amp; Support</h2>
              <p>These terms are governed by the laws of India with jurisdiction in Phagwara / Kapurthala, Punjab. For questions or support, email <a href="mailto:laundryshareservice@gmail.com" class="text-[#d94e1f] hover:underline">laundryshareservice@gmail.com</a> or raise a Support Ticket from your dashboard.</p>
            </div>
          `
        );
      }

      function renderRefundsPage() {
        return renderPolicyShell(
          'Refunds &amp; Cancellations Policy',
          'Transparent INR Refund Rules, Pre-Deposit Guarantee & Processing Timeline',
          `
            <div class="p-4 rounded-xl bg-[#f9f8f6] border border-[#d94e1f]/20">
              <div class="font-semibold text-[#1c1b18]">100% Pre-Deposit Refund Guarantee</div>
              <p class="text-xs text-zinc-600 mt-1">If a paid laundry booking is cancelled before clothes are deposited / washing begins, or if the Card Holder cannot fulfill the slot, the full amount paid (in INR) is eligible for a 100% refund.</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">1. Cancellation Eligibility</h2>
              <ul class="list-disc pl-5 space-y-1">
                <li><strong>Before Cloth Deposit / Wash Start:</strong> Requesters may cancel anytime prior to physical handoff of clothes for a <strong>100% refund</strong> of the total INR order value.</li>
                <li><strong>Slot Unavailability / Card Holder Cancellation:</strong> If the assigned Card Holder cancels or fails to complete the wash slot before deposit, an automatic <strong>100% refund</strong> is triggered.</li>
                <li><strong>After Wash Starts:</strong> Once clothes have been deposited and the washing cycle has commenced using the Card Holder's laundry quota, cancellations are not permitted unless verified service failure occurs.</li>
              </ul>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">2. Refund Processing Timeline</h2>
              <p>Approved refunds are initiated via Cashfree Payments back to your original payment method (UPI, bank account, or card) within <strong>5–7 business days</strong>. You will receive confirmation once processed.</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">3. Failed or Duplicate Transactions</h2>
              <p>If your account is debited for a failed or duplicate Cashfree transaction, the gateway automatically reverses the amount within <strong>5–7 business days</strong>. For manual verification, email <a href="mailto:laundryshareservice@gmail.com" class="text-[#d94e1f] hover:underline">laundryshareservice@gmail.com</a> with your Cashfree Order ID or raise a <strong>Payment / Refund</strong> Support Ticket from your dashboard.</p>
            </div>
          `
        );
      }

      function renderPrivacyPage() {
        return renderPolicyShell(
          'Privacy Policy',
          'How LaundryShare Protects Student Identity, Hostel Details & Payment Data',
          `
            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">1. Information We Collect</h2>
              <p>To keep peer laundry sharing safe and hostel-restricted, we collect your name, email, phone number, hostel block, room number, laundry card reference (for Card Holders), UPI ID (mandatory for Card Holder payouts), and a live front-camera selfie for verification.</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">2. Pre-Payment Identity Anonymization</h2>
              <p>Your personal details, email, registration number, phone number, and exact hostel room number are <strong>never exposed publicly or leaked to other users</strong>. Counterparty contact and room details unlock strictly for the matched participant only after server-verified Cashfree payment.</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">3. Payment Security &amp; Data Protection</h2>
              <p>All online payments are handled via Cashfree Payments over encrypted HTTPS connections. LaundryShare does not store card numbers, CVVs, or UPI PINs on its servers. Student verification selfies are accessible exclusively to the platform Administrator for verification and compliance.</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">4. Data Retention &amp; Removal</h2>
              <p>Approved accounts remain active across academic sessions unless revoked by the Administrator or updated by the student during annual hostel transitions. To request data updates or account deletion, email <a href="mailto:laundryshareservice@gmail.com" class="text-[#d94e1f] hover:underline">laundryshareservice@gmail.com</a> or raise an Account Support Ticket from your dashboard.</p>
            </div>
          `
        );
      }

      function renderNotFoundPage() {
        return `
          <div class="max-w-lg mx-auto mt-10 surface-card p-8 text-center space-y-4 fade-in">
            <div class="inline-flex items-center px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-700 text-xs font-bold">
              404 — Route Not Found
            </div>
            <h1 class="text-2xl font-extrabold text-zinc-900">Page Not Found</h1>
            <p class="text-sm text-zinc-500">The URL path you entered does not exist on LaundryShare.</p>
            <button data-nav="${state.user ? defaultViewForUser(state.user) : 'home'}" class="btn-primary px-5 py-2.5 text-sm cursor-pointer">
              ${state.user ? 'Go to My Dashboard' : 'Go to Home Page'}
            </button>
          </div>
        `;
      }

      function renderLeaderboardPage() {
        const user = state.user;
        const data = state.referralLeaderboard || {};
        const active = data.active !== undefined ? Boolean(data.active) : state.config.referralProgramActive !== false;
        const round = Number(data.round || state.config.referralRound || 1);
        const rows = Array.isArray(data.leaderboard) ? data.leaderboard : [];
        const winners = Array.isArray(data.winners) ? data.winners : [];
        const me = data.me || state.myReferralStats || null;
        const myCode = me?.referralCode || user?.referralCode || '';
        const myLink = getReferralShareUrl(myCode);
        const freeCredits = Number(me?.freeLaundryDayCredits ?? user?.freeLaundryDayCredits ?? 0);
        const d50Credits = Number(me?.referralDiscount50Credits ?? user?.referralDiscount50Credits ?? 0);
        const d25Credits = Number(me?.referralDiscount25Credits ?? user?.referralDiscount25Credits ?? 0);
        const rewardBadges = [];
        if (freeCredits > 0) rewardBadges.push(`${freeCredits}× 1 Day FREE (₹0)`);
        if (d50Credits > 0) rewardBadges.push(`${d50Credits}× 50% Off`);
        if (d25Credits > 0) rewardBadges.push(`${d25Credits}× 25% Off`);
        const backTarget = user ? defaultViewForUser(user) : 'home';

        if (!active && !user?.isAdmin) {
          return `
            <div class="max-w-2xl mx-auto mt-6 space-y-6 fade-in">
              <div class="surface-card p-8 text-center space-y-4">
                <div class="w-12 h-12 rounded-2xl bg-zinc-100 border border-zinc-200 text-zinc-700 flex items-center justify-center mx-auto">
                  <i data-lucide="trophy" class="w-6 h-6"></i>
                </div>
                <div class="inline-flex items-center px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-700 text-xs font-bold">
                  Referral Competition Paused
                </div>
                <h1 class="text-2xl font-extrabold text-zinc-900">Weekly Referral Leaderboard Is Currently Off</h1>
                <p class="text-sm text-zinc-500">Admin has temporarily paused the referral competition interface. Any already-earned referral passes remain safely in your account.</p>
                <div class="flex flex-wrap justify-center gap-2 pt-2">
                  ${rewardBadges.length > 0 && user ? `<button data-nav="search" class="btn-primary px-4 py-2.5 text-xs cursor-pointer">Use Reward Pass (${rewardBadges.join(', ')})</button>` : ''}
                  <button data-nav="${backTarget}" class="btn-secondary px-4 py-2.5 text-xs cursor-pointer">${user ? 'Back to Dashboard' : 'Back to Home'}</button>
                </div>
              </div>
            </div>
          `;
        }

        return `
          <div class="max-w-4xl mx-auto space-y-4 fade-in">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2.5">
                <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-[11px] font-extrabold">
                  <i data-lucide="trophy" class="w-3 h-3"></i> Round #${round} &bull; ${active ? 'LIVE' : 'PAUSED'}
                </span>
                <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">Referral Leaderboard</h1>
              </div>
              <button data-nav="${backTarget}" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">← ${user ? 'Dashboard' : 'Home'}</button>
            </div>

            ${
              rewardBadges.length > 0 && user
                ? `<div class="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-zinc-900">
                    <span>🏆 <strong class="text-emerald-800">Active Referral Reward(s): ${rewardBadges.join(' • ')}</strong> — Book 1–9 clothes in ${esc(user.hostel)}!</span>
                    <button data-nav="search" class="btn-primary px-3.5 py-1.5 text-xs cursor-pointer">Claim Now →</button>
                  </div>`
                : ''
            }

            <!-- Personal Referral Sharing Card (Compact) -->
            <div class="surface-card p-4 bg-gradient-to-r from-[#fdf2ee] via-[#fffaf7] to-[#f4fbf6] border-[#f5d5c8] space-y-2.5">
              ${
                user && !user.isAdmin
                  ? `<div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-extrabold text-zinc-900">Your Referral Link (1st booking = +1 pt)</span>
                      <div class="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                        <span class="px-2 py-0.5 rounded bg-white border border-[#e6e4df] font-bold text-zinc-900">Rank: ${me?.rank ? `#${me.rank}` : '—'}</span>
                        <span class="px-2 py-0.5 rounded bg-white border border-[#f5d5c8] font-bold text-[#be4016]">${me?.qualifiedCount ?? 0} Qualified</span>
                        <span class="px-2 py-0.5 rounded bg-white border border-[#e6e4df] font-semibold text-zinc-700">${me?.pendingCount ?? 0} Pending</span>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      <input type="text" readonly value="${esc(myLink || 'Generating link...')}" class="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-[#e6e4df] bg-white text-xs font-mono text-zinc-800 select-all"/>
                      <button type="button" data-action="copy-referral-link" data-ref-code="${esc(myCode)}" class="btn-primary px-3.5 py-1.5 text-xs cursor-pointer">Copy Link</button>
                      <button type="button" data-action="share-referral-whatsapp" data-ref-code="${esc(myCode)}" class="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer">WhatsApp</button>
                      <button type="button" data-nav="promote" class="btn-secondary px-3.5 py-1.5 text-xs cursor-pointer">QR Poster &amp; Promo</button>
                    </div>
                    ${
                      me?.referredByName || me?.pendingReferrals?.length || me?.qualifiedReferrals?.length
                        ? `<div class="text-[11px] text-zinc-600 flex flex-wrap gap-x-4 gap-y-1">
                            ${me?.referredByName ? `<span>Invited by: <strong class="text-zinc-900">${esc(me.referredByName)}</strong></span>` : ''}
                            ${me?.qualifiedReferrals?.length ? `<span>Qualified: <strong class="text-emerald-800">${me.qualifiedReferrals.map((r) => esc(r.name)).join(', ')}</strong></span>` : ''}
                            ${me?.pendingReferrals?.length ? `<span>Pending: <strong class="text-amber-800">${me.pendingReferrals.map((r) => esc(r.name)).join(', ')}</strong></span>` : ''}
                          </div>`
                        : ''
                    }`
                  : `<div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span><strong class="text-zinc-900">${user?.isAdmin ? 'Admin Referral Controls' : 'Get your personal link:'}</strong> ${user?.isAdmin ? 'Manage rounds &amp; winners in Admin.' : 'Sign in or register to share &amp; win 1 Day FREE!'}</span>
                      <div class="flex gap-2">
                        <button data-nav="promote" class="btn-secondary px-3.5 py-1.5 text-xs cursor-pointer">QR Poster &amp; Promo</button>
                        ${
                          user?.isAdmin
                            ? `<button data-nav="admin" class="btn-primary px-3.5 py-1.5 text-xs cursor-pointer">Admin Controls</button>`
                            : `<button data-nav="register" class="btn-primary px-3.5 py-1.5 text-xs cursor-pointer">Register</button>
                               <button data-nav="login" class="btn-secondary px-3.5 py-1.5 text-xs cursor-pointer">Sign In</button>`
                        }
                      </div>
                    </div>`
              }
            </div>

            <!-- Live Standings: 2 - 1 - 3 Stepped Podium + Remaining (#4+) Below -->
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-extrabold text-zinc-900">Live Standings — Round #${round}</h2>
                <span class="px-2.5 py-0.5 rounded-full bg-white border border-[#e6e4df] text-[11px] font-bold text-zinc-800 tabular-nums">
                  ${Number(data.totalQualifiedThisRound || 0)} qualified
                </span>
              </div>

              ${(() => {
                const first = rows[0] || null;
                const second = rows[1] || null;
                const third = rows[2] || null;
                const rest = rows.slice(3);

                const podiumStep = ({ entry, rankNum, medal, prizeLabel, blockHeightClass, blockStyleClass, isLeader = false }) => {
                  const hasEntry = Boolean(entry);
                  const ptsText = hasEntry ? `${entry.qualifiedCount} pt${entry.qualifiedCount === 1 ? '' : 's'}` : '0 pts';
                  const pendText = hasEntry && entry.pendingCount > 0 ? ` (${entry.pendingCount} pend)` : '';
                  return `
                    <div class="flex flex-col items-center justify-end min-w-0">
                      <!-- Student Info Above Step -->
                      <div class="w-full text-center px-1.5 pb-2 space-y-0.5 min-w-0">
                        <div class="text-lg sm:text-xl leading-none">${medal}</div>
                        <div class="font-extrabold text-xs sm:text-sm ${hasEntry ? 'text-zinc-900' : 'text-zinc-400'} truncate">
                          ${hasEntry ? esc(entry.name) : 'Empty'}
                        </div>
                        <div class="text-[10px] sm:text-[11px] text-zinc-500 truncate">
                          ${hasEntry ? `${esc(entry.hostel)}${entry.isYou ? ' • YOU' : ''}` : `Rank #${rankNum}`}
                        </div>
                        <div class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold tabular-nums ${
                          isLeader && hasEntry
                            ? 'bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016]'
                            : 'bg-white border border-[#e6e4df] text-zinc-700'
                        }">
                          ${ptsText}${pendText}
                        </div>
                      </div>

                      <!-- Stepped Podium Block -->
                      <div class="w-full ${blockHeightClass} ${blockStyleClass} rounded-t-2xl border flex flex-col items-center justify-center px-2 py-2 text-center shadow-sm">
                        <div class="text-2xl sm:text-3xl font-display font-extrabold leading-none tabular-nums">${rankNum}</div>
                        <div class="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide mt-1 ${isLeader ? 'opacity-95' : 'opacity-90'}">${prizeLabel}</div>
                      </div>
                    </div>
                  `;
                };

                return `
                  <div class="surface-card px-3 sm:px-5 pt-5 pb-0 bg-gradient-to-b from-white to-[#f9f8f6] overflow-hidden">
                    <div class="grid grid-cols-3 gap-2 sm:gap-3.5 items-end max-w-2xl mx-auto">
                      ${podiumStep({
                        entry: second,
                        rankNum: 2,
                        medal: '🥈',
                        prizeLabel: '50% Discount',
                        blockHeightClass: 'h-[104px] sm:h-[116px]',
                        blockStyleClass: second
                          ? 'bg-zinc-100 border-zinc-300 text-zinc-900'
                          : 'bg-zinc-50 border-dashed border-zinc-300 text-zinc-500',
                      })}
                      ${podiumStep({
                        entry: first,
                        rankNum: 1,
                        medal: '🥇',
                        prizeLabel: '1 Day FREE',
                        blockHeightClass: 'h-[140px] sm:h-[156px]',
                        blockStyleClass: first
                          ? 'bg-[#d94e1f] border-[#be4016] text-white'
                          : 'bg-[#fdf2ee] border-dashed border-[#d94e1f]/50 text-[#be4016]',
                        isLeader: true,
                      })}
                      ${podiumStep({
                        entry: third,
                        rankNum: 3,
                        medal: '🥉',
                        prizeLabel: '25% Discount',
                        blockHeightClass: 'h-[80px] sm:h-[90px]',
                        blockStyleClass: third
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-zinc-50 border-dashed border-zinc-300 text-zinc-500',
                      })}
                    </div>
                  </div>

                  <!-- Remaining Rankings (#4+) Down Below -->
                  <div class="surface-card overflow-hidden">
                    <div class="px-4 py-2 border-b border-[#e6e4df] bg-[#f9f8f6] flex items-center justify-between text-xs">
                      <span class="font-bold text-zinc-800">Remaining Standings (#4+)</span>
                      <span class="text-zinc-500 tabular-nums">${rest.length > 0 ? `${rest.length} more` : 'Empty'}</span>
                    </div>
                    ${
                      rest.length === 0
                        ? `<div class="px-4 py-3 text-center text-xs text-zinc-400">No remaining standings yet — refer friends to climb the board!</div>`
                        : `<div class="divide-y divide-zinc-100 max-h-[260px] overflow-y-auto">
                            ${rest
                              .map(
                                (r) => `
                                <div class="px-4 py-2.5 flex items-center justify-between gap-3 ${r.isYou ? 'bg-[#fdf2ee]/70' : ''}">
                                  <div class="flex items-center gap-2.5 min-w-0">
                                    <span class="w-7 h-7 rounded-lg bg-[#f9f8f6] border border-[#e6e4df] text-zinc-800 flex items-center justify-center font-extrabold text-xs shrink-0 tabular-nums">#${r.rank}</span>
                                    <div class="min-w-0">
                                      <div class="flex items-center gap-1.5">
                                        <span class="font-bold text-xs sm:text-sm text-zinc-900 truncate">${esc(r.name)}</span>
                                        ${r.isYou ? `<span class="px-1.5 py-0.5 rounded-full bg-[#d94e1f] text-white text-[10px] font-bold">YOU</span>` : ''}
                                      </div>
                                      <div class="text-[11px] text-zinc-500">${esc(r.hostel)}${r.freeLaundryWinsCount > 0 ? ` &bull; ${r.freeLaundryWinsCount}× winner` : ''}</div>
                                    </div>
                                  </div>
                                  <div class="flex items-center gap-3 text-right tabular-nums shrink-0 text-xs">
                                    <span class="font-extrabold text-[#be4016]">${r.qualifiedCount} <span class="font-normal text-[10px] text-zinc-500">pts</span></span>
                                    ${r.pendingCount > 0 ? `<span class="text-[11px] text-zinc-400">${r.pendingCount} pend</span>` : ''}
                                  </div>
                                </div>
                              `
                              )
                              .join('')}
                          </div>`
                    }
                  </div>
                `;
              })()}
            </div>

            <!-- Compact Benefits Strip -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div class="surface-card px-3 py-2"><strong class="text-[#be4016]">Podium:</strong> 🥇 1 Day FREE &bull; 🥈 50% Off &bull; 🥉 25% Off</div>
              <div class="surface-card px-3 py-2"><strong class="text-emerald-700">🎁 Friends:</strong> 1st cloth FREE (−₹10)</div>
              <div class="surface-card px-3 py-2"><strong class="text-zinc-900">💰 Card Holders:</strong> Full ₹8/cloth payout</div>
            </div>
            <div class="flex items-center justify-between gap-2 text-[11px] text-zinc-500 px-1">
              <span>Questions about points or claiming rewards?</span>
              <button type="button" data-open-quick-query="Referral &amp; Leaderboard Reward|Referral reward or points query" class="font-bold text-[#be4016] hover:underline cursor-pointer">Raise Referral Query Ticket →</button>
            </div>

            ${
              winners.length > 0
                ? `<div class="surface-card p-4 space-y-2">
                    <h3 class="text-xs font-extrabold text-zinc-900 uppercase tracking-wide">Past Winners</h3>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      ${winners
                        .map((w) => {
                          const wRank = Number(w.rank || 1);
                          const medal = wRank === 1 ? '🥇' : wRank === 2 ? '🥈' : '🥉';
                          const rewardTag = w.rewardLabel || (wRank === 2 ? '50% Off' : wRank === 3 ? '25% Off' : '1 Day FREE');
                          return `<div class="px-3 py-2 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] flex items-center justify-between gap-2 text-xs">
                            <span class="font-bold text-zinc-900 truncate">${medal} R#${w.round}: ${esc(w.name)}${w.isYou ? ' (You)' : ''} <span class="font-normal text-zinc-500">(${esc(w.hostel)})</span></span>
                            <span class="font-bold text-emerald-800 tabular-nums shrink-0">${esc(rewardTag)} &bull; ${w.qualifiedCount} pts</span>
                          </div>`;
                        })
                        .join('')}
                    </div>
                  </div>`
                : ''
            }
          </div>
        `;
      }


export {
  openWelcomeOfferModal,
  renderContactPage,
  renderTermsPage,
  renderRefundsPage,
  renderPrivacyPage,
  renderNotFoundPage,
  renderLeaderboardPage,
};
