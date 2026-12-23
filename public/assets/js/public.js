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
} from './core.js?v=20261223g';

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
          ? `<div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-emerald-950">
              <div class="text-xs sm:text-sm leading-relaxed">
                <strong>🎁 Invited via Referral Code <span class="font-mono px-1.5 py-0.5 rounded bg-white border border-emerald-300">${esc(homeRefCode)}</span>!</strong>
                <span class="block text-xs text-emerald-800 mt-0.5">Register and place your 1st booking (get 1st cloth FREE on 2+ clothes!) so your friend earns +1 point on the weekly leaderboard.</span>
              </div>
              <button data-nav="register" class="btn-primary px-4 py-2 text-xs shrink-0 cursor-pointer">Register with Referral →</button>
            </div>`
          : '';

        return `
          <div class="fade-in space-y-12">
            ${homeScheduleNotice}
            ${homeRefNotice}
            <!-- Hero Section -->
            <section class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-2">
              <div class="lg:col-span-7 space-y-5">
                <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-xs font-bold">
                  <i data-lucide="shield-check" class="w-3.5 h-3.5"></i>
                  <span>Independent Student Utility • Not an LPU Official App</span>
                </div>

                <h1 class="text-4xl sm:text-[42px] font-extrabold text-zinc-900 leading-[1.1]">
                  Why keep your laundry card idle? Let it earn back for you.
                </h1>

                <p class="text-base text-zinc-600 leading-relaxed max-w-xl">
                  Why keep your laundry card idle when you&rsquo;re not using it? Let it earn back something for you &mdash; that&rsquo;s <strong class="text-zinc-900">LaundryShare</strong>! Book verified student card holders in your hostel at <strong class="text-zinc-900">₹10/cloth</strong>, or turn unused 9-cloth card capacity into <strong class="text-zinc-900">₹8/cloth</strong> earnings on your two deposit days.
                </p>

                <div class="p-4 rounded-2xl bg-gradient-to-r from-[#fdf2ee] via-[#fff7f4] to-[#f4fbf6] border border-[#f5d5c8] flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-w-xl">
                  <div class="space-y-0.5">
                    <div class="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#be4016]">
                      <i data-lucide="gift" class="w-3.5 h-3.5"></i>
                      <span>Welcome Offer &bull; Pay Less, Use More</span>
                    </div>
                    <p class="text-sm font-bold text-zinc-900">
                      Get <span class="text-[#c84b20]">1 Cloth FREE (&minus;₹10)</span> on your first booking (2+ clothes)!
                    </p>
                  </div>
                  <button data-open-welcome="1" class="btn-primary px-4 py-2 text-xs shrink-0 cursor-pointer">
                    View Offer
                  </button>
                </div>

                <div class="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 leading-relaxed">
                  <strong>Disclaimer:</strong> LaundryShare is an <strong>independent student-run platform and is NOT an official LPU app</strong> or affiliated with Lovely Professional University. It exists purely to help students who are not using their full laundry services help fellow hostel students and earn some pocket money.
                </div>

                <div class="flex flex-wrap items-center gap-3 pt-1">
                  <button data-action="google-login" class="btn-primary px-5 py-3 text-sm flex items-center gap-2 cursor-pointer">
                    <i data-lucide="chrome" class="w-4 h-4"></i>
                    <span>Continue with Google</span>
                  </button>
                  <button data-nav="login" class="btn-secondary px-5 py-3 text-sm cursor-pointer">Sign In with Email</button>
                  <button data-nav="register" class="px-4 py-3 text-sm font-semibold text-[#d94e1f] hover:underline cursor-pointer">Register Student Account →</button>
                </div>

                <div class="flex flex-wrap items-center gap-3 pt-2 text-xs text-zinc-500">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full ${state.backendConnected ? 'bg-emerald-600' : 'bg-amber-500'}"></span>
                    ${state.backendConnected ? 'API Online' : 'Connecting...'}
                  </span>
                  <span>•</span>
                  <span>${esc(todayName)} (IST)</span>
                  <span>•</span>
                  <span>Service: <strong class="text-zinc-700">7:00 AM – 7:00 PM IST</strong></span>
                  <span>•</span>
                  <span>${sched.isBookingOpenToday ? 'Deposit Booking Open Until 6:15 PM' : '<strong class="text-red-700">Deposit Booking Closed (6:15 PM Cutoff)</strong>'}</span>
                  <span>•</span>
                  <span>${cfStatus}</span>
                </div>
              </div>

              <!-- Interactive Split & 9-Slot Preview Card -->
              <div class="lg:col-span-5">
                <div class="surface-card p-6 space-y-5">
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

            <!-- How It Works -->
            <section class="space-y-4">
              <div>
                <h2 class="text-xl font-extrabold text-zinc-900">Built for LPU Hostel Trust</h2>
                <p class="text-sm text-zinc-500 mt-0.5">Every safeguard is enforced server-side from verification to pickup.</p>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div class="surface-card p-5 space-y-2">
                  <div class="w-9 h-9 rounded-lg bg-[#fdf2ee] text-[#d94e1f] flex items-center justify-center">
                    <i data-lucide="building-2" class="w-4 h-4"></i>
                  </div>
                  <h3 class="font-bold text-sm text-zinc-900">1. Strict Hostel Isolation</h3>
                  <p class="text-xs text-zinc-600 leading-relaxed">BH-1 to BH-8, GH-1 to GH-6, and Apartments are strictly isolated. You only discover and book students in your own hostel.</p>
                </div>

                <div class="surface-card p-5 space-y-2">
                  <div class="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <i data-lucide="credit-card" class="w-4 h-4"></i>
                  </div>
                  <h3 class="font-bold text-sm text-zinc-900">2. Pay First via Cashfree</h3>
                  <p class="text-xs text-zinc-600 leading-relaxed">Orders are created only after Cashfree verifies payment. Rejections or pre-deposit cancellations trigger automatic refunds.</p>
                </div>

                <div class="surface-card p-5 space-y-2">
                  <div class="w-9 h-9 rounded-lg bg-zinc-100 text-zinc-800 flex items-center justify-center">
                    <i data-lucide="camera" class="w-4 h-4"></i>
                  </div>
                  <h3 class="font-bold text-sm text-zinc-900">3. Photo Proof &amp; 3-Day Return</h3>
                  <p class="text-xs text-zinc-600 leading-relaxed">Phone numbers stay hidden until acceptance. Counter deposit and return-ready photo proofs track the 3-day return clock.</p>
                </div>
              </div>
            </section>

            <!-- Products & Services (Pricing in INR) -->
            <section id="services" class="space-y-4">
              <div class="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 class="text-xl font-extrabold text-zinc-900">Products &amp; Services (Pricing in INR)</h2>
                  <p class="text-sm text-zinc-500 mt-0.5">All services are strictly priced in Indian Rupees (INR) at ₹10.00 INR per cloth (+ ${sim.rates.customerGatewayFeePercent}% gateway fee &amp; ${sim.rates.gstPercent}% GST on fees).</p>
                </div>
                <span class="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">Currency: INR (₹)</span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
                <div class="surface-card p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div class="text-xs font-bold uppercase tracking-wider text-[#be4016]">Service 01</div>
                    <h3 class="font-bold text-base text-zinc-900 mt-1">Small Laundry Slot (1–3 Clothes)</h3>
                    <p class="text-xs text-zinc-600 mt-1.5 leading-relaxed">Book 1 to 3 wash slots on a verified card holder's laundry card within your own LPU hostel, with deposit and return photo proofs.</p>
                  </div>
                  <div class="pt-3 border-t border-[#e6e4df] flex items-baseline justify-between">
                    <span class="text-lg font-extrabold text-zinc-900">INR 10 – 30</span>
                    <span class="text-xs text-zinc-500">₹10.00 INR / cloth</span>
                  </div>
                </div>

                <div class="surface-card p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div class="text-xs font-bold uppercase tracking-wider text-[#be4016]">Service 02</div>
                    <h3 class="font-bold text-base text-zinc-900 mt-1">Standard Wash Bundle (4–6 Clothes)</h3>
                    <p class="text-xs text-zinc-600 mt-1.5 leading-relaxed">Mid-week hostel laundry sharing with upfront Cashfree checkout, masked contact until acceptance, and 3-day return tracking.</p>
                  </div>
                  <div class="pt-3 border-t border-[#e6e4df] flex items-baseline justify-between">
                    <span class="text-lg font-extrabold text-zinc-900">INR 40 – 60</span>
                    <span class="text-xs text-zinc-500">₹10.00 INR / cloth</span>
                  </div>
                </div>

                <div class="surface-card p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div class="text-xs font-bold uppercase tracking-wider text-[#be4016]">Service 03</div>
                    <h3 class="font-bold text-base text-zinc-900 mt-1">Full Card Capacity (7–9 Clothes)</h3>
                    <p class="text-xs text-zinc-600 mt-1.5 leading-relaxed">Reserve up to the maximum 9 clothes per day on a single card holder slot, including optional 2× (+2 days) return extensions.</p>
                  </div>
                  <div class="pt-3 border-t border-[#e6e4df] flex items-baseline justify-between">
                    <span class="text-lg font-extrabold text-zinc-900">INR 70 – 90</span>
                    <span class="text-xs text-zinc-500">₹10.00 INR / cloth</span>
                  </div>
                </div>
              </div>
            </section>

            <!-- Campus Rules Strip -->
            <section class="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Fixed Campus Pricing</div>
                <div class="text-lg font-extrabold text-zinc-900 mt-0.5">INR 10 / cloth</div>
              </div>
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Daily Card Limit</div>
                <div class="text-lg font-extrabold text-zinc-900 mt-0.5">9 clothes max</div>
              </div>
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Deposit Schedule</div>
                <div class="text-lg font-extrabold text-zinc-900 mt-0.5">2 locked days/wk</div>
              </div>
              <div class="surface-card p-4">
                <div class="text-xs text-zinc-500">Return Window</div>
                <div class="text-lg font-extrabold text-zinc-900 mt-0.5">3d + max 2×2d</div>
              </div>
            </section>

            ${
              refBoardActive
                ? `<!-- Weekly Referral Leaderboard Feature -->
            <section class="surface-card p-6 md:p-7 bg-gradient-to-r from-[#fdf2ee] via-[#fffaf7] to-[#f4fbf6] border-[#f5d5c8] space-y-5">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="space-y-1.5 max-w-2xl">
                  <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#f5d5c8] text-[#be4016] text-xs font-extrabold uppercase tracking-wide">
                    <i data-lucide="trophy" class="w-3.5 h-3.5"></i>
                    <span>Weekly Referral Competition &bull; Round #${currentRound}</span>
                  </div>
                  <h2 class="text-2xl font-extrabold text-zinc-900">Refer Friends &amp; Win 1 Day FREE Laundry Every Week!</h2>
                  <p class="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                    Share your personal LaundryShare referral link with hostel peers. Whenever a referred friend registers <strong>and completes their first paid booking</strong>, you earn <strong>+1 point</strong> on the live client leaderboard. The <strong>#1 leader at the end of the week</strong> is awarded a <strong>1-Day FREE Laundry pass</strong> by Admin, and then the next round starts!
                  </p>
                </div>
                <div class="flex flex-wrap gap-2 shrink-0">
                  <button data-nav="leaderboard" class="btn-primary px-4 py-2.5 text-xs sm:text-sm cursor-pointer">Open Live Leaderboard →</button>
                  <button data-nav="${state.user ? 'leaderboard' : 'register'}" class="btn-secondary px-4 py-2.5 text-xs sm:text-sm cursor-pointer">${state.user ? 'Get My Sharing Link' : 'Join & Get Sharing Link'}</button>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div class="p-4 rounded-xl bg-white border border-[#e6e4df] space-y-1">
                  <div class="text-xs font-extrabold text-[#be4016]">1. Share Your Personal Link</div>
                  <p class="text-xs text-zinc-600 leading-relaxed">Every registered student gets a unique sharing link (<span class="font-mono">?ref=CODE</span>) inside the Leaderboard tab.</p>
                </div>
                <div class="p-4 rounded-xl bg-white border border-[#e6e4df] space-y-1">
                  <div class="text-xs font-extrabold text-[#be4016]">2. Friend's 1st Booking Counts</div>
                  <p class="text-xs text-zinc-600 leading-relaxed">Points are credited automatically on every referred friend's <strong>first paid booking</strong> (plus they get 1st cloth FREE on 2+ clothes).</p>
                </div>
                <div class="p-4 rounded-xl bg-white border border-[#e6e4df] space-y-1">
                  <div class="text-xs font-extrabold text-[#be4016]">3. #1 Wins 1 Day Free Clothes</div>
                  <p class="text-xs text-zinc-600 leading-relaxed">Admin awards the <strong>Free 1-Day Laundry</strong> pass to the weekly #1 leader, then resets the board for the next competition!</p>
                </div>
              </div>

              <div class="p-4 rounded-xl bg-white/90 border border-[#e6e4df] space-y-2.5">
                <div class="text-xs font-extrabold uppercase tracking-wide text-zinc-800">Benefits for Everyone on LaundryShare</div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-zinc-600 leading-relaxed">
                  <div>
                    <strong class="text-zinc-900">For You (Referrer):</strong> Top the weekly leaderboard to win <strong>1 Day FREE Laundry (1–9 clothes for ₹0)</strong> — wash, gateway fee, and GST all waived.
                  </div>
                  <div>
                    <strong class="text-zinc-900">For Your Friends:</strong> They automatically receive <strong>1st cloth FREE (−₹10)</strong> on their first booking of 2+ clothes with zero extra charges.
                  </div>
                  <div>
                    <strong class="text-zinc-900">For Card Holders:</strong> More hostel bookings fill spare daily slots faster, and Card Holders still earn full <strong>₹8/cloth</strong> payouts even on Free-Day winner orders.
                  </div>
                </div>
              </div>

              ${
                topLeaders.length > 0
                  ? `<div class="p-4 rounded-xl bg-white border border-[#e6e4df] space-y-2.5">
                      <div class="flex items-center justify-between text-xs">
                        <span class="font-bold text-zinc-900">Top Leaders — Round #${currentRound}</span>
                        <button data-nav="leaderboard" class="text-[#d94e1f] font-semibold hover:underline cursor-pointer">Full Leaderboard →</button>
                      </div>
                      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        ${topLeaders
                          .map((r) => {
                            const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : '🥉';
                            return `<div class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] flex items-center justify-between gap-2">
                              <div class="min-w-0">
                                <div class="text-xs font-bold text-zinc-900 truncate">${medal} #${r.rank} ${esc(r.name)}</div>
                                <div class="text-[11px] text-zinc-500">${esc(r.hostel)}</div>
                              </div>
                              <div class="text-right shrink-0 tabular-nums">
                                <div class="text-sm font-extrabold text-[#be4016]">${r.qualifiedCount}</div>
                                <div class="text-[10px] text-zinc-500">1st bookings</div>
                              </div>
                            </div>`;
                          })
                          .join('')}
                      </div>
                    </div>`
                  : `<div class="p-3.5 rounded-xl bg-white/80 border border-[#e6e4df] text-xs text-zinc-600 flex flex-wrap items-center justify-between gap-2">
                      <span>Round #${currentRound} is open! Be the first student to refer a friend and take the #1 spot.</span>
                      <button data-nav="leaderboard" class="text-[#d94e1f] font-bold hover:underline cursor-pointer">View Leaderboard →</button>
                    </div>`
              }
            </section>`
                : ''
            }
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
                    ${getHostels().map((h) => `<option value="${h}" ${f.hostel === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}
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
                          ? '🔒 Referral code locked from sharing link! Place your 1st booking after registering to credit your friend on the leaderboard.'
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
        return renderPolicyShell(
          'Contact Us',
          'Student Peer Support, Platform Purpose & Grievance Redressal for LaundryShare',
          `
            <div class="p-4 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 leading-relaxed">
              <strong>Independent Platform Notice:</strong> LaundryShare is <strong>not an official LPU application</strong> or operated by Lovely Professional University. It is built solely by students to help peers who do not use all their laundry card services share spare slots with fellow students and earn INR payouts.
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
                <p class="text-xs text-zinc-600">Support Hours: Monday to Sunday, 08:00 AM – 09:00 PM IST. You can also raise an In-App Support Ticket from your dashboard. Payment &amp; refund queries are answered within 24 hours.</p>
              </div>
            </div>

            <div class="p-4 rounded-xl bg-[#f9f8f6] border border-zinc-200/70 space-y-1.5">
              <div class="text-xs font-semibold uppercase tracking-wider text-zinc-500">Service Area</div>
              <div class="font-semibold text-[#1c1b18]">Phagwara Student Hostel Blocks (BH-1 to BH-8, GH-1 to GH-6, Apartments)</div>
              <p class="text-xs text-zinc-600">Jalandhar - Delhi G.T. Road, Phagwara, Punjab 144411, India</p>
            </div>

            <div class="space-y-2">
              <h2 class="text-base font-semibold text-[#1c1b18]">Dispute &amp; Payment Assistance</h2>
              <p>For any transaction failure, UPI payout inquiry, hostel verification update, or refund status check, email <a href="mailto:laundryshareservice@gmail.com" class="text-[#d94e1f] font-medium hover:underline">laundryshareservice@gmail.com</a> with your registered email, hostel name, and Cashfree Order ID, or raise a Support Ticket from your dashboard.</p>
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
                <p class="text-sm text-zinc-500">Admin has temporarily paused the referral competition interface. Any already-earned Free 1-Day Laundry passes remain safely in your account.</p>
                <div class="flex flex-wrap justify-center gap-2 pt-2">
                  ${freeCredits > 0 && user ? `<button data-nav="search" class="btn-primary px-4 py-2.5 text-xs cursor-pointer">Use My Free 1-Day Laundry Pass (${freeCredits})</button>` : ''}
                  <button data-nav="${backTarget}" class="btn-secondary px-4 py-2.5 text-xs cursor-pointer">${user ? 'Back to Dashboard' : 'Back to Home'}</button>
                </div>
              </div>
            </div>
          `;
        }

        return `
          <div class="max-w-4xl mx-auto space-y-6 fade-in">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-xs font-extrabold mb-2">
                  <i data-lucide="trophy" class="w-3.5 h-3.5"></i>
                  <span>Client Referral Leaderboard &bull; Round #${round} ${active ? '• LIVE' : '• PAUSED BY ADMIN'}</span>
                </div>
                <h1 class="text-2xl sm:text-3xl font-extrabold text-zinc-900">Weekly Free 1-Day Laundry Competition</h1>
                <p class="text-xs sm:text-sm text-zinc-500 mt-1">
                  Share your link &bull; Every friend who signs up and completes their <strong>1st paid booking</strong> gives you <strong>+1 point</strong> &bull; <strong>#1 Leader wins 1 Day FREE Laundry</strong> (awarded by Admin), then the next round starts!
                </p>
              </div>
              <button data-nav="${backTarget}" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">← ${user ? 'Back to Dashboard' : 'Back to Home'}</button>
            </div>

            ${
              freeCredits > 0 && user
                ? `<div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div class="text-xs font-extrabold uppercase tracking-wide text-emerald-800">🏆 Weekly Winner Reward Active</div>
                      <div class="text-sm font-bold text-zinc-900 mt-0.5">You have <strong>${freeCredits} Free 1-Day Laundry Pass${freeCredits > 1 ? 'es' : ''}</strong> (₹0 for 1–9 clothes on any Card Holder slot in ${esc(user.hostel)}).</div>
                    </div>
                    <button data-nav="search" class="btn-primary px-4 py-2 text-xs cursor-pointer">Claim Free Day Now →</button>
                  </div>`
                : ''
            }

            <!-- Personal Referral Sharing Card -->
            <div class="surface-card p-5 sm:p-6 bg-gradient-to-r from-[#fdf2ee] via-[#fffaf7] to-[#f4fbf6] border-[#f5d5c8] space-y-4">
              ${
                user && !user.isAdmin
                  ? `<div class="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 class="text-base font-extrabold text-zinc-900">Your Personal Referral Sharing Link</h2>
                        <p class="text-xs text-zinc-600 mt-0.5">Send this link to hostel friends. They get 1st cloth FREE on their first booking, and you climb the leaderboard when their first booking completes!</p>
                      </div>
                      <div class="flex flex-wrap gap-2 text-xs tabular-nums">
                        <span class="px-2.5 py-1 rounded-lg bg-white border border-[#e6e4df] font-bold text-zinc-900">Rank: ${me?.rank ? `#${me.rank}` : 'Unranked'}</span>
                        <span class="px-2.5 py-1 rounded-lg bg-white border border-[#f5d5c8] font-bold text-[#be4016]">${me?.qualifiedCount ?? 0} Qualified</span>
                        <span class="px-2.5 py-1 rounded-lg bg-white border border-[#e6e4df] font-semibold text-zinc-700">${me?.pendingCount ?? 0} Pending 1st Booking</span>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      <input type="text" readonly value="${esc(myLink || 'Generating link...')}" class="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl border border-[#e6e4df] bg-white text-xs font-mono text-zinc-800 select-all"/>
                      <button type="button" data-action="copy-referral-link" data-ref-code="${esc(myCode)}" class="btn-primary px-4 py-2.5 text-xs cursor-pointer">Copy Sharing Link</button>
                      <button type="button" data-action="share-referral-whatsapp" data-ref-code="${esc(myCode)}" class="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer">Share on WhatsApp</button>
                    </div>
                    ${
                      me?.referredByName
                        ? `<div class="text-xs text-zinc-600">Invited by: <strong class="text-zinc-900">${esc(me.referredByName)}</strong></div>`
                        : ''
                    }
                    ${
                      (me?.pendingReferrals?.length || me?.qualifiedReferrals?.length)
                        ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                            <div class="p-3 rounded-xl bg-white border border-[#e6e4df]">
                              <div class="font-bold text-emerald-800 mb-1">Qualified Referrals (1st Booking Done: ${me.qualifiedReferrals?.length || 0})</div>
                              ${
                                me.qualifiedReferrals?.length
                                  ? me.qualifiedReferrals.map((r) => `<div class="text-zinc-700">• <strong>${esc(r.name)}</strong> (${esc(r.hostel)})</div>`).join('')
                                  : '<div class="text-zinc-400">None yet — share your link to start!</div>'
                              }
                            </div>
                            <div class="p-3 rounded-xl bg-white border border-[#e6e4df]">
                              <div class="font-bold text-amber-800 mb-1">Joined, Awaiting 1st Booking (${me.pendingReferrals?.length || 0})</div>
                              ${
                                me.pendingReferrals?.length
                                  ? me.pendingReferrals.map((r) => `<div class="text-zinc-700">• <strong>${esc(r.name)}</strong> (${esc(r.hostel)})</div>`).join('')
                                  : '<div class="text-zinc-400">No pending signups.</div>'
                              }
                            </div>
                          </div>`
                        : ''
                    }`
                  : `<div class="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 class="text-base font-extrabold text-zinc-900">Get Your Personal Sharing Link</h2>
                        <p class="text-xs text-zinc-600 mt-0.5">${user?.isAdmin ? 'Admin accounts manage and award the competition from the Admin Control Center.' : 'Sign in or register as a student to get your personal referral link and compete for 1 Day FREE Laundry every week!'}</p>
                      </div>
                      <div class="flex flex-wrap gap-2">
                        ${
                          user?.isAdmin
                            ? `<button data-nav="admin" class="btn-primary px-4 py-2 text-xs cursor-pointer">Open Admin Referral Controls</button>`
                            : `<button data-nav="register" class="btn-primary px-4 py-2 text-xs cursor-pointer">Register Free</button>
                               <button data-nav="login" class="btn-secondary px-4 py-2 text-xs cursor-pointer">Sign In</button>`
                        }
                      </div>
                    </div>`
              }
            </div>

            <!-- Referral Benefits & How It Works -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div class="surface-card p-4 space-y-1">
                <div class="text-xs font-extrabold text-[#be4016]">🏆 #1 Winner: 1 Day FREE (₹0)</div>
                <p class="text-xs text-zinc-600 leading-relaxed">Finish #1 when Admin closes Round #${round} to receive a <strong>Free 1-Day Laundry Pass</strong> — book <strong>1–9 clothes for ₹0</strong> (wash + gateway fee + GST waived) on any Card Holder in your hostel.</p>
              </div>
              <div class="surface-card p-4 space-y-1">
                <div class="text-xs font-extrabold text-emerald-700">🎁 Referred Friends Benefit Too</div>
                <p class="text-xs text-zinc-600 leading-relaxed">Friends who join via your link get <strong>1st cloth FREE (−₹10)</strong> on their first booking of 2+ clothes. Once their 1st booking is paid, your <strong>+1 point</strong> is credited.</p>
              </div>
              <div class="surface-card p-4 space-y-1">
                <div class="text-xs font-extrabold text-zinc-900">🔁 Weekly Rounds &amp; Full Payouts</div>
                <p class="text-xs text-zinc-600 leading-relaxed">Card Holders still earn their normal <strong>₹8/cloth</strong> payout on Free-Day orders. After Admin awards #1, a fresh round starts so everyone can compete again!</p>
              </div>
            </div>

            <!-- Live Standings -->
            <div class="surface-card overflow-hidden">
              <div class="px-5 py-4 border-b border-[#e6e4df] flex flex-wrap items-center justify-between gap-2 bg-[#f9f8f6]">
                <div>
                  <h2 class="text-base font-extrabold text-zinc-900">Live Standings — Round #${round}</h2>
                  <p class="text-xs text-zinc-500">Ranked by verified referrals who completed their first paid booking (ties broken by earliest completion).</p>
                </div>
                <span class="px-2.5 py-1 rounded-full bg-white border border-[#e6e4df] text-xs font-bold text-zinc-800 tabular-nums">
                  ${Number(data.totalQualifiedThisRound || 0)} qualified booking(s) this round
                </span>
              </div>

              ${
                rows.length === 0
                  ? `<div class="p-10 text-center space-y-2">
                      <div class="font-bold text-zinc-900">No Referrals Yet in Round #${round}</div>
                      <p class="text-xs text-zinc-500 max-w-md mx-auto">Be the first student to refer a friend! Once they register with your link and complete their first booking, you'll take the #1 spot.</p>
                    </div>`
                  : `<div class="divide-y divide-zinc-100">
                      ${rows
                        .map((r) => {
                          const medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`;
                          return `
                            <div class="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${r.isYou ? 'bg-[#fdf2ee]/70' : ''}">
                              <div class="flex items-center gap-3 min-w-0">
                                <div class="w-9 h-9 rounded-xl ${r.rank === 1 ? 'bg-amber-50 border border-amber-300 text-amber-800' : 'bg-[#f9f8f6] border border-[#e6e4df] text-zinc-800'} flex items-center justify-center font-extrabold text-sm shrink-0 tabular-nums">
                                  ${medal}
                                </div>
                                <div class="min-w-0">
                                  <div class="flex flex-wrap items-center gap-1.5">
                                    <span class="font-bold text-sm text-zinc-900 truncate">${esc(r.name)}</span>
                                    ${r.isYou ? `<span class="px-2 py-0.5 rounded-full bg-[#d94e1f] text-white text-[10px] font-bold">YOU</span>` : ''}
                                    ${r.rank === 1 && r.qualifiedCount > 0 ? `<span class="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">CURRENT LEADER</span>` : ''}
                                  </div>
                                  <div class="text-xs text-zinc-500">${esc(r.hostel)} &bull; ${r.isCardHolder ? 'Card Holder' : 'Requester'}${r.freeLaundryWinsCount > 0 ? ` &bull; ${r.freeLaundryWinsCount}× past winner` : ''}</div>
                                </div>
                              </div>
                              <div class="flex items-center gap-4 text-right tabular-nums">
                                <div>
                                  <div class="text-lg font-extrabold text-[#be4016] leading-none">${r.qualifiedCount}</div>
                                  <div class="text-[10px] text-zinc-500 mt-0.5">1st Bookings</div>
                                </div>
                                <div class="pl-3 border-l border-[#e6e4df]">
                                  <div class="text-sm font-bold text-zinc-700 leading-none">${r.pendingCount}</div>
                                  <div class="text-[10px] text-zinc-400 mt-0.5">Pending</div>
                                </div>
                              </div>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>`
              }
            </div>

            ${
              winners.length > 0
                ? `<div class="surface-card p-5 space-y-3">
                    <h3 class="text-sm font-extrabold text-zinc-900">Past Weekly Winners (1-Day Free Laundry Awarded)</h3>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      ${winners
                        .map(
                          (w) => `<div class="p-3 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] flex items-center justify-between gap-2 text-xs">
                            <div>
                              <div class="font-bold text-zinc-900">🏆 Round #${w.round}: ${esc(w.name)}${w.isYou ? ' (You)' : ''}</div>
                              <div class="text-zinc-500">${esc(w.hostel)} &bull; ${new Date(w.awardedAt).toLocaleDateString()}</div>
                            </div>
                            <span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold tabular-nums">${w.qualifiedCount} refs</span>
                          </div>`
                        )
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
