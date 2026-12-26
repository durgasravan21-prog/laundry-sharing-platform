import {
  VALID_DAYS,
  STEPS,
  STATUS_META,
  TICKET_STATUS_META,
  state,
  esc,
  fmtInr,
  roundMoney,
  getHostels,
  getFeeRates,
  calculateOrderPricing,
  makeProofSvg,
  api,
  setCachedUser,
  showToast,
  openModal,
  closeModal,
  render,
  renderSkeletonCards,
  renderSelfieCaptureWidget,
  syncUrlForView,
  refreshActiveViewData,
  loadCashfreeSdk,
  defaultViewForUser,
  getClientScheduleStatus,
  formatCouponExpiry,
} from './core.js?v=20261226f';

export       async function verifyAndFinalizeOrder(orderId, fallbackMeta = {}) {
        try {
          const verifyRes = await api('/api/payment/cashfree/verify', {
            method: 'POST',
            body: JSON.stringify({ orderId }),
          });
          sessionStorage.removeItem('ls_pending_cf');
          state.paymentError = '';
          state.failedPayment = null;
          state.appliedCoupon = null;
          state.couponInput = '';
          state.couponError = '';
          const paidTotal = verifyRes.booking?.totalAmount || calculateOrderPricing(verifyRes.booking?.clothCount || fallbackMeta.clothCount || 1).totalAmount;
          showToast(`Paid ₹${fmtInr(paidTotal)} via Cashfree! Order confirmed.`);
          state.activeView = 'requester';
          syncUrlForView('requester', { replace: true });
          await refreshActiveViewData();
          if (state.user && !state.user.hasSubmittedFeedback && !state.feedbackPromptDismissed) {
            openFeedbackModal();
          }
          return true;
        } catch (err) {
          sessionStorage.removeItem('ls_pending_cf');
          state.paymentError = err.message || 'Cashfree verification failed.';
          state.failedPayment = {
            orderId,
            cardHolderId: err.data?.cardHolderId || fallbackMeta.cardHolderId || '',
            clothCount: Number(err.data?.clothCount || fallbackMeta.clothCount || 1),
            amount: Number(err.data?.amount || fallbackMeta.amount || 0),
            status: err.data?.status || 'FAILED',
            error: state.paymentError,
          };
          state.activeView = 'paymentFailed';
          syncUrlForView('paymentFailed');
          showToast(state.paymentError, 'error');
          render();
          return false;
        }
      }


export       async function handleCashfreeCheckout(holderId, clothCount, useReferralReward = true, couponCode = '') {
        if (!holderId) {
          showToast('Please select a verified card holder to book.', 'error');
          state.activeView = 'search';
          render();
          return;
        }
        state.paymentError = '';
        state.payingHolderId = holderId;
        render();

        let createdOrder = null;
        try {
          createdOrder = await api('/api/payment/cashfree/create-order', {
            method: 'POST',
            body: JSON.stringify({
              cardHolderId: holderId,
              clothCount,
              useReferralReward: useReferralReward !== false,
              couponCode: couponCode ? String(couponCode).trim().toUpperCase() : undefined,
            }),
          });

          if (createdOrder?.freeOrderConfirmed && createdOrder?.booking) {
            sessionStorage.removeItem('ls_pending_cf');
            state.payingHolderId = '';
            state.paymentError = '';
            state.failedPayment = null;
            const appliedCode = createdOrder.couponCode || createdOrder.booking.couponCode || '';
            state.appliedCoupon = null;
            state.couponInput = '';
            state.couponError = '';
            showToast(
              appliedCode
                ? `Booking confirmed for ₹0 with coupon ${appliedCode}!`
                : 'Booking confirmed for ₹0!'
            );
            state.activeView = 'requester';
            syncUrlForView('requester', { replace: true });
            await refreshActiveViewData();
            if (state.user && !state.user.hasSubmittedFeedback && !state.feedbackPromptDismissed) {
              openFeedbackModal();
            }
            return;
          }

          await loadCashfreeSdk();

          sessionStorage.setItem(
            'ls_pending_cf',
            JSON.stringify({
              orderId: createdOrder.orderId,
              cardHolderId: holderId,
              clothCount,
              amount: createdOrder.amount,
            })
          );

          const cashfree = window.Cashfree({ mode: createdOrder.mode || state.config.cashfreeMode || 'sandbox' });
          const result = await cashfree.checkout({
            paymentSessionId: createdOrder.paymentSessionId,
            redirectTarget: '_modal',
          });

          if (result && result.error) {
            // Check server order status once in case UPI completed right before modal closed
            try {
              const verifiedRes = await api('/api/payment/cashfree/verify', {
                method: 'POST',
                body: JSON.stringify({ orderId: createdOrder.orderId }),
              });
              if (verifiedRes?.booking) {
                sessionStorage.removeItem('ls_pending_cf');
                state.payingHolderId = '';
                state.paymentError = '';
                state.failedPayment = null;
                showToast(`Paid ₹${fmtInr(verifiedRes.booking.totalAmount || createdOrder.amount)} via Cashfree! Order confirmed.`);
                state.activeView = 'requester';
                syncUrlForView('requester', { replace: true });
                await refreshActiveViewData();
                if (state.user && !state.user.hasSubmittedFeedback && !state.feedbackPromptDismissed) {
                  openFeedbackModal();
                }
                return;
              }
            } catch {}
            const rawMsg = result.error.message || 'Cashfree checkout was cancelled or failed.';
            sessionStorage.removeItem('ls_pending_cf');
            state.payingHolderId = '';
            state.paymentError = /whitelist|enabled|approved|domain/i.test(rawMsg)
              ? `${rawMsg} — Add ${window.location.origin} in Cashfree Merchant Dashboard > Developers > Whitelisting.`
              : rawMsg;
            state.failedPayment = {
              orderId: createdOrder.orderId,
              cardHolderId: holderId,
              clothCount,
              amount: createdOrder.amount,
              status: 'CANCELLED_OR_FAILED',
              error: state.paymentError,
            };
            state.activeView = 'paymentFailed';
            syncUrlForView('paymentFailed');
            showToast(state.paymentError, 'error');
            render();
            return;
          }

          state.payingHolderId = '';
          await verifyAndFinalizeOrder(createdOrder.orderId, {
            cardHolderId: holderId,
            clothCount,
            amount: createdOrder.amount,
          });
        } catch (err) {
          sessionStorage.removeItem('ls_pending_cf');
          state.payingHolderId = '';
          state.paymentError = err.message || 'Payment could not be completed.';
          if (createdOrder?.orderId) {
            state.failedPayment = {
              orderId: createdOrder.orderId,
              cardHolderId: holderId,
              clothCount,
              amount: createdOrder.amount,
              status: 'FAILED',
              error: state.paymentError,
            };
            state.activeView = 'paymentFailed';
            syncUrlForView('paymentFailed');
          }
          showToast(state.paymentError, 'error');
          render();
        }
      }


export function renderSearchCardHolders() {
  const currentUser = state.user;
  const todayName = state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
  const sched = getClientScheduleStatus();
  const bookingClosed = !sched.isBookingOpenToday;
  const query = String(state.searchFilter || '').trim().toLowerCase();
  const dayFilter = String(state.searchDayFilter || '').trim();

  const filtered = state.cardHolders.filter((h) => {
    if (dayFilter && !(h.depositDays || []).includes(dayFilter)) return false;
    if (!query) return true;
    const hay = `${h.hostel || ''} ${(h.depositDays || []).join(' ')} ${h.remainingSlots}`.toLowerCase();
    return hay.includes(query);
  });

  const visibleLimit = Math.max(12, Number(state.searchVisibleCount || 12));
  const visible = filtered.slice(0, visibleLimit);
  const remainingMore = Math.max(0, filtered.length - visible.length);

  return `
    <div class="fade-in">
      <div class="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <div class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#be4016] bg-[#fdf2ee] border border-[#f5d5c8] px-2.5 py-0.5 rounded-md mb-2">
            <i data-lucide="building-2" class="w-3.5 h-3.5"></i>
            <span>${esc(currentUser.hostel)} Hostel Only • ${esc(todayName)} (IST)</span>
          </div>
          <h2 class="text-2xl font-extrabold text-zinc-900">Available Card Holders</h2>
          <p class="text-sm text-zinc-500 mt-0.5">Only verified card holders from <strong>${esc(currentUser.hostel)}</strong> with open slots today are shown. Personal details remain hidden until Cashfree payment &amp; acceptance. <strong>Deposit booking closes daily at 6:15 PM IST.</strong></p>
        </div>
        <button data-nav="requester" class="btn-secondary px-3.5 py-2 text-sm cursor-pointer">← My Bookings</button>
      </div>

      ${
        !sched.isWithinServiceHours
          ? `<div class="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3">
              <i data-lucide="moon" class="w-5 h-5 text-amber-700 shrink-0 mt-0.5"></i>
              <div class="text-xs text-amber-950 leading-relaxed">
                <strong class="block text-sm font-extrabold text-amber-900">Laundry service has closed for today. Please come back in the morning.</strong>
                <span>Daily service runs <strong>7:00 AM – 7:00 PM IST</strong> (deposit booking closes <strong>6:15 PM IST</strong>). You can browse availability and view your old bookings anytime, but new bookings cannot be placed until <strong>7:00 AM IST</strong>.</span>
              </div>
            </div>`
          : bookingClosed
          ? `<div class="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
              <i data-lucide="clock" class="w-5 h-5 text-red-700 shrink-0 mt-0.5"></i>
              <div class="text-xs text-red-900 leading-relaxed">
                <strong class="block text-sm font-extrabold text-red-800">Deposit Booking Closed After 6:15 PM IST</strong>
                <span>Booking of deposit closes daily at <strong>6:15 PM IST</strong>. No one can book after 6:15 PM — please come back tomorrow at <strong>7:00 AM IST</strong>. Your existing bookings remain visible in My Bookings.</span>
              </div>
            </div>`
          : ''
      }

      <div class="surface-card p-3.5 mb-5 flex flex-wrap items-center gap-2.5">
        <input
          id="searchHolderInput"
          type="search"
          value="${esc(state.searchFilter || '')}"
          placeholder="Filter by deposit day or slot count (e.g. Mon, 5)..."
          class="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-[#d94e1f]"
        />
        <select id="searchDaySelect" class="px-3 py-2 rounded-xl border border-[#e6e4df] text-xs font-semibold bg-white">
          <option value="">All Days Today</option>
          ${VALID_DAYS.map((d) => `<option value="${d}" ${dayFilter === d ? 'selected' : ''}>${d}</option>`).join('')}
        </select>
        <span class="text-xs text-zinc-500 tabular-nums">${filtered.length} holder(s)</span>
      </div>

      ${(() => {
        const freeCredits = Number(currentUser?.freeLaundryDayCredits || 0);
        const d50Credits = Number(currentUser?.referralDiscount50Credits || 0);
        const d25Credits = Number(currentUser?.referralDiscount25Credits || 0);
        const hasAnyReward = freeCredits > 0 || d50Credits > 0 || d25Credits > 0;
        if (!hasAnyReward) return '';
        const activeList = Array.isArray(currentUser?.activeRewardCoupons) ? currentUser.activeRewardCoupons : [];
        const targetPct = freeCredits > 0 ? 100 : d50Credits > 0 ? 50 : 25;
        const matchingCoupon = activeList.find((c) => Number(c.discountPercent) === targetPct) || activeList[0] || null;
        const expiryText = matchingCoupon?.expiresAt ? ` • Expires in ${formatCouponExpiry(matchingCoupon.expiresAt)}` : ' • Valid for 7 days';
        const activeRewardTitle =
          freeCredits > 0
            ? `1-Day FREE Laundry Pass (${freeCredits} active)`
            : d50Credits > 0
            ? `50% Discount Winner Pass (${d50Credits} active)`
            : `25% Discount Winner Pass (${d25Credits} active)`;
        const activeRewardSub =
          state.useFreeDayReward !== false
            ? freeCredits > 0
              ? 'Your 1-Day FREE Laundry Pass is applied below — book 1–9 clothes for ₹0!'
              : d50Credits > 0
              ? 'Your #2 Rank 50% Discount Pass is applied to the booking calculator below!'
              : 'Your #3 Rank 25% Discount Pass is applied to the booking calculator below!'
            : 'You chose to save your referral winner reward pass for another booking.';
        return `<div class="surface-card p-4 mb-5 bg-emerald-50 border-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wide text-emerald-800">🏆 Weekly Referral Winner Reward &bull; ${activeRewardTitle}${esc(expiryText)}</div>
            <div class="text-sm font-bold text-zinc-900 mt-0.5">${activeRewardSub}</div>
          </div>
          <button type="button" data-action="toggle-free-day-mode" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">
            ${state.useFreeDayReward !== false ? 'Save Pass & Pay Normally' : 'Apply Winner Reward Pass'}
          </button>
        </div>`;
      })()}

      ${
        !(
          state.useFreeDayReward !== false &&
          (Number(currentUser?.freeLaundryDayCredits || 0) > 0 ||
            Number(currentUser?.referralDiscount50Credits || 0) > 0 ||
            Number(currentUser?.referralDiscount25Credits || 0) > 0)
        )
          ? `<div class="surface-card p-3.5 mb-5 flex flex-wrap items-center justify-between gap-3">
              ${
                state.appliedCoupon
                  ? `<div class="flex flex-wrap items-center gap-2 text-xs">
                      <span class="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold font-mono">✓ ${esc(state.appliedCoupon.code)}</span>
                      <span class="font-semibold text-zinc-800">${
                        state.appliedCoupon.discountType === 'percent'
                          ? `${state.appliedCoupon.discountValue}% off`
                          : state.appliedCoupon.discountType === 'flat'
                          ? `₹${fmtInr(state.appliedCoupon.discountValue)} off`
                          : `${state.appliedCoupon.discountValue} free cloth(es)`
                      }</span>
                      <span class="text-zinc-500">(Min ${state.appliedCoupon.minClothes || 1} cloth${Number(state.appliedCoupon.minClothes || 1) > 1 ? 'es' : ''}${Number(state.appliedCoupon.minAmount || 0) > 0 ? ` • Min ₹${fmtInr(state.appliedCoupon.minAmount)}` : ''} • ${state.appliedCoupon.remainingUses} member slot(s) left)</span>
                    </div>
                    <button type="button" data-action="remove-coupon" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Remove</button>`
                  : `<form id="applyCouponForm" class="flex flex-wrap items-center gap-2 w-full">
                      <span class="text-xs font-bold text-zinc-700 shrink-0">Have a coupon code?</span>
                      <input name="couponCode" value="${esc(state.couponInput || '')}" placeholder="e.g. HOSTEL20" class="flex-1 min-w-[140px] max-w-[220px] px-3 py-1.5 rounded-xl border border-[#e6e4df] text-xs font-mono uppercase bg-white"/>
                      <button type="submit" ${state.validatingCoupon ? 'disabled' : ''} class="btn-secondary px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50">${state.validatingCoupon ? 'Checking...' : 'Apply Coupon'}</button>
                      ${state.couponError ? `<span class="text-xs text-red-700 font-semibold">${esc(state.couponError)}</span>` : ''}
                    </form>`
              }
            </div>`
          : ''
      }

      ${
        state.user &&
        state.user.isFirstBookingEligible &&
        !state.appliedCoupon &&
        !(
          state.useFreeDayReward !== false &&
          (Number(currentUser?.freeLaundryDayCredits || 0) > 0 ||
            Number(currentUser?.referralDiscount50Credits || 0) > 0 ||
            Number(currentUser?.referralDiscount25Credits || 0) > 0)
        )
          ? `<div class="surface-card p-4 mb-5 bg-gradient-to-r from-[#fdf2ee] via-[#fff7f4] to-[#f4fbf6] border-[#f5d5c8] flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="w-9 h-9 rounded-xl bg-[#be4016] text-white inline-flex items-center justify-center shrink-0">
                  <i data-lucide="gift" class="w-4 h-4"></i>
                </span>
                <div>
                  <div class="text-xs font-extrabold uppercase tracking-wide text-[#be4016]">Welcome Offer Active &bull; Pay Less, Use More</div>
                  <div class="text-sm font-bold text-zinc-900">Get <span class="text-[#c84b20]">1 Cloth FREE (&minus;₹10)</span> automatically on your first booking of 2+ clothes!</div>
                </div>
              </div>
            </div>`
          : ''
      }

      ${
        state.paymentError
          ? `<div class="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start justify-between gap-3">
              <div class="text-sm text-red-800"><strong>Payment Error:</strong> ${esc(state.paymentError)}</div>
              <button data-action="clear-payment-error" class="text-red-700 font-bold text-base leading-none cursor-pointer">&times;</button>
            </div>`
          : ''
      }

      ${
        state.loadingHolders && state.cardHolders.length === 0
          ? renderSkeletonCards(4)
          : filtered.length === 0
          ? `<div class="surface-card p-10 text-center">
              <h3 class="font-bold text-zinc-900">No Matching Open Slots in ${esc(currentUser.hostel)}</h3>
              <p class="text-sm text-zinc-500 mt-1">All active ${esc(todayName)} card holders matching your filter currently have 0 remaining slots or paused availability.</p>
            </div>`
          : `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${visible
                .map((h, idx) => {
                  const rewardEnabled = state.useFreeDayReward !== false;
                  const freeCredits = Number(currentUser?.freeLaundryDayCredits || 0);
                  const d50Credits = Number(currentUser?.referralDiscount50Credits || 0);
                  const d25Credits = Number(currentUser?.referralDiscount25Credits || 0);
                  const usingFreeDay = Boolean(freeCredits > 0 && rewardEnabled);
                  const activeRefDiscountPct =
                    !usingFreeDay && rewardEnabled
                      ? d50Credits > 0
                        ? 50
                        : d25Credits > 0
                        ? 25
                        : 0
                      : 0;
                  const activeCoupon = !usingFreeDay && activeRefDiscountPct === 0 ? state.appliedCoupon : null;
                  const offerEligible = Boolean(
                    currentUser && currentUser.isFirstBookingEligible && !usingFreeDay && activeRefDiscountPct === 0 && !activeCoupon
                  );
                  const defaultCount = offerEligible && h.remainingSlots >= 2 ? 2 : Math.min(3, h.remainingSlots);
                  const count = Math.min(state.selectedClothes[h._id] || defaultCount, h.remainingSlots);
                  const pricing = calculateOrderPricing(count, {
                    applyFirstOffer: offerEligible,
                    referralDiscountPercent: activeRefDiscountPct,
                    coupon: activeCoupon,
                  });
                  const isPaying = state.payingHolderId === h._id;
                  return `
                    <div class="surface-card p-5 flex flex-col justify-between">
                      <div>
                        <div class="flex items-start justify-between gap-3">
                          <div>
                            <h3 class="font-bold text-base text-zinc-900">Verified Card Holder #${idx + 1}</h3>
                            <p class="text-xs text-zinc-500 mt-0.5">${esc(h.hostel)} • ID-Verified Student</p>
                          </div>
                          <span class="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold tabular-nums">${h.remainingSlots}/9 open</span>
                        </div>

                        <div class="mt-3.5 text-xs text-zinc-600">
                          Deposit Days: <strong class="text-zinc-900">${(h.depositDays || []).join(', ')}</strong>
                        </div>

                        <div class="mt-2 flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                          <span class="px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 font-medium">Holder's own: ${h.selfClothesToday}</span>
                          <span class="px-2 py-0.5 rounded bg-[#fdf2ee] text-[#be4016] font-medium">Booked: ${h.bookedByOthersToday}</span>
                          <span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold">Open: ${h.remainingSlots} / 9</span>
                        </div>

                        <div class="mt-2.5 flex items-center gap-1.5 text-xs text-zinc-400">
                          <i data-lucide="lock" class="w-3.5 h-3.5"></i>
                          <span>Name, room &amp; phone unlock only after payment &amp; acceptance</span>
                        </div>
                      </div>

                      <div class="mt-4 pt-4 border-t border-[#e6e4df]">
                        <div class="flex items-center justify-between gap-3 mb-3.5">
                          <div>
                            <label class="block text-xs font-semibold text-zinc-700 mb-1">Clothes (1–${h.remainingSlots})</label>
                            <select data-cloth-select="${h._id}" ${bookingClosed ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg border border-[#e6e4df] text-sm bg-white font-semibold tabular-nums disabled:opacity-50">
                              ${Array.from({ length: h.remainingSlots }, (_, i) => i + 1)
                                .map((n) => `<option value="${n}" ${n === count ? 'selected' : ''}>${n} cloth${n > 1 ? 'es' : ''}${offerEligible && n >= 2 ? ' (1st FREE)' : ''}</option>`)
                                .join('')}
                            </select>
                          </div>
                          <div class="text-right tabular-nums">
                            ${
                              usingFreeDay
                                ? `<div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold mb-1">🏆 Free 1-Day Pass (−₹${fmtInr(count * 10)})</div>
                                   <div class="text-xs text-zinc-500 line-through">Normal: ₹${fmtInr(pricing.totalAmount)}</div>
                                   <div class="text-lg font-extrabold text-emerald-700">Pay ₹0</div>`
                                : `${
                                    activeRefDiscountPct > 0
                                      ? `<div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold mb-1">${activeRefDiscountPct === 50 ? '🥈' : '🥉'} ${activeRefDiscountPct}% Winner Discount (−₹${fmtInr(pricing.discountAmount)})</div>`
                                      : pricing.couponCode
                                      ? `<div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold mb-1 font-mono">🏷 ${esc(pricing.couponCode)} (−₹${fmtInr(pricing.discountAmount)})</div>`
                                      : activeCoupon
                                      ? `<div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold mb-1">${esc(activeCoupon.code)} needs ${count < Number(activeCoupon.minClothes || 1) ? `${activeCoupon.minClothes}+ clothes` : `min ₹${fmtInr(activeCoupon.minAmount)}`}</div>`
                                      : pricing.freeClothes > 0
                                      ? `<div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-[11px] font-bold mb-1">🎁 1st Cloth FREE (−₹${fmtInr(pricing.discountAmount)})</div>`
                                      : ''
                                  }
                                  <div class="text-xs text-zinc-500">Wash: ₹${fmtInr(pricing.baseAmount)} + Fee &amp; GST: ₹${fmtInr(pricing.customerGatewayTotal ?? pricing.customerTotalFee)}</div>
                                  <div class="text-lg font-extrabold text-zinc-900">Pay ₹${fmtInr(pricing.totalAmount)}</div>`
                            }
                          </div>
                        </div>

                        ${
                          usingFreeDay
                            ? `<button
                                data-redeem-free-day-holder="${h._id}"
                                ${isPaying || bookingClosed ? 'disabled' : ''}
                                class="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                              >
                                ${!sched.isWithinServiceHours ? 'Service Closed (Opens 7:00 AM IST)' : bookingClosed ? 'Booking Closed (6:15 PM IST Cutoff)' : isPaying ? 'Claiming Free Day...' : `Claim Free 1-Day Laundry (${count} cloth${count > 1 ? 'es' : ''} • ₹0)`}
                              </button>`
                            : pricing.totalAmount <= 0
                            ? `<button
                                data-pay-holder="${h._id}"
                                data-pay-count="${count}"
                                ${isPaying || bookingClosed ? 'disabled' : ''}
                                class="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                              >
                                ${!sched.isWithinServiceHours ? 'Service Closed (Opens 7:00 AM IST)' : bookingClosed ? 'Booking Closed (6:15 PM IST Cutoff)' : isPaying ? 'Confirming Free Booking...' : `Confirm Free Booking (${count} cloth${count > 1 ? 'es' : ''} • ₹0)`}
                              </button>`
                            : `<button
                                data-pay-holder="${h._id}"
                                data-pay-count="${count}"
                                ${isPaying || bookingClosed ? 'disabled' : ''}
                                class="btn-primary w-full py-2.5 text-sm cursor-pointer"
                              >
                                ${!sched.isWithinServiceHours ? 'Service Closed (Opens 7:00 AM IST)' : bookingClosed ? 'Booking Closed (6:15 PM IST Cutoff)' : isPaying ? 'Opening Cashfree Checkout...' : `Pay ₹${fmtInr(pricing.totalAmount)} &amp; Confirm Booking`}
                              </button>`
                        }
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
            ${
              remainingMore > 0
                ? `<div class="mt-5 text-center" data-virtual-sentinel="search">
                    <button data-action="load-more-holders" class="btn-secondary px-5 py-2.5 text-xs font-bold cursor-pointer">
                      Show More Card Holders (${remainingMore} remaining)
                    </button>
                  </div>`
                : ''
            }`
      }
    </div>
  `;
}

      function renderSelfieReviewBanner(user) {
        if (!user || user.isAdmin || !user.isVerified || user.verificationStatus !== 'pending_review') {
          return '';
        }
        return `
          <div class="mb-4 px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900">
            <div>
              <strong>Provisional Access Active:</strong> Thanks for choosing LaundryShare! You can explore &amp; order right away while Admin reviews your live selfie.
            </div>
            <span class="px-2 py-0.5 rounded-full bg-white border border-sky-200 text-[10px] font-bold text-sky-800">SELFIE IN REVIEW</span>
          </div>
        `;
      }

      function renderPasswordSetupBanner() {
        return '';
      }

      function renderFirstOrderFeedbackBanner(myBookings) {
        if (!state.user || state.user.hasSubmittedFeedback || !Array.isArray(myBookings) || myBookings.length === 0) {
          return '';
        }
        return `
          <div class="mb-5 p-4 rounded-2xl bg-[#fdf2ee] border border-[#f5d5c8] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="text-xs font-bold text-[#be4016]">First Order Feedback — Help Us Improve LaundryShare</div>
              <div class="text-xs text-zinc-700 mt-0.5">Thanks for placing your laundry booking! Share a quick rating and tell us what we should improve.</div>
            </div>
            <button data-action="open-feedback-modal" class="btn-primary px-3.5 py-2 text-xs cursor-pointer">Give Feedback</button>
          </div>
        `;
      }

      function renderWinnerRewardBanner(user) {
        if (!user || user.isAdmin) return '';
        const c1 = Number(user.freeLaundryDayCredits || 0);
        const c2 = Number(user.referralDiscount50Credits || 0);
        const c3 = Number(user.referralDiscount25Credits || 0);
        if (c1 + c2 + c3 <= 0) return '';
        const activeList = Array.isArray(user.activeRewardCoupons) ? user.activeRewardCoupons : [];
        const soonest = activeList[0] || null;
        const expiryNote = soonest?.expiresAt
          ? `Expires in ${formatCouponExpiry(soonest.expiresAt)} • Daily reminder email sent until claimed`
          : 'Valid for 7 days from award • Daily reminder email sent until claimed';
        const parts = [];
        if (c1 > 0) parts.push(`🥇 ${c1}× 1 Day FREE Laundry (₹0)`);
        if (c2 > 0) parts.push(`🥈 ${c2}× 50% Discount`);
        if (c3 > 0) parts.push(`🥉 ${c3}× 25% Discount`);
        return `
          <div class="mb-4 p-4 rounded-xl bg-gradient-to-r from-[#fdf2ee] via-[#fffaf7] to-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wide text-[#be4016]">🎉 You Won Referral Rewards!</div>
              <div class="text-xs sm:text-sm font-bold text-zinc-900 mt-0.5">${parts.join(' • ')}</div>
              <div class="text-[11px] font-semibold text-amber-800 mt-0.5">⏰ ${esc(expiryNote)}</div>
            </div>
            <button type="button" data-action="claim-referral-reward" class="btn-primary px-4 py-2 text-xs cursor-pointer">Claim Your Benefit →</button>
          </div>
        `;
      }

      function renderSupportTicketsSection() {
        const tickets = state.tickets || [];
        return `
          <div class="mt-8 pt-6 border-t border-[#e6e4df] space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-bold text-zinc-900">Help, Queries &amp; Support Tickets</h3>
                <p class="text-xs text-zinc-500 mt-0.5">Payment, refund, payout, referral reward, slot, or account queries go straight to Admin.</p>
              </div>
              <button data-action="open-ticket-modal" class="btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer">+ Submit Query / Ticket</button>
            </div>
            ${
              tickets.length === 0
                ? `<div class="surface-card p-6 text-center text-xs text-zinc-500">No support tickets raised yet.</div>`
                : `<div class="space-y-2.5">
                    ${tickets
                      .map((t) => {
                        const tMeta = TICKET_STATUS_META[t.status] || TICKET_STATUS_META.open;
                        return `
                          <div class="surface-card p-4 space-y-2">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="font-bold text-sm text-zinc-900">${esc(t.subject)}</span>
                                <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tMeta.bg} ${tMeta.border} ${tMeta.text}">${tMeta.label}</span>
                                <span class="text-[11px] text-zinc-500">${esc(t.category)}</span>
                              </div>
                              <span class="text-[11px] text-zinc-400 tabular-nums">${new Date(t.createdAt).toLocaleDateString()}</span>
                            </div>
                            <p class="text-xs text-zinc-600">${esc(t.description)}</p>
                            ${
                              t.adminReply
                                ? `<div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"><strong>Admin Reply:</strong> ${esc(t.adminReply)}</div>`
                                : ''
                            }
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
            }
          </div>
        `;
      }

      function renderDashboardReferralNamesSection(user) {
        if (!user || user.isAdmin) return '';
        const details = user.referralDetails || state.referralLeaderboard?.me || state.myReferralStats || null;
        const qualified = Array.isArray(details?.qualifiedReferrals) ? details.qualifiedReferrals : [];
        const pending = Array.isArray(details?.pendingReferrals) ? details.pendingReferrals : [];
        const referredByName = details?.referredByName || '';
        const refActive = state.config.referralProgramActive !== false;
        if (!refActive && qualified.length === 0 && pending.length === 0 && !referredByName) {
          return '';
        }

        return `
          <div class="mt-8 pt-6 border-t border-[#e6e4df] space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-bold text-zinc-900">My Referrals (${qualified.length} Qualified • ${pending.length} Pending)</h3>
                <p class="text-xs text-zinc-500 mt-0.5">
                  Students who joined with your referral link.${referredByName ? ` You were referred by <strong class="text-zinc-800">${esc(referredByName)}</strong>.` : ''}
                </p>
              </div>
              ${
                refActive
                  ? `<button data-nav="leaderboard" class="btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer">🏆 Share Link &amp; Leaderboard →</button>`
                  : ''
              }
            </div>
            ${
              qualified.length === 0 && pending.length === 0
                ? `<div class="surface-card p-5 text-xs text-zinc-500">No referrals yet. Share your link from the <strong>🏆 Leaderboard</strong> tab — once a friend completes their 1st booking (or uploads their 1st open slots as a Card Holder), their name appears here.</div>`
                : `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="surface-card p-4 space-y-2">
                      <div class="text-xs font-bold text-emerald-800">1st Booking Done (+1 pt each) — ${qualified.length}</div>
                      ${
                        qualified.length === 0
                          ? `<div class="text-xs text-zinc-400">None qualified yet.</div>`
                          : `<div class="space-y-1.5">
                              ${qualified
                                .map(
                                  (r) => `<div class="flex items-center justify-between gap-2 text-xs py-1 border-b border-zinc-100 last:border-0">
                                    <span class="font-semibold text-zinc-900">${esc(r.name)}</span>
                                    <span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">${esc(r.hostel)} • Qualified</span>
                                  </div>`
                                )
                                .join('')}
                            </div>`
                      }
                    </div>
                    <div class="surface-card p-4 space-y-2">
                      <div class="text-xs font-bold text-amber-800">Joined, Awaiting 1st Booking — ${pending.length}</div>
                      ${
                        pending.length === 0
                          ? `<div class="text-xs text-zinc-400">No pending referrals.</div>`
                          : `<div class="space-y-1.5">
                              ${pending
                                .map(
                                  (r) => `<div class="flex items-center justify-between gap-2 text-xs py-1 border-b border-zinc-100 last:border-0">
                                    <span class="font-semibold text-zinc-900">${esc(r.name)}</span>
                                    <span class="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">${esc(r.hostel)} • Pending</span>
                                  </div>`
                                )
                                .join('')}
                            </div>`
                      }
                    </div>
                  </div>`
            }
          </div>
        `;
      }

      function renderRequesterDashboard() {
        const user = state.user;
        const myBookings = state.bookings.filter((b) => String(b.requesterId) === String(user._id));
        const sched = getClientScheduleStatus();
        const bookingClosed = !sched.isBookingOpenToday;

        return `
          <div class="fade-in">
            ${renderSelfieReviewBanner(user)}
            ${renderPasswordSetupBanner()}
            ${renderWinnerRewardBanner(user)}
            ${renderFirstOrderFeedbackBanner(myBookings)}
            ${
              !sched.isWithinServiceHours
                ? `<div class="mb-4 p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3">
                    <i data-lucide="moon" class="w-4 h-4 text-amber-700 shrink-0 mt-0.5"></i>
                    <div class="text-xs text-amber-950 leading-relaxed">
                      <strong>Laundry service has closed for today. Please come back in the morning.</strong> Daily hours are <strong>7:00 AM – 7:00 PM IST</strong> (deposit booking closes <strong>6:15 PM IST</strong>). Your old &amp; existing bookings remain visible below.
                    </div>
                  </div>`
                : bookingClosed
                ? `<div class="mb-4 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
                    <i data-lucide="clock" class="w-4 h-4 text-red-700 shrink-0 mt-0.5"></i>
                    <div class="text-xs text-red-900 leading-relaxed">
                      <strong>Deposit Booking Closed After 6:15 PM IST:</strong> Booking of deposit closes daily at <strong>6:15 PM IST</strong>. No one can book after 6:15 PM — please come back tomorrow at <strong>7:00 AM IST</strong>. Your existing bookings remain visible below.
                    </div>
                  </div>`
                : ''
            }
            <div class="flex flex-wrap items-end justify-between gap-3 mb-6">
              <div>
                <h2 class="text-2xl font-extrabold text-zinc-900">My Laundry Bookings</h2>
                <p class="text-sm text-zinc-500 mt-0.5">Track every stage from payment to deposit proof and pickup confirmation. Daily hours: <strong>7:00 AM – 7:00 PM IST</strong> (deposit booking closes <strong>6:15 PM IST</strong>).</p>
              </div>
              <div class="flex flex-wrap gap-2">
                <button data-action="open-ticket-modal" class="btn-secondary px-3.5 py-2.5 text-sm cursor-pointer">Raise a Ticket</button>
                <button data-nav="search" class="${bookingClosed ? 'btn-secondary' : 'btn-primary'} px-4 py-2.5 text-sm cursor-pointer">${!sched.isWithinServiceHours ? 'View Slots (Closed Today)' : bookingClosed ? 'Booking Closed After 6:15 PM' : `+ Find ${esc(user.hostel)} Card Holders`}</button>
              </div>
            </div>

            ${
              myBookings.length === 0
                ? `<div class="surface-card p-10 text-center">
                    <h3 class="font-bold text-zinc-900">No bookings yet</h3>
                    <p class="text-sm text-zinc-500 mt-1 mb-4">Find a verified card holder in ${esc(user.hostel)} to book 1–9 clothes at ₹10/cloth (open daily 7:00 AM – 6:15 PM IST).</p>
                    <button data-nav="search" ${bookingClosed ? 'disabled' : ''} class="btn-primary px-4 py-2 text-sm cursor-pointer">${!sched.isWithinServiceHours ? 'Service Closed (Opens 7:00 AM IST)' : bookingClosed ? 'Booking Closed (6:15 PM Cutoff)' : 'Browse Card Holders'}</button>
                  </div>`
                : `<div class="space-y-4">
                    ${myBookings
                      .map((b) => {
                        const ch = b.cardHolder || {};
                        const meta = STATUS_META[b.status] || STATUS_META.accepted;
                        const rawStep = b.status === 'pending' ? 0 : STEPS.indexOf(b.status);
                        const stepIdx = rawStep;

                        return `
                          <div class="surface-card p-5">
                            <div class="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div class="flex flex-wrap items-center gap-2">
                                  <span class="font-display font-extrabold text-base text-zinc-900 tabular-nums">${b.clothCount} Cloth${b.clothCount > 1 ? 'es' : ''} — ₹${fmtInr(b.totalAmount)}</span>
                                  ${b.isFreeDayReward ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">🏆 Free 1-Day Winner Pass</span>` : Number(b.referralDiscountPercent || 0) > 0 && Number(b.referralDiscountPercent || 0) < 100 ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">${Number(b.referralDiscountPercent) === 50 ? '🥈' : '🥉'} ${Number(b.referralDiscountPercent)}% Winner Discount (−₹${fmtInr(b.discountAmount || 0)})</span>` : b.couponCode ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">🏷 ${esc(b.couponCode)} (−₹${fmtInr(b.discountAmount || 0)})</span>` : b.freeClothes > 0 ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fdf2ee] text-[#be4016] border border-[#f5d5c8]">🎁 ${b.freeClothes} Cloth FREE (−₹${fmtInr(b.discountAmount || b.freeClothes * 10)})</span>` : ''}
                                  ${(b.customerFee || b.customerGst) ? `<span class="text-[11px] text-zinc-500 tabular-nums">(Wash ₹${fmtInr(b.baseAmount !== undefined ? b.baseAmount : (b.clothCount - (b.freeClothes || 0)) * 10)} + Fee/GST ₹${fmtInr((b.customerFee || 0) + (b.customerGst || 0))})</span>` : ''}
                                  <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.bg} ${meta.border} ${meta.text}">${meta.label}</span>
                                  ${b.isOverdue ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">OVERDUE</span>` : ''}
                                </div>
                                <div class="text-xs text-zinc-600 mt-1.5">
                                  Card Holder: <strong class="text-zinc-900">${esc(ch.name)}</strong> (${esc(ch.hostel)}${ch.roomNumber ? `, Room ${esc(ch.roomNumber)}` : ''})
                                </div>
                                <div class="text-xs text-zinc-600 mt-0.5">
                                  Phone: ${ch.mobileNumber ? `<strong class="text-zinc-900 tabular-nums">${esc(ch.mobileNumber)}</strong>` : `<em class="text-zinc-400">Hidden until paid</em>`}
                                </div>
                              </div>

                              <div class="text-right text-xs text-zinc-500 space-y-0.5 tabular-nums">
                                <div>Booked: ${new Date(b.createdAt).toLocaleDateString()}</div>
                                ${b.expectedReturnDate ? `<div>Return By: <strong class="text-zinc-900">${new Date(b.expectedReturnDate).toLocaleDateString()}</strong> (${b.extendCount}/2 ext.)</div>` : ''}
                                <div>Cashfree: <span class="font-semibold ${b.paymentStatus === 'PAID' ? 'text-emerald-700' : 'text-zinc-700'}">${esc(b.paymentStatus)}</span></div>
                              </div>
                            </div>

                            ${
                              stepIdx >= 0
                                ? `<div class="grid grid-cols-4 gap-1.5 mt-4">
                                    ${STEPS.map((s, idx) => `
                                      <div class="text-center py-1.5 px-1 rounded-lg text-[11px] font-semibold capitalize border ${
                                        idx <= stepIdx ? 'bg-[#fdf2ee] text-[#be4016] border-[#f5d5c8]' : 'bg-[#f9f8f6] text-zinc-400 border-[#e6e4df]'
                                      }">${s === 'accepted' ? 'paid & confirmed' : s}</div>
                                    `).join('')}
                                  </div>`
                                : ''
                            }

                            ${
                              b.depositPhoto || b.returnPhoto
                                ? `<div class="flex flex-wrap gap-3 mt-4">
                                    ${b.depositPhoto ? `<div><div class="text-[11px] font-semibold text-zinc-500 mb-1">Deposit Proof</div><img loading="lazy" decoding="async" src="${b.depositPhoto}" alt="Deposit proof" class="h-24 rounded-lg border border-[#e6e4df]"/></div>` : ''}
                                    ${b.returnPhoto ? `<div><div class="text-[11px] font-semibold text-zinc-500 mb-1">Return Proof</div><img loading="lazy" decoding="async" src="${b.returnPhoto}" alt="Return proof" class="h-24 rounded-lg border border-[#e6e4df]"/></div>` : ''}
                                  </div>`
                                : ''
                            }

                            ${b.reportReason ? `<div class="mt-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800"><strong>Dispute:</strong> ${esc(b.reportReason)}</div>` : ''}

                            <div class="flex flex-wrap gap-2 mt-4">
                              ${b.status === 'returned' ? `<button data-confirm-receipt="${b._id}" class="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">Confirm Receipt (Paid via Cashfree)</button>` : ''}
                              ${(b.status === 'deposited' || b.status === 'returned') && b.extendCount < 2 ? `<button data-extend-booking="${b._id}" class="btn-secondary px-3 py-2 text-xs cursor-pointer">Extend Return (+2 Days)</button>` : ''}
                              ${b.status === 'pending' || b.status === 'accepted' ? `<button data-cancel-booking="${b._id}" class="btn-secondary px-3 py-2 text-xs cursor-pointer">Cancel &amp; Refund</button>` : ''}
                              ${b.status !== 'disputed' && b.status !== 'cancelled' ? `<button data-report-booking="${b._id}" class="px-3 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer">Report Issue</button>` : ''}
                            </div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
            }
            ${renderDashboardReferralNamesSection(user)}
            ${renderSupportTicketsSection()}
          </div>
        `;
      }

      function renderCardHolderDashboard() {
        const user = state.user;
        const myRequests = state.bookings.filter((b) => String(b.cardHolderId) === String(user._id));
        const bookedToday = Number(user.bookedByOthersToday || 0);
        const selfClothesToday = Number(user.selfClothesToday || 0);
        const maxSelfClothes = Math.max(0, 9 - bookedToday);
        const remainingToday = Math.max(0, 9 - selfClothesToday - bookedToday);
        const todayName = user.todayWeekdayIST || state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
        const todayIST = user.todayIST || state.config.todayIST || '';
        const depositDays = Array.isArray(user.depositDays) ? user.depositDays : [];
        const isDepositDayToday = depositDays.includes(todayName);
        const uploadedToday = Boolean(
          user.uploadedToday === true || (todayIST && user.selfClothesDate === todayIST)
        );
        const effectiveAvailable = Boolean(user.isAvailable && isDepositDayToday && uploadedToday);
        const depositDaysLabel = depositDays.join(' & ') || 'your deposit days';
        const rates = getFeeRates();
        const earnings = roundMoney(
          myRequests
            .filter((b) => b.status === 'confirmed' || b.paymentStatus === 'PAID')
            .reduce(
              (sum, b) =>
                sum + Number(b.cardHolderEarning !== undefined ? b.cardHolderEarning : Number(b.clothCount || 0) * 8),
              0
            )
        );

        return `
          <div class="fade-in space-y-5">
            ${renderSelfieReviewBanner(user)}
            ${renderWinnerRewardBanner(user)}
            ${
              !user.upiId
                ? `<div class="p-4 rounded-2xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div class="text-xs font-bold text-red-800">UPI ID Required for Card Holders</div>
                      <div class="text-xs text-red-700 mt-0.5">You must set a valid UPI ID before enabling availability or receiving laundry bookings and exact payouts.</div>
                    </div>
                    <button data-action="edit-upi" class="btn-primary px-3.5 py-2 text-xs cursor-pointer">Add Mandatory UPI ID</button>
                  </div>`
                : ''
            }
            ${
              !getClientScheduleStatus().isWithinServiceHours
                ? `<div class="p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3">
                    <i data-lucide="moon" class="w-4 h-4 text-amber-700 shrink-0 mt-0.5"></i>
                    <div class="text-xs text-amber-950 leading-relaxed">
                      <strong>Laundry service has closed for today. Please come back in the morning.</strong> Daily hours are <strong>7:00 AM – 7:00 PM IST</strong> (deposit booking closes <strong>6:15 PM IST</strong>). Your existing bookings and earnings remain visible below.
                    </div>
                  </div>`
                : !getClientScheduleStatus().isBookingOpenToday
                ? `<div class="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
                    <i data-lucide="clock" class="w-4 h-4 text-red-700 shrink-0 mt-0.5"></i>
                    <div class="text-xs text-red-900 leading-relaxed">
                      <strong>Deposit Booking Closed After 6:15 PM IST:</strong> No new deposit bookings can be placed after 6:15 PM IST. Existing orders remain visible below.
                    </div>
                  </div>`
                : ''
            }
            <div class="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 class="text-2xl font-extrabold text-zinc-900">Card Holder Dashboard</h2>
                <p class="text-sm text-zinc-500 mt-0.5">Serving <strong>${esc(user.hostel)}</strong> students • Card <span class="font-mono text-zinc-700">${esc(user.laundryCardNumber)}</span> • Service: <strong>7:00 AM – 7:00 PM IST</strong> (Deposit booking closes <strong>6:15 PM</strong>)</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <span class="px-2.5 py-1 rounded-lg bg-white border border-[#e6e4df] text-zinc-700">
                  Payout UPI: <strong class="font-mono text-zinc-900">${esc(user.upiId || 'Not set')}</strong>
                </span>
                <button data-action="edit-upi" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">${user.upiId ? 'Change UPI' : 'Add UPI ID'}</button>
                <button data-action="open-ticket-modal" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Raise a Ticket</button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div class="surface-card p-5">
                <div class="text-xs font-medium text-zinc-500">Availability Status</div>
                ${
                  !isDepositDayToday
                    ? `<div class="text-lg font-extrabold text-zinc-700 mt-1">Auto-Paused (Non-Deposit Day)</div>
                       <div class="text-xs text-zinc-500 mt-0.5 mb-3.5 tabular-nums">Locked today (${esc(todayName)}) • Unlocks on ${esc(depositDaysLabel)}</div>
                       <button disabled class="btn-secondary px-3 py-1.5 text-xs opacity-50 cursor-not-allowed">Locked Today</button>`
                    : !uploadedToday
                    ? `<div class="text-lg font-extrabold text-amber-700 mt-1">Auto-Paused (Upload Today to Turn ON)</div>
                       <div class="text-xs text-zinc-500 mt-0.5 mb-3.5">Confirm your own clothes for today below first to avoid accidental bookings.</div>
                       <button data-action="confirm-today-upload" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">Upload 0 Clothes &amp; Turn ON Today</button>`
                    : effectiveAvailable
                    ? `<div class="text-lg font-extrabold text-emerald-700 mt-1">Accepting Bookings (Auto-ON for Today)</div>
                       <div class="text-xs text-zinc-500 mt-0.5 mb-3.5 tabular-nums">${remainingToday}/9 shared slots left today (${esc(todayName)})</div>
                       <button data-action="toggle-availability" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Turn Availability OFF</button>`
                    : `<div class="text-lg font-extrabold text-zinc-900 mt-1">Paused Manually</div>
                       <div class="text-xs text-zinc-500 mt-0.5 mb-3.5 tabular-nums">Today's count uploaded (${selfClothesToday} own) • ${remainingToday}/9 shared slots left</div>
                       <button data-action="toggle-availability" class="btn-primary px-3 py-1.5 text-xs cursor-pointer">Turn Availability ON</button>`
                }
              </div>

              <div class="surface-card p-5">
                <div class="text-xs font-medium text-zinc-500">Net Earnings (₹8/cloth − ${rates.cardHolderFeePercent}% &amp; GST)</div>
                <div class="text-3xl font-extrabold text-emerald-700 mt-1 tabular-nums">₹${fmtInr(earnings)}</div>
                <div class="text-xs text-zinc-500 mt-1">Paid to <span class="font-mono text-zinc-700">${esc(user.upiId || 'your UPI ID')}</span></div>
              </div>

              <div class="surface-card p-5">
                <div class="flex items-center justify-between gap-2 mb-2.5">
                  <div class="text-xs font-semibold text-zinc-700">2 Weekly Deposit Days</div>
                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-bold">
                    <i data-lucide="lock" class="w-3 h-3"></i> Fixed
                  </span>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  ${VALID_DAYS.map((day) => {
                    const sel = depositDays.includes(day);
                    return `<span class="px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      sel ? 'bg-[#d94e1f] text-white border-[#d94e1f]' : 'bg-[#f9f8f6] text-zinc-400 border-[#e6e4df]'
                    }">${day.slice(0, 3)}</span>`;
                  }).join('')}
                </div>
                <div class="text-[11px] text-zinc-400 mt-2">Permanently locked once fixed.</div>
              </div>
            </div>

            <div class="surface-card p-5">
              <div class="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 class="text-sm font-bold text-zinc-900">My Own Clothes Today (9-Cloth Card Limit)</h3>
                  <p class="text-xs text-zinc-500 mt-0.5">${
                    !isDepositDayToday
                      ? `Today (${esc(todayName)}) is not a deposit day. This section unlocks automatically on ${esc(depositDaysLabel)}.`
                      : uploadedToday
                      ? 'Uploaded for today — availability auto-turns ON for your deposit day and auto-pauses at midnight IST.'
                      : 'Upload how many of your own clothes you are depositing today (+ / − or Upload 0) to automatically turn Availability ON.'
                  }</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  ${
                    !isDepositDayToday
                      ? `<span class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-700">
                          <i data-lucide="lock" class="w-3.5 h-3.5"></i> Locked Today (${esc(todayName)}) — Unlocks on ${esc(depositDaysLabel)}
                        </span>`
                      : user.selfClothesLocked
                      ? `<span class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-700">
                          <i data-lucide="lock" class="w-3.5 h-3.5"></i> Fixed at ${selfClothesToday} clothes for ${esc(todayName)} (Cannot Edit)
                        </span>`
                      : `<button data-self-delta="-1" ${selfClothesToday <= 0 ? 'disabled' : ''} class="btn-secondary w-9 h-9 text-base cursor-pointer disabled:opacity-40">−</button>
                         <div class="min-w-[82px] text-center px-3 py-1.5 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] tabular-nums">
                           <div class="text-lg font-extrabold text-zinc-900 leading-none">${selfClothesToday}</div>
                           <div class="text-[10px] font-semibold text-zinc-500 mt-0.5">my clothes</div>
                         </div>
                         <button data-self-delta="1" ${selfClothesToday >= maxSelfClothes ? 'disabled' : ''} class="btn-secondary w-9 h-9 text-base cursor-pointer disabled:opacity-40">+</button>
                         ${
                           !uploadedToday
                             ? `<button data-action="confirm-today-upload" class="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">Upload ${selfClothesToday} &amp; Turn ON</button>`
                             : ''
                         }
                         <button data-action="lock-self-clothes" class="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer">Fix for Today</button>`
                  }
                </div>
              </div>

              <div class="mt-4">
                <div class="grid grid-cols-9 gap-1.5">
                  ${Array.from({ length: 9 }, (_, idx) => {
                    if (idx < selfClothesToday) return `<div title="Your own cloth" class="h-2.5 rounded-full bg-zinc-800"></div>`;
                    if (idx < selfClothesToday + bookedToday) return `<div title="Booked by requester" class="h-2.5 rounded-full bg-[#d94e1f]"></div>`;
                    return `<div title="Open for sharing" class="h-2.5 rounded-full bg-emerald-500"></div>`;
                  }).join('')}
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 mt-2.5 text-xs tabular-nums">
                  <div class="flex flex-wrap items-center gap-3 text-zinc-600">
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-zinc-800"></span>My Clothes: <strong>${selfClothesToday}</strong></span>
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#d94e1f]"></span>Booked: <strong>${bookedToday}</strong></span>
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>Open: <strong class="text-emerald-700">${remainingToday}</strong></span>
                  </div>
                  ${
                    !isDepositDayToday
                      ? `<span class="text-zinc-500 font-medium">Locked today (${esc(todayName)}) — unlocks on ${esc(depositDaysLabel)}</span>`
                      : remainingToday === 0
                      ? `<span class="text-amber-700 font-semibold">0 slots left — hidden from search</span>`
                      : `<span class="text-zinc-500">Up to ${remainingToday} clothes shown to ${esc(user.hostel)}</span>`
                  }
                </div>
              </div>
            </div>

            <div class="space-y-3">
              <h3 class="text-base font-bold text-zinc-900">Incoming &amp; Active Orders</h3>
              ${
                myRequests.length === 0
                  ? `<div class="surface-card p-8 text-center text-sm text-zinc-500">No orders yet.</div>`
                  : myRequests
                      .map((b) => {
                        const req = b.requester || {};
                        const meta = STATUS_META[b.status] || STATUS_META.accepted;
                        const netEarn = b.cardHolderEarning !== undefined ? b.cardHolderEarning : b.clothCount * 8;
                        const settledAmt = b.payoutAmount && b.payoutAmount > 0 ? b.payoutAmount : netEarn;
                        const chFeeSum = roundMoney((b.cardHolderFee || 0) + (b.cardHolderGst || 0));
                        return `
                          <div class="surface-card p-5">
                            <div class="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div class="flex flex-wrap items-center gap-2">
                                  <span class="font-bold text-zinc-900 tabular-nums">${b.clothCount} Cloth${b.clothCount > 1 ? 'es' : ''} — You Earn ₹${fmtInr(netEarn)}</span>
                                  ${b.isFreeDayReward ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">🏆 Free 1-Day Winner Order</span>` : Number(b.referralDiscountPercent || 0) > 0 && Number(b.referralDiscountPercent || 0) < 100 ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">${Number(b.referralDiscountPercent) === 50 ? '🥈' : '🥉'} ${Number(b.referralDiscountPercent)}% Winner Discount</span>` : b.freeClothes > 0 ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fdf2ee] text-[#be4016] border border-[#f5d5c8]">🎁 1st Booking (${b.freeClothes} free)</span>` : ''}
                                  ${chFeeSum > 0 ? `<span class="text-[11px] text-zinc-500 tabular-nums">(Gross ₹${fmtInr(b.grossCardHolderEarning !== undefined ? b.grossCardHolderEarning : (b.clothCount - (b.freeClothes || 0)) * 8)} − Fee/GST ₹${fmtInr(chFeeSum)})</span>` : ''}
                                  <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.bg} ${meta.border} ${meta.text}">${meta.label}</span>
                                  ${b.isOverdue ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">OVERDUE</span>` : ''}
                                </div>
                                <div class="text-xs text-zinc-600 mt-1">Requester: <strong>${esc(req.name)}</strong> (${esc(req.hostel)}${req.roomNumber ? `, Room ${esc(req.roomNumber)}` : ''})</div>
                                <div class="text-xs text-zinc-600 mt-0.5">Contact: ${req.mobileNumber ? `<strong class="text-zinc-900 tabular-nums">${esc(req.mobileNumber)}</strong>` : `<em class="text-zinc-400">Hidden until paid</em>`}</div>
                              </div>
                              <div class="text-right text-xs text-zinc-500 tabular-nums">
                                <div>Cashfree: <strong class="text-emerald-700">${esc(b.paymentStatus)}</strong></div>
                                <div>Payout: <strong class="${b.payoutStatus === 'PAID_OUT' ? 'text-emerald-700' : 'text-amber-700'}">${b.payoutStatus === 'PAID_OUT' ? `Paid ₹${fmtInr(settledAmt)} to UPI` : b.payoutStatus === 'REFUNDED' ? 'Refunded' : 'After confirmation'}</strong></div>
                                ${b.expectedReturnDate ? `<div>Return by: ${new Date(b.expectedReturnDate).toLocaleDateString()}</div>` : ''}
                              </div>
                            </div>

                            <div class="flex flex-wrap gap-2 mt-4">
                              ${(b.status === 'pending' || b.status === 'accepted') ? `<button data-open-proof="deposited" data-booking-id="${b._id}" class="btn-primary px-3.5 py-2 text-xs cursor-pointer">Upload Deposit Photo &amp; Mark Deposited</button><button data-cancel-booking="${b._id}" class="btn-secondary px-3 py-2 text-xs cursor-pointer">Cancel Before Deposit &amp; Refund</button>` : ''}
                              ${b.status === 'deposited' ? `<button data-open-proof="returned" data-booking-id="${b._id}" class="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">Upload Return Photo &amp; Mark Ready</button>` : ''}
                              ${b.status !== 'disputed' && b.status !== 'cancelled' ? `<button data-report-booking="${b._id}" class="px-3 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer">Report Issue</button>` : ''}
                            </div>
                          </div>
                        `;
                      })
                      .join('')
              }
            </div>
            ${renderDashboardReferralNamesSection(user)}
            ${renderSupportTicketsSection()}
          </div>
        `;
      }


      function renderSetPasswordGate() {
        return `
          <div class="max-w-md mx-auto mt-6 surface-card p-7 fade-in space-y-4">
            <div class="inline-flex items-center px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-800 text-xs font-bold">
              Mandatory Security Step — Cannot Skip
            </div>
            <h2 class="text-xl font-extrabold text-zinc-900">Set Your Login Password</h2>
            <p class="text-xs text-zinc-600 leading-relaxed">A password is required for every account so you can always sign in cleanly with Email &amp; Password without cross-tab delays or Google auth failures.</p>
            <form id="setPasswordForm" class="space-y-3">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">New Password * (min 6 chars)</label>
                <input name="newPassword" type="password" minlength="6" required placeholder="Create password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Confirm Password *</label>
                <input name="confirmPassword" type="password" minlength="6" required placeholder="Re-enter password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
              </div>
              <button type="submit" class="btn-primary w-full py-2.5 text-sm cursor-pointer">Save Mandatory Password &amp; Continue</button>
            </form>
          </div>
        `;
      }

      function renderPaymentFailedPage() {
        const fp = state.failedPayment || {};
        return `
          <div class="max-w-lg mx-auto mt-8 surface-card p-8 text-center space-y-4 fade-in">
            <div class="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto">
              <i data-lucide="alert-circle" class="w-6 h-6"></i>
            </div>
            <div class="inline-flex items-center px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-800 text-xs font-bold">
              Payment Not Completed
            </div>
            <h1 class="text-2xl font-extrabold text-zinc-900">Payment Failed or Cancelled</h1>
            <p class="text-sm text-zinc-600">${esc(fp.error || 'Your Cashfree payment was not verified. No laundry booking was created.')}</p>
            <div class="p-4 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] text-xs text-left space-y-1.5 tabular-nums">
              ${fp.orderId ? `<div>Order ID: <span class="font-mono font-semibold text-zinc-900">${esc(fp.orderId)}</span></div>` : ''}
              ${fp.amount ? `<div>Amount: <strong class="text-zinc-900">₹${fmtInr(fp.amount)}</strong> (${fp.clothCount || 1} cloth${Number(fp.clothCount) > 1 ? 'es' : ''})</div>` : ''}
              <div>Server Status: <strong class="text-red-700">${esc(fp.status || 'FAILED')}</strong></div>
              <div class="text-zinc-500 pt-1">If money was debited by UPI/bank for a failed order, Cashfree automatically refunds within 5–7 business days.</div>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              ${
                fp.orderId && state.user
                  ? `<button data-action="recheck-failed-payment" class="btn-primary px-5 py-2.5 text-sm cursor-pointer">Re-check Order Status</button>`
                  : ''
              }
              ${
                fp.cardHolderId && state.user
                  ? `<button data-action="retry-failed-payment" class="${fp.orderId ? 'btn-secondary' : 'btn-primary'} px-5 py-2.5 text-sm cursor-pointer">Retry Payment via Cashfree</button>`
                  : ''
              }
              <button data-nav="${state.user ? 'search' : 'login'}" class="btn-secondary px-4 py-2.5 text-sm cursor-pointer">${state.user ? 'Find Card Holders' : 'Sign In'}</button>
              <button data-nav="${state.user ? defaultViewForUser(state.user) : 'home'}" class="btn-secondary px-4 py-2.5 text-sm cursor-pointer">${state.user ? 'My Dashboard' : 'Home'}</button>
            </div>
          </div>
        `;
      }

      function renderAnnualUpdate() {
        const user = state.user;
        const af = state.annualForm;
        const hostelVal = af.hostel || user.hostel;
        const roomVal = af.roomNumber || user.roomNumber;
        const cardVal = af.laundryCardNumber || user.laundryCardNumber;
        const upiVal = af.upiId || user.upiId || '';
        const days = af.depositDays.length ? af.depositDays : (user.depositDays || []);
        return `
          <div class="max-w-xl mx-auto surface-card p-7 fade-in">
            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold mb-3">
              New Academic Year Update • Lifetime Approval Kept
            </div>
            <h2 class="text-xl font-extrabold text-zinc-900">Update Your Hostel, Room &amp; Student ID</h2>
            <p class="text-sm text-zinc-500 mt-1 mb-5">Your lifetime approval remains active. Update your current year details below to continue.</p>

            <form id="annualUpdateForm" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Current Hostel</label>
                  <select name="hostel" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                    ${getHostels().map((h) => `<option value="${h}" ${hostelVal === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Current Room Number</label>
                  <input name="roomNumber" required value="${esc(roomVal)}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                </div>
              </div>

              ${
                user.isCardHolder
                  ? `
                <div class="p-4 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] space-y-3">
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">New Laundry Card Number</label>
                      <input name="laundryCardNumber" required value="${esc(cardVal)}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                    </div>
                    <div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Payout UPI ID</label>
                      <input name="upiId" required value="${esc(upiVal)}" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white"/>
                    </div>
                  </div>
                  ${
                    !user.depositDaysLocked
                      ? `<div>
                          <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Pick 2 Deposit Days for This Year (${days.length}/2)</label>
                          <div class="flex flex-wrap gap-1.5">
                            ${VALID_DAYS.map((day) => {
                              const sel = days.includes(day);
                              return `<button type="button" data-annual-day="${day}" class="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                                sel ? 'bg-[#d94e1f] text-white border-[#d94e1f]' : 'bg-white text-zinc-700 border-[#e6e4df]'
                              }">${day.slice(0, 3)}</button>`;
                            }).join('')}
                          </div>
                        </div>`
                      : `<div class="text-xs text-zinc-500">Deposit Days: <strong>${(user.depositDays || []).join(', ')}</strong> (locked)</div>`
                  }
                </div>
              `
                  : ''
              }

              ${renderSelfieCaptureWidget({ target: 'annual', photo: state.annualForm.idCardPhoto, optional: true })}

              <button type="submit" class="btn-primary w-full py-2.5 text-sm cursor-pointer">Save New Year Details</button>
            </form>
          </div>
        `;
      }


      function openSetPasswordModal({ afterGoogleLogin = false } = {}) {
        const hasPwd = Boolean(state.user?.hasPassword);
        const mandatory = !hasPwd;
        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-lg font-extrabold text-zinc-900">${hasPwd ? 'Change / Reset Password' : 'Set Mandatory Password'}</h3>
              ${mandatory ? '' : '<button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>'}
            </div>
            <p class="text-xs text-zinc-500 mb-4">${
              mandatory
                ? 'A password is required for every account before continuing so you can always sign in quickly with Email & Password.'
                : 'Update your email login password.'
            }</p>
            <form id="setPasswordForm" class="space-y-3">
              ${
                hasPwd
                  ? `<div>
                      <label class="block text-xs font-semibold text-zinc-700 mb-1">Current Password</label>
                      <input name="currentPassword" type="password" required placeholder="Current password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
                    </div>`
                  : ''
              }
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">New Password (min 6 chars)</label>
                <input name="newPassword" type="password" minlength="6" required placeholder="Enter new password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Confirm New Password</label>
                <input name="confirmPassword" type="password" minlength="6" required placeholder="Re-enter new password" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
              </div>
              <div class="flex justify-end gap-2 pt-2">
                ${mandatory ? '' : '<button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>'}
                <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Save Password</button>
              </div>
            </form>
          </div>
        `);
      }

      function renderFeedbackStarButtons() {
        const current = Number(state.feedbackRating || 5);
        return [1, 2, 3, 4, 5]
          .map(
            (n) => `<button type="button" data-feedback-rating="${n}" class="px-3 py-1.5 rounded-lg border text-sm font-bold cursor-pointer ${
              n <= current ? 'bg-amber-50 border-amber-300 text-amber-600' : 'bg-white border-[#e6e4df] text-zinc-400'
            }">${n <= current ? '★' : '☆'} ${n}</button>`
          )
          .join('');
      }

      function openFeedbackModal() {
        state.feedbackRating = 5;
        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-lg font-extrabold text-zinc-900">How was your first order?</h3>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <p class="text-xs text-zinc-500 mb-4">Your feedback helps us improve LaundryShare for hostel students. Tell us what worked well or what we should change!</p>
            <form id="feedbackForm" class="space-y-3">
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1.5">Overall Rating *</label>
                <div id="feedbackStarsWrap" class="flex flex-wrap gap-1.5">${renderFeedbackStarButtons()}</div>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">What can we improve? *</label>
                <textarea name="comment" required minlength="3" rows="3" placeholder="Share your thoughts on speed, pricing, card holder availability, or UX..." class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm"></textarea>
              </div>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" data-action="dismiss-feedback-modal" class="btn-secondary px-4 py-2 text-xs cursor-pointer">Maybe Later</button>
                <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Submit Feedback</button>
              </div>
            </form>
          </div>
        `);
      }


      function openReferralRewardWinnerModal(user, sig = '') {
        if (!user || user.isAdmin) return;
        const c1 = Number(user.freeLaundryDayCredits || 0);
        const c2 = Number(user.referralDiscount50Credits || 0);
        const c3 = Number(user.referralDiscount25Credits || 0);
        if (c1 + c2 + c3 <= 0) return;

        const prizes = [];
        if (c1 > 0) {
          prizes.push(`
            <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
              <div class="font-bold text-xs sm:text-sm text-emerald-950">🥇 ${c1}× 1 Day FREE Laundry</div>
              <span class="px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-800 text-[11px] font-extrabold">₹0 (1–9 clothes)</span>
            </div>`);
        }
        if (c2 > 0) {
          prizes.push(`
            <div class="p-3 rounded-xl bg-[#fdf2ee] border border-[#f5d5c8] flex items-center justify-between gap-2">
              <div class="font-bold text-xs sm:text-sm text-zinc-900">🥈 ${c2}× 50% Discount Pass</div>
              <span class="px-2 py-0.5 rounded-full bg-white border border-[#f5d5c8] text-[#be4016] text-[11px] font-extrabold">Half Price</span>
            </div>`);
        }
        if (c3 > 0) {
          prizes.push(`
            <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
              <div class="font-bold text-xs sm:text-sm text-amber-950">🥉 ${c3}× 25% Discount Pass</div>
              <span class="px-2 py-0.5 rounded-full bg-white border border-amber-300 text-amber-900 text-[11px] font-extrabold">25% Off</span>
            </div>`);
        }

        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in space-y-4 border-[#f5d5c8]" data-reward-sig="${esc(sig)}">
            <div class="flex items-start justify-between gap-2">
              <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-[11px] font-extrabold uppercase">
                <span>🏆 YOU WON THE REWARDS!</span>
              </div>
              <button type="button" data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <div class="space-y-1">
              <h3 class="text-xl font-extrabold text-zinc-900">Congratulations, ${esc(user.name)}!</h3>
              <p class="text-xs text-zinc-600 leading-relaxed">
                Admin awarded your weekly Referral Leaderboard prize(s) to your account in <strong>${esc(user.hostel)}</strong>. Claim your benefit right now!
              </p>
            </div>
            <div class="space-y-2">${prizes.join('')}</div>
            <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold">
              ⏰ ${
                Array.isArray(user.activeRewardCoupons) && user.activeRewardCoupons[0]?.expiresAt
                  ? `Expires in ${esc(formatCouponExpiry(user.activeRewardCoupons[0].expiresAt))} — daily reminder email sent until claimed.`
                  : 'Valid for 7 days from award — daily reminder email sent until claimed.'
              }
            </div>
            <div class="flex flex-col sm:flex-row gap-2 pt-1">
              <button type="button" data-action="claim-referral-reward" class="btn-primary flex-1 py-2.5 px-4 text-xs sm:text-sm font-bold cursor-pointer">
                🎁 Claim Your Benefit →
              </button>
              <button type="button" data-close-modal class="btn-secondary py-2.5 px-4 text-xs cursor-pointer">
                Maybe Later
              </button>
            </div>
          </div>
        `);
      }

      function openRaiseTicketModal(prefill = {}) {
        const myBookings = state.bookings || [];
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
        const selCat = prefill.category || 'Payment / Refund';
        const selSubj = prefill.subject || '';
        openModal(`
          <div class="surface-card max-w-lg w-full p-6 shadow-2xl fade-in">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-lg font-extrabold text-zinc-900">Submit Query / Support Ticket</h3>
              <button data-close-modal class="text-zinc-400 hover:text-zinc-800 text-xl font-bold leading-none cursor-pointer">&times;</button>
            </div>
            <p class="text-xs text-zinc-500 mb-3">All queries go directly into Admin&apos;s Tickets inbox (<a href="mailto:laundryshareservice@gmail.com" class="font-mono text-[#d94e1f] hover:underline">laundryshareservice@gmail.com</a>) for resolution.</p>
            <div class="flex flex-wrap gap-1.5 mb-3">
              <button type="button" data-ticket-preset="Referral &amp; Leaderboard Reward|Referral reward or leaderboard point query" class="px-2 py-1 rounded-lg bg-[#fdf2ee] border border-[#f5d5c8] text-[#be4016] text-[11px] font-semibold cursor-pointer">🏆 Referral Reward</button>
              <button type="button" data-ticket-preset="Payment / Refund|Cashfree payment / refund query" class="px-2 py-1 rounded-lg bg-[#f9f8f6] border border-[#e6e4df] text-zinc-700 text-[11px] font-semibold cursor-pointer">💳 Payment / Refund</button>
              <button type="button" data-ticket-preset="Payout / UPI Settlement|Card holder UPI payout query" class="px-2 py-1 rounded-lg bg-[#f9f8f6] border border-[#e6e4df] text-zinc-700 text-[11px] font-semibold cursor-pointer">💰 UPI Payout</button>
              <button type="button" data-ticket-preset="Account / Role / Hostel|Change hostel / room / deposit days" class="px-2 py-1 rounded-lg bg-[#f9f8f6] border border-[#e6e4df] text-zinc-700 text-[11px] font-semibold cursor-pointer">🏠 Hostel / Days</button>
            </div>
            <form id="raiseTicketForm" class="space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Query Category</label>
                  <select name="category" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                    ${cats.map((c) => `<option value="${esc(c)}" ${selCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">Related Booking (optional)</label>
                  <select name="bookingId" class="w-full px-3 py-2 rounded-xl border border-[#e6e4df] text-sm bg-white">
                    <option value="">None / General Query</option>
                    ${myBookings
                      .map(
                        (b) =>
                          `<option value="${b._id}">${b.clothCount} clothes • ₹${fmtInr(b.totalAmount)} (${esc(b.status)})</option>`
                      )
                      .join('')}
                  </select>
                </div>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Subject *</label>
                <input name="subject" required minlength="3" maxlength="140" value="${esc(selSubj)}" placeholder="Short summary of your query" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-700 mb-1">Description *</label>
                <textarea name="description" rows="3" required minlength="5" maxlength="2000" placeholder="Describe your query, including order ID, referral, or hostel details..." class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm"></textarea>
              </div>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Submit Ticket</button>
              </div>
            </form>
          </div>
        `);
      }


      function renderSelfieResubmitGate(user) {
        return `
          <div class="max-w-lg mx-auto mt-6 surface-card p-7 fade-in space-y-4">
            <div class="inline-flex items-center px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-800 text-xs font-bold">
              Selfie Rejected — Resubmission Required
            </div>
            <h2 class="text-xl font-extrabold text-zinc-900">Please Resubmit Your Live Selfie</h2>
            <p class="text-xs text-zinc-600 leading-relaxed">
              Your verification selfie was not approved by Admin. Browsing and ordering are paused until you capture a clear front-camera selfie and Admin verifies it.
            </p>
            ${
              user.rejectionReason
                ? `<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900"><strong>Admin Note:</strong> ${esc(user.rejectionReason)}</div>`
                : ''
            }
            <form id="resubmitSelfieForm" class="space-y-4">
              ${renderSelfieCaptureWidget({ target: 'resubmit', photo: state.resubmitSelfiePhoto })}
              <button type="submit" class="btn-primary w-full py-2.5 text-sm cursor-pointer">Resubmit Selfie for Admin Approval</button>
            </form>
          </div>
        `;
      }


      function openProofUploadModal(bookingId, stage) {
        const isDeposit = stage === 'deposited';
        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
            <h3 class="text-lg font-extrabold text-zinc-900">${isDeposit ? 'Upload Counter Deposit Photo' : 'Upload Return Ready Photo'}</h3>
            <p class="text-xs text-zinc-500 mt-1">${isDeposit ? 'Starts the 3-day return countdown.' : 'Notifies the requester that clothes are ready for pickup.'}</p>
            <form id="proofUploadForm" data-booking-id="${bookingId}" data-stage="${stage}" class="mt-4 space-y-3">
              <input id="proofFileInput" type="file" accept="image/*" class="text-xs text-zinc-600 w-full"/>
              <input id="proofPhotoData" type="hidden" value=""/>
              <div id="proofPreviewWrap" class="hidden">
                <img loading="lazy" decoding="async" id="proofPreviewImg" alt="Proof preview" class="max-h-40 rounded-xl border border-[#e6e4df]"/>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button type="button" data-use-sample-proof="${stage}" class="btn-secondary px-3 py-2 text-xs cursor-pointer">Use Sample Proof</button>
                <div class="flex gap-2">
                  <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                  <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Submit</button>
                </div>
              </div>
            </form>
          </div>
        `);
      }

      function openDisputeModal(bookingId) {
        openModal(`
          <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
            <h3 class="text-lg font-extrabold text-zinc-900">Report Booking Issue</h3>
            <p class="text-xs text-zinc-500 mt-1">Admin will review both parties' details and resolve the dispute.</p>
            <form id="disputeForm" data-booking-id="${bookingId}" class="mt-4 space-y-3">
              <textarea name="reason" required rows="3" placeholder="Describe the issue clearly..." class="w-full p-3 rounded-xl border border-[#e6e4df] text-sm focus:outline-none focus:border-red-600"></textarea>
              <div class="flex justify-end gap-2">
                <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                <button type="submit" class="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer">Submit Dispute</button>
              </div>
            </form>
          </div>
        `);
      }


export {
  renderRequesterDashboard,
  renderCardHolderDashboard,
  renderSetPasswordGate,
  renderPaymentFailedPage,
  renderAnnualUpdate,
  renderSelfieResubmitGate,
  openSetPasswordModal,
  renderFeedbackStarButtons,
  openFeedbackModal,
  openReferralRewardWinnerModal,
  openRaiseTicketModal,
  openProofUploadModal,
  openDisputeModal,
};
