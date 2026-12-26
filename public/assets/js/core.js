      const TOKEN_KEY = 'laundryshare_token_v3';
      const USER_CACHE_KEY = 'laundryshare_user_cache_v2';
      const VALID_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const LPU_HOSTELS = ['BH-1', 'BH-2', 'BH-3', 'BH-4', 'BH-5', 'BH-6', 'BH-7', 'BH-8', 'GH-1', 'GH-2', 'GH-3', 'GH-4', 'GH-5', 'GH-6', 'Apartments'];
      const STEPS = ['accepted', 'deposited', 'returned', 'confirmed'];

      const STATUS_META = {
        pending:   { bg: 'bg-sky-50',     border: 'border-sky-200',     text: 'text-sky-800',     label: 'Paid & Confirmed' },
        accepted:  { bg: 'bg-sky-50',     border: 'border-sky-200',     text: 'text-sky-800',     label: 'Paid & Confirmed' },
        deposited: { bg: 'bg-zinc-100',   border: 'border-zinc-300',    text: 'text-zinc-800',    label: 'Deposited at Counter' },
        returned:  { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-800', label: 'Ready for Pickup' },
        confirmed: { bg: 'bg-green-50',   border: 'border-green-200',   text: 'text-green-900',   label: 'Confirmed & Complete' },
        cancelled: { bg: 'bg-zinc-100',   border: 'border-zinc-200',    text: 'text-zinc-600',    label: 'Cancelled' },
        disputed:  { bg: 'bg-red-50',     border: 'border-red-200',     text: 'text-red-800',     label: 'Disputed (Admin Review)' },
      };

      const TICKET_STATUS_META = {
        open:        { bg: 'bg-amber-50',   border: 'border-amber-200',   text: 'text-amber-800',   label: 'Open' },
        in_progress: { bg: 'bg-sky-50',     border: 'border-sky-200',     text: 'text-sky-800',     label: 'In Progress' },
        resolved:    { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-800', label: 'Resolved' },
        closed:      { bg: 'bg-zinc-100',   border: 'border-zinc-200',    text: 'text-zinc-600',    label: 'Closed' },
      };

      function resolveApiBase() {
        if (window.location.protocol === 'file:') return 'http://localhost:5000';
        if (window.location.hostname.endsWith('.vercel.app')) {
          return 'https://laundry-sharing-platform.onrender.com';
        }
        return '';
      }

      const API_BASE = resolveApiBase();

      function makeProofSvg(tag, headline, subline, accent) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="230" viewBox="0 0 420 230">
          <rect width="420" height="230" rx="12" fill="#faf9f6" stroke="#e6e4df" stroke-width="2"/>
          <rect width="420" height="48" rx="12" fill="${accent}"/>
          <rect y="36" width="420" height="12" fill="${accent}"/>
          <text x="18" y="30" fill="#ffffff" font-family="Inter, sans-serif" font-size="13" font-weight="700">${tag}</text>
          <rect x="20" y="68" width="84" height="104" rx="8" fill="#eceae4"/>
          <circle cx="62" cy="102" r="18" fill="#a1a1aa"/>
          <path d="M36 154 C36 132, 88 132, 88 154" fill="#a1a1aa"/>
          <text x="122" y="98" fill="#18181b" font-family="Inter, sans-serif" font-size="15" font-weight="700">${headline}</text>
          <text x="122" y="122" fill="#52525b" font-family="Inter, sans-serif" font-size="12">${subline}</text>
          <text x="122" y="144" fill="#71717a" font-family="Inter, sans-serif" font-size="11">Independent Student Peer Utility</text>
          <rect x="122" y="160" width="132" height="22" rx="6" fill="#ecfdf5" stroke="#a7f3d0"/>
          <text x="134" y="175" fill="#065f46" font-family="Inter, sans-serif" font-size="10" font-weight="700">VERIFIED UPLOAD</text>
        </svg>`;
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      }

      const SAMPLE_DEPOSIT_PHOTO = makeProofSvg('COUNTER DEPOSIT SLIP', 'Laundry Bag Proof', 'Deposited at Hostel Counter', '#18181b');
      const SAMPLE_RETURN_PHOTO = makeProofSvg('RETURN READY PROOF', 'Cleaned & Ready', 'Ready for Student Pickup', '#15803d');

      const state = {
        token: sessionStorage.getItem(TOKEN_KEY) || '',
        config: {
          serviceActive: true,
          serviceMessage: 'Service has stopped. Will come back soon.',
          hostels: [...LPU_HOSTELS],
          fees: {
            customerGatewayFeePercent: 2.5,
            cardHolderFeePercent: 2.0,
            gstPercent: 18,
          },
          cashfreeMode: 'sandbox',
          cashfreeConfigured: false,
          referralProgramActive: true,
          referralRound: 1,
          referralRoundStartedAt: null,
          todayIST: '',
          todayWeekdayIST: VALID_DAYS[new Date().getDay()],
          firebase: null,
        },
        backendConnected: false,
        user: null,
        activeView: 'home',
        homeSimClothes: 3,
        loading: true,
        referralLeaderboard: null,
        myReferralStats: null,
        adminReferrals: null,
        adminCoupons: null,
        appliedCoupon: null,
        couponInput: '',
        couponError: '',
        validatingCoupon: false,
        useFreeDayReward: true,
        rewardPopupShownSig: '',
        publicQuerySuccess: null,
        queryDraft: null,
        promoHostel: 'ALL',
  loadingHolders: false,
  searchFilter: '',
  searchDayFilter: '',
  searchVisibleCount: 12,
  adminUserQuery: '',
  adminBookingQuery: '',
  adminTicketQuery: '',
  adminTicketStatus: 'all',
  adminTicketCategory: 'all',
  adminUsersVisibleCount: 25,
  adminBookingsVisibleCount: 25,
  adminPerf: null,
  otp: { mode: 'password', resetMethod: 'otp', email: '', cooldownSeconds: 0, sending: false, verifying: false, codeSent: false, statusText: '' },
        cardHolders: [],
        bookings: [],
        tickets: [],
        selectedClothes: {},
        paymentError: '',
        payingHolderId: '',
        failedPayment: null,
        feedbackRating: 5,
        feedbackPromptDismissed: false,
        adminTab: 'pending',
        adminPendingUsers: [],
        adminUsers: [],
        adminBookings: [],
        adminTickets: [],
        adminFeedbacks: [],
        adminFeedbackMeta: { total: 0, averageRating: 0 },
        adminRoleDays: [],
        adminResetDays: [],
        resubmitSelfiePhoto: '',
        adminLedger: { totalClothes: 0, platformFees: 0, holderPayouts: 0, pendingPayoutsAmount: 0, paidOutAmount: 0, gatewayFeesCollected: 0 },
        annualForm: {
          hostel: '',
          roomNumber: '',
          laundryCardNumber: '',
          upiId: '',
          depositDays: [],
          idCardPhoto: '',
        },
        registerForm: {
          role: 'requester',
          name: '',
          email: '',
          password: '',
          registrationNumber: '',
          mobileNumber: '',
          hostel: 'BH-1',
          roomNumber: '',
          laundryCardNumber: '',
          upiId: '',
          depositDays: [],
          idCardPhoto: '',
          firebaseIdToken: '',
          referralCode: '',
          referralCodeLocked: false,
        },
        selfieCam: {
          active: false,
          target: '',
          error: '',
          fallbackReady: false,
        },
      };
      let activeSelfieStream = null;

      function getHostels() {
        return Array.isArray(state.config.hostels) && state.config.hostels.length
          ? state.config.hostels
          : LPU_HOSTELS;
      }

      function roundMoney(v) {
        return Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;
      }

      function fmtInr(v) {
        const n = roundMoney(v);
        return Number.isInteger(n) ? String(n) : n.toFixed(2);
      }

      function getFeeRates() {
        const f = state.config.fees || {};
        return {
          customerGatewayFeePercent: f.customerGatewayFeePercent !== undefined ? Number(f.customerGatewayFeePercent) : 2.5,
          cardHolderFeePercent: f.cardHolderFeePercent !== undefined ? Number(f.cardHolderFeePercent) : 2.0,
          gstPercent: f.gstPercent !== undefined ? Number(f.gstPercent) : 18,
        };
      }

      export function formatCouponExpiry(expiresAt) {
        if (!expiresAt) return '';
        const expMs = new Date(expiresAt).getTime();
        if (!Number.isFinite(expMs)) return '';
        const diffMs = expMs - Date.now();
        if (diffMs <= 0) return 'Expired';
        const totalHours = Math.ceil(diffMs / (60 * 60 * 1000));
        if (totalHours >= 48) {
          const days = Math.floor(totalHours / 24);
          const hrs = totalHours % 24;
          return `${days}d ${hrs}h left`;
        }
        if (totalHours >= 1) return `${totalHours}h left`;
        return `${Math.max(1, Math.ceil(diffMs / 60000))}m left`;
      }

      function calculateOrderPricing(clothCount, { applyFirstOffer = false, referralDiscountPercent = 0, coupon = null } = {}) {
        const count = Number(clothCount || 0);
        const rates = getFeeRates();
        const refPct = Math.max(0, Math.min(100, Number(referralDiscountPercent || 0)));

        let freeClothes = 0;
        let billableClothes = count;
        let discountAmount = 0;
        let couponCode = '';
        let baseAmount = roundMoney(count * 10);
        let grossCardHolderEarning = roundMoney(count * 8);
        let platformFee = roundMoney(count * 2);

        if (refPct === 100) {
          freeClothes = count;
          billableClothes = 0;
          discountAmount = baseAmount;
          baseAmount = 0;
          platformFee = 0;
        } else if (refPct > 0) {
          discountAmount = roundMoney(baseAmount * (refPct / 100));
          baseAmount = roundMoney(Math.max(0, baseAmount - discountAmount));
          platformFee = roundMoney(Math.max(0, baseAmount - grossCardHolderEarning));
        } else if (coupon && coupon.code && count >= Number(coupon.minClothes || 1) && baseAmount + 0.001 >= Number(coupon.minAmount || 0)) {
          couponCode = String(coupon.code).trim().toUpperCase();
          const cType = String(coupon.discountType || '');
          const cVal = Math.max(0, Number(coupon.discountValue || 0));
          if (cType === 'percent') {
            discountAmount = roundMoney(baseAmount * (Math.min(100, cVal) / 100));
            baseAmount = roundMoney(Math.max(0, baseAmount - discountAmount));
            platformFee = roundMoney(Math.max(0, baseAmount - grossCardHolderEarning));
          } else if (cType === 'flat') {
            discountAmount = roundMoney(Math.min(baseAmount, cVal));
            baseAmount = roundMoney(Math.max(0, baseAmount - discountAmount));
            platformFee = roundMoney(Math.max(0, baseAmount - grossCardHolderEarning));
          } else if (cType === 'free_clothes') {
            freeClothes = Math.min(count, Math.max(0, Math.floor(cVal)));
            billableClothes = Math.max(0, count - freeClothes);
            discountAmount = roundMoney(freeClothes * 10);
            baseAmount = roundMoney(billableClothes * 10);
            grossCardHolderEarning = roundMoney(billableClothes * 8);
            platformFee = roundMoney(billableClothes * 2);
          }
        } else {
          freeClothes = applyFirstOffer && count >= 2 ? 1 : 0;
          billableClothes = Math.max(0, count - freeClothes);
          discountAmount = roundMoney(freeClothes * 10);
          baseAmount = roundMoney(billableClothes * 10);
          grossCardHolderEarning = roundMoney(billableClothes * 8);
          platformFee = roundMoney(billableClothes * 2);
        }

        const customerGatewayFee = roundMoney(baseAmount * (rates.customerGatewayFeePercent / 100));
        const customerGstAmount = roundMoney(customerGatewayFee * (rates.gstPercent / 100));
        const customerTotalFee = roundMoney(customerGatewayFee + customerGstAmount);
        const totalAmount = roundMoney(baseAmount + customerTotalFee);

        const cardHolderOrderFee = roundMoney(grossCardHolderEarning * (rates.cardHolderFeePercent / 100));
        const cardHolderGstAmount = roundMoney(cardHolderOrderFee * (rates.gstPercent / 100));
        const cardHolderTotalFee = roundMoney(cardHolderOrderFee + cardHolderGstAmount);
        const cardHolderEarning = roundMoney(Math.max(0, grossCardHolderEarning - cardHolderTotalFee));

        return {
          clothCount: count,
          freeClothes,
          referralDiscountPercent: refPct,
          couponCode,
          billableClothes,
          discountAmount,
          baseAmount,
          customerGatewayFee,
          customerGstAmount,
          customerTotalFee,
          totalAmount,
          grossCardHolderEarning,
          cardHolderOrderFee,
          cardHolderGstAmount,
          cardHolderTotalFee,
          cardHolderEarning,
          platformFee,
          rates,
        };
      }

      function syncFormsFromDom() {
        const regForm = document.getElementById('registerForm');
        if (regForm) {
          for (const field of [
            'name',
            'email',
            'password',
            'registrationNumber',
            'mobileNumber',
            'hostel',
            'roomNumber',
            'laundryCardNumber',
            'upiId',
            'referralCode',
          ]) {
            const el = regForm.elements.namedItem(field);
            if (el && typeof el.value === 'string') {
              if (field === 'referralCode' && state.registerForm.referralCodeLocked) continue;
              state.registerForm[field] = el.value;
            }
          }
        }
        const annForm = document.getElementById('annualUpdateForm');
        if (annForm) {
          for (const field of ['hostel', 'roomNumber', 'laundryCardNumber', 'upiId']) {
            const el = annForm.elements.namedItem(field);
            if (el && typeof el.value === 'string') {
              state.annualForm[field] = el.value;
            }
          }
        }
      }

      function esc(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }


const chunkCache = new Map();
const inflightGet = new Map();
let otpTimerId = null;
let cashfreeSdkPromise = null;
let vitalsObserverStarted = false;
let lastHeaderSig = '';
let lastMainSig = '';

export function debounce(fn, wait = 200) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function renderSkeletonCards(count = 4) {
  return `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    ${Array.from({ length: count })
      .map(
        () => `<div class="surface-card p-5 space-y-3">
          <div class="flex justify-between gap-3">
            <div class="h-5 w-40 skeleton-line"></div>
            <div class="h-5 w-16 skeleton-line"></div>
          </div>
          <div class="h-3.5 w-52 skeleton-line"></div>
          <div class="flex gap-2">
            <div class="h-5 w-24 skeleton-line"></div>
            <div class="h-5 w-20 skeleton-line"></div>
          </div>
          <div class="h-10 w-full skeleton-line mt-2"></div>
        </div>`
      )
      .join('')}
  </div>`;
}

export function loadCashfreeSdk() {
  if (typeof window.Cashfree === 'function') return Promise.resolve(window.Cashfree);
  if (cashfreeSdkPromise) return cashfreeSdkPromise;
  cashfreeSdkPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="sdk.cashfree.com/js/v3/cashfree.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Cashfree));
      existing.addEventListener('error', () => reject(new Error('Cashfree JS v3 SDK failed to load.')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    s.async = true;
    s.onload = () => (typeof window.Cashfree === 'function' ? resolve(window.Cashfree) : reject(new Error('Cashfree SDK unavailable.')));
    s.onerror = () => reject(new Error('Cashfree JS v3 SDK failed to load. Check internet connectivity.'));
    document.head.appendChild(s);
  });
  return cashfreeSdkPromise;
}

export async function ensureChunk(name) {
  if (chunkCache.has(name)) return chunkCache.get(name);
  const p = import(`./${name}.js?v=20261226f`);
  chunkCache.set(name, p);
  return p;
}

export function getReferralShareUrl(code, hostel = '') {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return '';
  const cleanHostel = hostel && hostel !== 'ALL' ? String(hostel).trim() : '';
  const qs = new URLSearchParams({ ref: clean });
  if (cleanHostel) qs.set('hostel', cleanHostel);
  return `${window.location.origin}/register?${qs.toString()}`;
}

function randomHexFrontend(bytes) {
  const arr = new Uint8Array(bytes);
  if (window.crypto?.getRandomValues) window.crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export       function showToast(msg, tone = 'success') {
        const wrap = document.getElementById('toastContainer');
        const el = document.createElement('div');
        const cls =
          tone === 'error'
            ? 'bg-red-700 text-white'
            : tone === 'info'
            ? 'bg-zinc-900 text-white'
            : 'bg-emerald-700 text-white';
        el.className = `${cls} px-4 py-3 rounded-xl shadow-lg text-sm font-medium fade-in`;
        el.textContent = msg;
        wrap.appendChild(el);
        setTimeout(() => el.remove(), 3600);
      }

      function openModal(html) {
        const root = document.getElementById('modalRoot');
        root.innerHTML = html;
        root.classList.remove('hidden');
        if (window.lucide) window.lucide.createIcons();
      }

      function markRewardPopupSeenIfOpen() {
        const root = document.getElementById('modalRoot');
        const sigEl = root?.querySelector('[data-reward-sig]');
        const sig = sigEl?.dataset?.rewardSig || '';
        if (sig) {
          state.rewardPopupShownSig = sig;
          try {
            localStorage.setItem('ls_reward_popup_seen', sig);
          } catch {}
        }
      }

      function closeModal() {
        markRewardPopupSeenIfOpen();
        const root = document.getElementById('modalRoot');
        if (!root) return;
        root.classList.add('hidden');
        root.innerHTML = '';
      }

      if (!window.__lsModalDismissBound) {
        window.__lsModalDismissBound = true;
        document.addEventListener('click', (ev) => {
          const root = document.getElementById('modalRoot');
          if (root && !root.classList.contains('hidden') && ev.target === root) {
            closeModal();
          }
        });
        document.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape') {
            const root = document.getElementById('modalRoot');
            if (root && !root.classList.contains('hidden')) {
              closeModal();
            }
          }
        });
      }


export async function api(reqPath, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const tokenKey = state.token || '';
  const dedupeKey = method === 'GET' ? `${reqPath}::${tokenKey}` : '';
  if (dedupeKey && inflightGet.has(dedupeKey)) {
    return inflightGet.get(dedupeKey);
  }

  const runFetch = async () => {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    headers.traceparent = `00-${randomHexFrontend(16)}-${randomHexFrontend(8)}-01`;
    const timeoutSignal =
      typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(options.timeoutMs || 15000)
        : undefined;
    const res = await fetch(`${API_BASE}${reqPath}`, {
      ...options,
      method,
      headers,
      signal: options.signal || timeoutSignal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  };

  if (!dedupeKey) return runFetch();
  const p = runFetch().finally(() => inflightGet.delete(dedupeKey));
  inflightGet.set(dedupeKey, p);
  return p;
}

export function compressImageFile(file, maxWidth = 900, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const webp = canvas.toDataURL('image/webp', quality);
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

      function stopSelfieCamera(resetState = true) {
        if (activeSelfieStream) {
          try {
            activeSelfieStream.getTracks().forEach((t) => t.stop());
          } catch {}
          activeSelfieStream = null;
        }
        if (resetState) {
          state.selfieCam = { active: false, target: '', error: '', fallbackReady: false };
        }
      }

      function attachSelfieStreamToDom() {
        if (!state.selfieCam.active || !activeSelfieStream) return;
        const video = document.getElementById('selfieVideoEl');
        if (!video) return;
        if (video.srcObject !== activeSelfieStream) {
          video.srcObject = activeSelfieStream;
        }
        video.play().catch(() => {});
      }

      async function startSelfieCamera(target) {
        syncFormsFromDom();
        stopSelfieCamera(false);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          state.selfieCam = {
            active: false,
            target,
            error: 'Live browser camera is unavailable on this device. Use the Front Camera Capture button below.',
            fallbackReady: true,
          };
          render();
          return;
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
          activeSelfieStream = stream;
          state.selfieCam = { active: true, target, error: '', fallbackReady: false };
          render();
        } catch (err) {
          state.selfieCam = {
            active: false,
            target,
            error: 'Front camera access was blocked or unavailable. Allow camera permission or use Device Front Camera below.',
            fallbackReady: true,
          };
          render();
        }
      }

      function captureSelfieSnapshot(target) {
        const video = document.getElementById('selfieVideoEl');
        if (!video || !video.videoWidth || !video.videoHeight) {
          showToast('Camera is still warming up. Please wait a second and try again.', 'error');
          return;
        }
        const maxW = 640;
        const scale = Math.min(1, maxW / video.videoWidth);
        const w = Math.round(video.videoWidth * scale);
        const h = Math.round(video.videoHeight * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        // Mirror horizontally to match natural selfie preview
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, w, h);
        const webp = canvas.toDataURL('image/webp', 0.80);
  const dataUrl = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.78);

        syncFormsFromDom();
        if (target === 'annual') state.annualForm.idCardPhoto = dataUrl;
        else if (target === 'resubmit') state.resubmitSelfiePhoto = dataUrl;
        else state.registerForm.idCardPhoto = dataUrl;

        stopSelfieCamera(true);
        render();
        showToast('Front-camera selfie captured!');
      }

      function renderSelfieCaptureWidget({ target, photo, optional = false }) {
        const camOpen = state.selfieCam.active && state.selfieCam.target === target;
        const camError = state.selfieCam.target === target ? state.selfieCam.error : '';
        return `
          <div class="p-3.5 rounded-xl bg-[#f9f8f6] border border-[#e6e4df] space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs font-semibold text-zinc-800">Live Selfie Verification (Front Camera)${optional ? ' (Optional)' : ' *'}</div>
                <div class="text-[11px] text-zinc-500">Captured live with your front camera for Admin verification — gallery file uploads removed.</div>
              </div>
              ${
                photo && !camOpen
                  ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">Selfie Ready</span>`
                  : ''
              }
            </div>

            ${
              camOpen
                ? `<div class="space-y-2.5">
                    <video id="selfieVideoEl" autoplay playsinline muted class="w-full max-w-xs aspect-[4/3] object-cover rounded-xl border border-[#e6e4df] bg-zinc-900" style="transform: scaleX(-1);"></video>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" data-action="capture-selfie" data-selfie-target="${target}" class="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                        <i data-lucide="camera" class="w-3.5 h-3.5"></i> Capture Selfie
                      </button>
                      <button type="button" data-action="stop-selfie" class="btn-secondary px-3.5 py-2 text-xs cursor-pointer">Cancel</button>
                    </div>
                  </div>`
                : photo
                ? `<div class="flex flex-wrap items-center gap-3">
                    <img src="${photo}" alt="Live Selfie Preview" class="w-28 h-24 object-cover rounded-xl border border-[#e6e4df]"/>
                    <div class="space-y-1.5">
                      <div class="text-xs font-semibold text-emerald-700">Live selfie captured</div>
                      <button type="button" data-action="start-selfie" data-selfie-target="${target}" class="btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                        <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Retake Selfie (Front Cam)
                      </button>
                    </div>
                  </div>`
                : `<div class="flex flex-wrap items-center gap-2">
                    <button type="button" data-action="start-selfie" data-selfie-target="${target}" class="btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                      <i data-lucide="camera" class="w-3.5 h-3.5"></i> Open Front Camera
                    </button>
                  </div>`
            }

            ${
              camError
                ? `<div class="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                    <div>${esc(camError)}</div>
                    <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 font-semibold text-xs text-zinc-900 cursor-pointer">
                      <i data-lucide="camera" class="w-3.5 h-3.5"></i>
                      <span>Take Selfie with Device Front Camera</span>
                      <input id="selfieFallbackInput" data-selfie-target="${target}" type="file" accept="image/*" capture="user" class="hidden"/>
                    </label>
                  </div>`
                : ''
            }
          </div>
        `;
      }


export       function setToken(token) {
        state.token = token || '';
        if (token) sessionStorage.setItem(TOKEN_KEY, token);
        else {
          sessionStorage.removeItem(TOKEN_KEY);
          sessionStorage.removeItem(USER_CACHE_KEY);
        }
      }

      function setCachedUser(user) {
        if (!user) {
          sessionStorage.removeItem(USER_CACHE_KEY);
          return;
        }
        try {
          const { idCardPhoto, ...light } = user;
          sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(light));
        } catch {}
      }

      function getCachedUser() {
        try {
          const raw = sessionStorage.getItem(USER_CACHE_KEY);
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null;
        }
      }

      function defaultViewForUser(user) {
        if (!user) return 'home';
        if (user.isAdmin) return 'admin';
        if (user.isCardHolder) return 'cardHolder';
        return 'requester';
      }


export       function getClientScheduleStatus() {
        if (state.config?.schedule && typeof state.config.schedule.isWithinServiceHours === 'boolean') {
          return state.config.schedule;
        }
        try {
          const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          }).formatToParts(new Date());
          const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
          const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
          const mins = hour * 60 + minute;
          const period = hour >= 12 ? 'PM' : 'AM';
          const h12 = hour % 12 === 0 ? 12 : hour % 12;
          return {
            istHour: hour,
            istMinute: minute,
            minutesSinceMidnightIST: mins,
            istTimeLabel: `${h12}:${String(minute).padStart(2, '0')} ${period} IST`,
            openHourLabel: '7:00 AM IST',
            closeHourLabel: '7:00 PM IST',
            bookingCutoffLabel: '6:15 PM IST',
            isWithinServiceHours: mins >= 7 * 60 && mins < 19 * 60,
            isBookingOpenToday: mins >= 7 * 60 && mins < 18 * 60 + 15,
            serviceClosedMessage:
              'Laundry service has closed for today. Please come back in the morning (daily service hours: 7:00 AM – 7:00 PM IST).',
            bookingCutoffMessage:
              'Booking of deposit closes at 6:15 PM IST daily. No new bookings can be placed after 6:15 PM — please come back tomorrow at 7:00 AM IST.',
          };
        } catch {
          return {
            isWithinServiceHours: true,
            isBookingOpenToday: true,
            openHourLabel: '7:00 AM IST',
            closeHourLabel: '7:00 PM IST',
            bookingCutoffLabel: '6:15 PM IST',
            serviceClosedMessage: 'Laundry service has closed for today. Please come back in the morning.',
            bookingCutoffMessage: 'Booking of deposit closes at 6:15 PM IST daily.',
          };
        }
      }

export       async function loadConfig() {
        try {
          const cfg = await api('/api/auth/config');
          state.config = {
            ...state.config,
            ...cfg,
            fees: cfg.fees || state.config.fees,
          };
          state.backendConnected = true;
        } catch {
          state.backendConnected = false;
        }
      }

      function getReferralRewardSignature(u) {
        if (!u || u.isAdmin || !u.isVerified || u.isBanned || !u.hasPassword) return '';
        const c1 = Number(u.freeLaundryDayCredits || 0);
        const c2 = Number(u.referralDiscount50Credits || 0);
        const c3 = Number(u.referralDiscount25Credits || 0);
        if (c1 + c2 + c3 <= 0) return '';
        return `${u._id}:${c1}:${c2}:${c3}:${Number(u.freeLaundryWinsCount || 0)}`;
      }

      async function maybeOpenReferralRewardPopup(u) {
        const sig = getReferralRewardSignature(u);
        if (!sig) return;
        let seenSig = state.rewardPopupShownSig || '';
        try {
          seenSig = seenSig || localStorage.getItem('ls_reward_popup_seen') || '';
        } catch {}
        if (seenSig === sig) return;
        const root = document.getElementById('modalRoot');
        if (root && !root.classList.contains('hidden')) return;
        try {
          state.rewardPopupShownSig = sig;
          const m = await ensureChunk('dashboard');
          m.openReferralRewardWinnerModal(u, sig);
        } catch {}
      }

export       async function loadReferralLeaderboard() {
        try {
          const res = await api('/api/referrals/leaderboard');
          state.referralLeaderboard = res;
          if (typeof res.active === 'boolean') {
            state.config.referralProgramActive = res.active;
          }
          if (res.round) {
            state.config.referralRound = Number(res.round);
          }
          if (res.roundStartedAt !== undefined) {
            state.config.referralRoundStartedAt = res.roundStartedAt;
          }
          if (res.me && state.user) {
            state.myReferralStats = res.me;
            state.user = {
              ...state.user,
              freeLaundryDayCredits: Number(res.me.freeLaundryDayCredits ?? state.user.freeLaundryDayCredits ?? 0),
              referralDiscount50Credits: Number(res.me.referralDiscount50Credits ?? state.user.referralDiscount50Credits ?? 0),
              referralDiscount25Credits: Number(res.me.referralDiscount25Credits ?? state.user.referralDiscount25Credits ?? 0),
              freeLaundryWinsCount: Number(res.me.freeLaundryWinsCount ?? state.user.freeLaundryWinsCount ?? 0),
              activeRewardCoupons: Array.isArray(res.me.activeRewardCoupons) ? res.me.activeRewardCoupons : (state.user.activeRewardCoupons || []),
            };
            setCachedUser(state.user);
            maybeOpenReferralRewardPopup(state.user);
          }
        } catch {}
      }

export       async function loadAdminReferrals() {
        if (!state.token || !state.user?.isAdmin) return;
        try {
          state.adminReferrals = await api('/api/admin/referrals');
        } catch {}
      }

export       async function loadAdminCoupons() {
        if (!state.token || !state.user?.isAdmin) return;
        try {
          state.adminCoupons = await api('/api/admin/coupons');
        } catch {}
      }

      async function loadHolders() {
        state.loadingHolders = true;
        try {
          const res = await api('/api/users/card-holders');
          state.cardHolders = res.cardHolders || [];
          if (res.schedule) state.config.schedule = res.schedule;
        } finally {
          state.loadingHolders = false;
        }
      }

      async function loadBookings() {
        if (!state.user) return;
        const res = await api(`/api/bookings/${state.user._id}`);
        state.bookings = res.bookings || [];
      }

      async function loadMyTickets() {
        if (!state.user) return;
        try {
          const res = await api('/api/tickets/mine');
          state.tickets = res.tickets || [];
        } catch {
          state.tickets = [];
        }
      }

      async function loadAdminData() {
        const dash = await api('/api/admin/dashboard');
        const allUsers = dash.users || [];
        state.adminUsers = allUsers;
        state.adminPendingUsers = allUsers.filter(
          (u) => !u.isAdmin && ((u.verificationStatus || (u.isVerified ? 'approved' : 'pending_review')) === 'pending_review' || (!u.isVerified && u.verificationStatus !== 'rejected'))
        );
        state.adminBookings = dash.bookings || [];
        state.adminTickets = dash.tickets || [];
        state.adminFeedbacks = dash.feedbacks || [];
        state.adminFeedbackMeta = dash.feedbackMeta || { total: 0, averageRating: 0 };
        state.adminMailStatus = dash.mailStatus || null;
        if (dash.referrals) state.adminReferrals = dash.referrals;
        state.adminLedger = dash.ledger || { totalClothes: 0, platformFees: 0, holderPayouts: 0, pendingPayoutsAmount: 0, paidOutAmount: 0, gatewayFeesCollected: 0 };
        if (dash.settings) {
          state.config.serviceActive = dash.settings.serviceActive !== false;
          state.config.serviceMessage = dash.settings.serviceMessage || state.config.serviceMessage;
          state.config.referralProgramActive = dash.settings.referralProgramActive !== false;
          state.config.referralRound = Number(dash.settings.referralRound || state.config.referralRound || 1);
          state.config.referralRoundStartedAt = dash.settings.referralRoundStartedAt || state.config.referralRoundStartedAt || null;
          if (Array.isArray(dash.settings.hostels) && dash.settings.hostels.length) {
            state.config.hostels = dash.settings.hostels;
          }
          state.config.fees = {
            customerGatewayFeePercent:
              dash.settings.customerGatewayFeePercent !== undefined
                ? Number(dash.settings.customerGatewayFeePercent)
                : getFeeRates().customerGatewayFeePercent,
            cardHolderFeePercent:
              dash.settings.cardHolderFeePercent !== undefined
                ? Number(dash.settings.cardHolderFeePercent)
                : getFeeRates().cardHolderFeePercent,
            gstPercent:
              dash.settings.gstPercent !== undefined
                ? Number(dash.settings.gstPercent)
                : getFeeRates().gstPercent,
          };
        }
      }

      async function refreshActiveViewData({ clearPaymentError = true } = {}) {
        if (!state.token) {
          state.user = null;
          setCachedUser(null);
          state.loading = false;
          render();
          return;
        }
        try {
          const cached = state.user;
          const canParallelPrefetch = Boolean(cached && cached.isVerified && !cached.isBanned && cached.hasPassword);
          if (canParallelPrefetch) {
            const targetView = resolveViewForState(state.activeView, cached);
            state.activeView = targetView;
            const tasks = [api('/api/users/me')];
            if (targetView === 'search') {
              if (clearPaymentError) state.paymentError = '';
              tasks.push(loadHolders());
            } else if (targetView === 'admin' && cached.isAdmin) {
              tasks.push(loadAdminData());
            } else if (targetView === 'leaderboard') {
              tasks.push(loadReferralLeaderboard());
            } else if (targetView === 'requester' || targetView === 'cardHolder') {
              tasks.push(loadBookings(), loadMyTickets(), loadReferralLeaderboard());
            }
            const [meRes] = await Promise.all(tasks);
            state.user = meRes.user;
            setCachedUser(state.user);
            state.activeView = resolveViewForState(state.activeView, state.user);
          } else {
            const meRes = await api('/api/users/me');
            state.user = meRes.user;
            setCachedUser(state.user);
            state.activeView = resolveViewForState(state.activeView, state.user);
            if (state.user.isVerified && !state.user.isBanned && state.user.hasPassword) {
              if (state.activeView === 'search') {
                if (clearPaymentError) state.paymentError = '';
                await loadHolders();
              } else if (state.activeView === 'admin' && state.user.isAdmin) {
                await loadAdminData();
              } else if (state.activeView === 'leaderboard') {
                await loadReferralLeaderboard();
              } else if (state.activeView === 'requester' || state.activeView === 'cardHolder') {
                await Promise.all([loadBookings(), loadMyTickets(), loadReferralLeaderboard()]);
              }
            }
          }
          if (['requester', 'cardHolder', 'admin', 'search'].includes(state.activeView)) {
            const curPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
            if (curPath === '/login' || curPath === '/register' || curPath === '/') {
              syncUrlForView(state.activeView, { replace: true });
            }
          }
        } catch (err) {
          if (err.status === 401) {
            setToken('');
            state.user = null;
            state.activeView = 'home';
          } else if (err.status === 403 && err.data?.needsPasswordSetup) {
            // Handled cleanly by mandatory renderSetPasswordGate()
          } else if (err.status === 503 && err.data?.serviceStopped) {
            if (err.data.schedule) state.config.schedule = err.data.schedule;
            else if (err.data.closedForDay === false) state.config.serviceActive = false;
          } else {
            showToast(err.message, 'error');
          }
        } finally {
          state.loading = false;
          render();
          maybeOpenReferralRewardPopup(state.user);
        }
      }

      const PATH_TO_VIEW = {
        '/': 'home',
        '/dashboard': 'dashboard',
        '/admin': 'admin',
        '/search': 'search',
        '/leaderboard': 'leaderboard',
        '/promote': 'promote',
        '/contact': 'contact',
        '/terms': 'terms',
        '/refunds': 'refunds',
        '/privacy': 'privacy',
        '/login': 'login',
        '/register': 'register',
        '/payment-failed': 'paymentFailed',
      };

      const VIEW_TO_PATH = {
        home: '/',
        dashboard: '/dashboard',
        requester: '/dashboard',
        cardHolder: '/dashboard',
        admin: '/admin',
        search: '/search',
        leaderboard: '/leaderboard',
        promote: '/promote',
        contact: '/contact',
        terms: '/terms',
        refunds: '/refunds',
        privacy: '/privacy',
        login: '/login',
        register: '/register',
        paymentFailed: '/payment-failed',
      };


export async function loadAdminPerformance() {
  if (!state.token || !state.user?.isAdmin) return;
  try {
    state.adminPerf = await api('/api/admin/performance');
  } catch (err) {
    showToast(err.message || 'Failed to load performance telemetry.', 'error');
  }
}

export       function getViewFromPathname(pathname) {
        const normalized = (pathname || '/').replace(/\/+$/, '') || '/';
        return PATH_TO_VIEW[normalized] || null;
      }

      function resolveViewForState(requestedView, user) {
        if (!user) {
          if (['dashboard', 'requester', 'cardHolder', 'admin', 'search'].includes(requestedView)) {
            return 'login';
          }
          return requestedView || 'home';
        }
        if (['home', 'login', 'register', 'dashboard'].includes(requestedView)) {
          return defaultViewForUser(user);
        }
        if (requestedView === 'admin' && !user.isAdmin) {
          return defaultViewForUser(user);
        }
        return requestedView || defaultViewForUser(user);
      }

      function syncUrlForView(view, { replace = false } = {}) {
        const targetPath = VIEW_TO_PATH[view];
        if (!targetPath) return;
        const currentPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
        if (replace) {
          window.history.replaceState({ view }, '', targetPath);
        } else if (currentPath !== targetPath) {
          window.history.pushState({ view }, '', targetPath);
        }
      }

      window.addEventListener('popstate', async (e) => {
        stopSelfieCamera();
        const mapped = (e.state && e.state.view) || getViewFromPathname(window.location.pathname);
        if (!mapped) {
          state.activeView = 'notFound';
          render();
          return;
        }
        const resolved = resolveViewForState(mapped, state.user);
        state.activeView = resolved;
        if (state.user && ['home', 'login', 'register', 'dashboard'].includes(mapped)) {
          syncUrlForView(resolved, { replace: true });
        }
        if (state.user && ['requester', 'cardHolder', 'admin', 'search', 'leaderboard'].includes(state.activeView)) {
          await refreshActiveViewData();
        } else {
          if (state.activeView === 'leaderboard' || state.activeView === 'home') {
            loadReferralLeaderboard().then(() => render());
          }
          render();
        }
      });

      window.addEventListener('pageshow', async (e) => {
        if (!e.persisted) return;
        stopSelfieCamera();
        const storedToken = sessionStorage.getItem(TOKEN_KEY) || '';
        if (storedToken && !state.token) {
          state.token = storedToken;
          state.user = getCachedUser();
        }
        const pathView = getViewFromPathname(window.location.pathname);
        state.activeView = resolveViewForState(pathView || state.activeView, state.user);
        if (state.token) {
          await refreshActiveViewData({ clearPaymentError: false });
        } else {
          render();
        }
      });


function startOtpCooldownTimer(seconds, inModal = false) {
  state.otp.cooldownSeconds = Math.max(0, Math.round(Number(seconds || 0)));
  if (otpTimerId) clearInterval(otpTimerId);
  if (state.otp.cooldownSeconds <= 0) return;
  otpTimerId = setInterval(() => {
    if (state.otp.cooldownSeconds <= 1) {
      state.otp.cooldownSeconds = 0;
      clearInterval(otpTimerId);
      otpTimerId = null;
      if (state.activeView === 'login' && !inModal) render({ force: true });
      else if (inModal && state.otp.resetMethod === 'otp') {
        ensureChunk('public').then((m) => m.openForgotPasswordModal());
      }
      return;
    }
    state.otp.cooldownSeconds -= 1;
    const sendBtn = document.querySelector('[data-action="send-login-otp"], [data-action="send-reset-otp"]');
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = sendBtn.dataset.action === 'send-reset-otp'
        ? `${state.otp.cooldownSeconds}s`
        : `Resend (${state.otp.cooldownSeconds}s)`;
    }
  }, 1000);
}

export async function requestEmailOtp(rawEmail, purpose = 'login', inModal = false) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    showToast('Enter your registered email address first.', 'error');
    return;
  }
  state.otp.email = email;
  state.otp.sending = true;
  state.otp.statusText = 'Sending 6-digit code...';
  const liveBtn = document.querySelector(inModal ? '[data-action="send-reset-otp"]' : '[data-action="send-login-otp"]');
  if (liveBtn) {
    liveBtn.disabled = true;
    liveBtn.textContent = 'Sending...';
  }
  try {
    const res = await api('/api/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email, purpose }),
    });
    state.otp.sending = false;
    state.otp.codeSent = true;
    state.otp.statusText = res.message || 'Code sent! Check your inbox (or Promotions/Updates).';
    startOtpCooldownTimer(res.retryAfterSeconds || 60, inModal);
    showToast('Verification code sent to your email!');
    if (inModal) {
      const m = await ensureChunk('public');
      m.openForgotPasswordModal();
    } else {
      render({ force: true });
    }
  } catch (err) {
    state.otp.sending = false;
    if (err.status === 429 && err.data?.retryAfterSeconds) {
      state.otp.statusText = err.message;
      startOtpCooldownTimer(err.data.retryAfterSeconds, inModal);
    }
    showToast(err.message || 'Could not send OTP.', 'error');
    if (inModal) {
      const m = await ensureChunk('public');
      m.openForgotPasswordModal();
    } else {
      render({ force: true });
    }
  }
}

export async function verifyOtpLogin(rawEmail, code) {
  const email = String(rawEmail || '').trim().toLowerCase();
  state.otp.email = email;
  state.otp.verifying = true;
  render({ force: true });
  try {
    const res = await api('/api/auth/verify-otp-login', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
    state.otp.verifying = false;
    stopSelfieCamera();
    setToken(res.token);
    state.user = res.user;
    setCachedUser(res.user);
    state.activeView = defaultViewForUser(res.user);
    syncUrlForView(state.activeView, { replace: true });
    showToast(`Welcome back, ${res.user.name}!`);
    await refreshActiveViewData();
  } catch (err) {
    state.otp.verifying = false;
    showToast(err.message || 'OTP verification failed.', 'error');
    render({ force: true });
  }
}

export async function resetPasswordWithOtp(rawEmail, code, newPassword, confirmPassword) {
  if (newPassword.length < 6) {
    showToast('New password must be at least 6 characters.', 'error');
    return;
  }
  if (newPassword !== confirmPassword) {
    showToast('Passwords do not match.', 'error');
    return;
  }
  try {
    const res = await api('/api/auth/reset-password-otp', {
      method: 'POST',
      body: JSON.stringify({ email: rawEmail, code, newPassword }),
    });
    stopSelfieCamera();
    setToken(res.token);
    state.user = res.user;
    setCachedUser(res.user);
    state.activeView = defaultViewForUser(res.user);
    syncUrlForView(state.activeView, { replace: true });
    closeModal();
    showToast('Password updated and signed in!');
    await refreshActiveViewData();
  } catch (err) {
    showToast(err.message || 'Could not reset password.', 'error');
  }
}

function initWebVitalsTracker() {
  if (vitalsObserverStarted || typeof PerformanceObserver === 'undefined') return;
  vitalsObserverStarted = true;
  const collected = {};
  let clsValue = 0;

  try {
    const nav = performance.getEntriesByType?.('navigation')?.[0];
    if (nav && nav.responseStart > 0) {
      collected.TTFB = Math.round(nav.responseStart);
    }
    const paintEntries = performance.getEntriesByType?.('paint') || [];
    const fcp = paintEntries.find((e) => e.name === 'first-contentful-paint');
    if (fcp) collected.FCP = Math.round(fcp.startTime);

    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) collected.LCP = Math.round(last.startTime);
    }).observe({ type: 'largest-contentful-paint', buffered: true });

    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) clsValue += entry.value;
      }
      collected.CLS = Math.round(clsValue * 1000) / 1000;
    }).observe({ type: 'layout-shift', buffered: true });

    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.interactionId && entry.duration > (collected.INP || 0)) {
          collected.INP = Math.round(entry.duration);
        }
      }
    }).observe({ type: 'event', buffered: true, durationThreshold: 40 });
  } catch {}

  let sentOnce = false;
  const flushVitals = () => {
    const metrics = Object.entries(collected).map(([name, value]) => ({
      name,
      value,
      path: window.location.pathname,
    }));
    if (!metrics.length) return;
    const payload = JSON.stringify({ metrics });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(`${API_BASE}/api/metrics/vitals`, new Blob([payload], { type: 'application/json' }));
    } else {
      fetch(`${API_BASE}/api/metrics/vitals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  };

  setTimeout(() => {
    if (!sentOnce) {
      sentOnce = true;
      flushVitals();
    }
  }, 4000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushVitals();
  });
}

      function renderHeader() {
        const header = document.getElementById('appHeader');
        const user = state.user;

        const navBtn = (view, label) => {
          const active = state.activeView === view;
          return `<button data-nav="${view}" class="px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer transition ${
            active ? 'bg-[#fdf2ee] text-[#be4016]' : 'text-zinc-600 hover:bg-zinc-100'
          }">${label}</button>`;
        };

        const showLeaderboardNav = state.config.referralProgramActive !== false;
        if (!user) {
          header.innerHTML = `
            <div class="max-w-[1040px] mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <button data-nav="home" class="flex items-center gap-2.5 cursor-pointer text-left">
                <div class="w-8 h-8 rounded-lg bg-[#d94e1f] text-white flex items-center justify-center font-extrabold text-sm font-display">LS</div>
                <div class="font-display font-extrabold text-lg text-zinc-900">LaundryShare</div>
                <span class="text-[11px] font-bold bg-[#fdf2ee] text-[#be4016] px-2 py-0.5 rounded-md border border-[#f5d5c8]">Peer Utility</span>
              </button>
              <div class="flex items-center gap-2">
                ${navBtn('home', 'Home')}
                ${showLeaderboardNav ? navBtn('leaderboard', '🏆 Leaderboard') : ''}
                ${navBtn('login', 'Sign In')}
                <button data-nav="register" class="btn-primary px-3.5 py-1.5 text-sm cursor-pointer">Register</button>
              </div>
            </div>
          `;
          return;
        }

        let navHtml = '';
        if (user.isVerified && !user.isBanned && user.hasPassword) {
          if (user.isAdmin) navHtml = navBtn('admin', 'Admin Panel');
          else if (user.isCardHolder) navHtml = navBtn('cardHolder', 'Card Holder');
          else navHtml = navBtn('requester', 'My Bookings') + navBtn('search', 'Find Card Holders');
          if (showLeaderboardNav) {
            navHtml += navBtn('leaderboard', '🏆 Leaderboard');
          }
        }

        header.innerHTML = `
          <div class="max-w-[1040px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-4 flex-wrap">
              <button data-nav="${defaultViewForUser(user)}" class="flex items-center gap-2 cursor-pointer">
                <div class="w-7 h-7 rounded-lg bg-[#d94e1f] text-white flex items-center justify-center font-extrabold text-xs font-display">LS</div>
                <span class="font-display font-extrabold text-base text-zinc-900">LaundryShare</span>
                <span class="text-[10px] font-bold bg-[#fdf2ee] text-[#be4016] px-1.5 py-0.5 rounded border border-[#f5d5c8]">Peer Utility</span>
              </button>
              <nav class="flex items-center gap-1">${navHtml}</nav>
            </div>
            <div class="flex items-center gap-2.5">
              <div class="text-right leading-tight">
                <div class="text-sm font-semibold text-zinc-900">${esc(user.name)}</div>
                <div class="text-xs text-zinc-500">${esc(user.hostel)} • ${user.isAdmin ? 'Admin' : user.isCardHolder ? 'Card Holder' : 'Requester'}</div>
              </div>
              <button data-action="open-password-modal" class="btn-secondary px-2.5 py-1.5 text-xs cursor-pointer">${user.hasPassword ? 'Password' : 'Set Password'}</button>
              <button data-action="logout" class="btn-secondary px-3 py-1.5 text-xs cursor-pointer">Sign Out</button>
            </div>
          </div>
        `;
      }

let renderSeq = 0;
export async function render({ force = false } = {}) {
  const mySeq = ++renderSeq;
  renderHeader();

  const main = document.getElementById('appMain');
  const user = state.user;

  // Determine required chunk and active focus to preserve
  const activeEl = document.activeElement;
  const activeFocusMeta = activeEl && main.contains(activeEl) && (activeEl.id || activeEl.name)
    ? {
        id: activeEl.id,
        name: activeEl.name,
        selStart: typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null,
        selEnd: typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null,
      }
    : null;

  let nextHtml = '';
  if (state.loading) {
    nextHtml = renderSkeletonCards(2);
  } else if (state.activeView === 'notFound') {
    const m = await ensureChunk('public');
    nextHtml = m.renderNotFoundPage();
  } else if (state.activeView === 'contact') {
    const m = await ensureChunk('public');
    nextHtml = m.renderContactPage();
  } else if (state.activeView === 'terms') {
    const m = await ensureChunk('public');
    nextHtml = m.renderTermsPage();
  } else if (state.activeView === 'refunds') {
    const m = await ensureChunk('public');
    nextHtml = m.renderRefundsPage();
  } else if (state.activeView === 'privacy') {
    const m = await ensureChunk('public');
    nextHtml = m.renderPrivacyPage();
  } else if (state.activeView === 'paymentFailed') {
    loadCashfreeSdk().catch(() => {});
    const m = await ensureChunk('dashboard');
    nextHtml = m.renderPaymentFailedPage();
  } else if (state.config.serviceActive === false && (!user || !user.isAdmin) && state.activeView !== 'login') {
    const m = await ensureChunk('public');
    nextHtml = m.renderServiceStopped();
  } else if (state.activeView === 'leaderboard') {
    const m = await ensureChunk('public');
    nextHtml = m.renderLeaderboardPage();
  } else if (state.activeView === 'promote') {
    const m = await ensureChunk('promo');
    nextHtml = m.renderPromotePage();
  } else if (!user) {
    const m = await ensureChunk('public');
    if (state.activeView === 'login') nextHtml = m.renderLogin();
    else if (state.activeView === 'register') nextHtml = m.renderRegister();
    else nextHtml = m.renderHome();
  } else if (user.isBanned) {
    nextHtml = `<div class="max-w-md mx-auto mt-10 surface-card p-7 text-center"><h2 class="text-lg font-bold text-red-700">Account Suspended</h2><p class="text-sm text-zinc-500 mt-2">Account suspended by admin.</p></div>`;
  } else if (!user.hasPassword) {
    const m = await ensureChunk('dashboard');
    nextHtml = m.renderSetPasswordGate();
  } else if (!user.isVerified && !user.isAdmin) {
    if (user.verificationStatus === 'rejected') {
      const m = await ensureChunk('dashboard');
      nextHtml = m.renderSelfieResubmitGate(user);
    } else {
      nextHtml = `<div class="max-w-md mx-auto mt-10 surface-card p-7 text-center"><span class="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">Resubmitted Selfie Under Review</span><h2 class="text-lg font-bold text-zinc-900 mt-3">Waiting for Admin Re-Verification</h2><p class="text-sm text-zinc-500 mt-1">We received your updated live selfie! An admin will verify it shortly before access resumes.</p></div>`;
    }
  } else if (user.needsAnnualUpdate && !user.isAdmin) {
    const m = await ensureChunk('dashboard');
    nextHtml = m.renderAnnualUpdate();
  } else if (state.activeView === 'search') {
    loadCashfreeSdk().catch(() => {});
    const m = await ensureChunk('dashboard');
    nextHtml = m.renderSearchCardHolders();
  } else if (state.activeView === 'cardHolder') {
    const m = await ensureChunk('dashboard');
    nextHtml = m.renderCardHolderDashboard();
  } else if (state.activeView === 'admin' && user.isAdmin) {
    const m = await ensureChunk('admin');
    nextHtml = m.renderAdminDashboard();
  } else {
    const fallback = defaultViewForUser(user);
    state.activeView = fallback;
    if (fallback === 'admin') {
      const m = await ensureChunk('admin');
      nextHtml = m.renderAdminDashboard();
    } else if (fallback === 'cardHolder') {
      const m = await ensureChunk('dashboard');
      nextHtml = m.renderCardHolderDashboard();
    } else {
      loadCashfreeSdk().catch(() => {});
      const m = await ensureChunk('dashboard');
      nextHtml = m.renderRequesterDashboard();
    }
  }

  if (mySeq !== renderSeq) return;
  if (!force && lastMainSig === nextHtml) return;
  lastMainSig = nextHtml;
  main.innerHTML = nextHtml;

  if (activeFocusMeta) {
    const target = activeFocusMeta.id
      ? document.getElementById(activeFocusMeta.id)
      : main.querySelector(`[name="${CSS.escape(activeFocusMeta.name)}"]`);
    if (target) {
      target.focus({ preventScroll: true });
      if (activeFocusMeta.selStart !== null && typeof target.setSelectionRange === 'function') {
        try { target.setSelectionRange(activeFocusMeta.selStart, activeFocusMeta.selEnd); } catch {}
      }
    }
  }

  if (window.lucide) window.lucide.createIcons();
  attachSelfieStreamToDom();
  observeVirtualSentinels();
  if (state.activeView === 'promote') {
    ensureChunk('promo').then((m) => m.renderPromoCanvasPreview());
  }
}

let virtualObserver = null;
function observeVirtualSentinels() {
  if (virtualObserver) {
    virtualObserver.disconnect();
    virtualObserver = null;
  }
  if (typeof IntersectionObserver === 'undefined') return;
  const sentinel = document.querySelector('[data-virtual-sentinel]');
  if (!sentinel) return;
  virtualObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const kind = entry.target.dataset.virtualSentinel;
        if (kind === 'search') state.searchVisibleCount = Number(state.searchVisibleCount || 12) + 12;
        else if (kind === 'admin-users') state.adminUsersVisibleCount = Number(state.adminUsersVisibleCount || 25) + 25;
        else if (kind === 'admin-bookings') state.adminBookingsVisibleCount = Number(state.adminBookingsVisibleCount || 25) + 25;
        render();
        break;
      }
    },
    { rootMargin: '200px' }
  );
  virtualObserver.observe(sentinel);
}

      function resolveMatchingHostel(raw) {
        const clean = String(raw || '').trim();
        if (!clean || clean.toUpperCase() === 'ALL') return '';
        const list = getHostels();
        return list.find((h) => String(h).toLowerCase() === clean.toLowerCase()) || '';
      }

      async function bootstrap() {
        const bootParams = new URLSearchParams(window.location.search);
        const refParam = String(bootParams.get('ref') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const rawHostelParam = String(bootParams.get('hostel') || '').trim();
        const hasHostelParam = Boolean(rawHostelParam && rawHostelParam.toUpperCase() !== 'ALL');
        const hasValidRefParam = Boolean(refParam && refParam.length >= 4 && refParam.length <= 20);
        if (hasValidRefParam) {
          try {
            localStorage.setItem('ls_referral_code', refParam);
            localStorage.setItem('ls_referral_locked', '1');
          } catch {}
          state.registerForm.referralCode = refParam;
          state.registerForm.referralCodeLocked = true;
        } else {
          try {
            const savedRef = localStorage.getItem('ls_referral_code') || '';
            const savedLocked = localStorage.getItem('ls_referral_locked') === '1';
            if (savedRef) {
              state.registerForm.referralCode = savedRef;
              state.registerForm.referralCodeLocked = savedLocked;
            }
          } catch {}
        }

        if (hasHostelParam) {
          const matched = resolveMatchingHostel(rawHostelParam);
          const toStore = matched || rawHostelParam;
          state.registerForm.hostel = toStore;
          state.promoHostel = toStore;
          try {
            localStorage.setItem('ls_promo_hostel', toStore);
          } catch {}
        } else {
          try {
            const savedHostel = localStorage.getItem('ls_promo_hostel') || '';
            const matchedSaved = resolveMatchingHostel(savedHostel);
            if (matchedSaved) state.registerForm.hostel = matchedSaved;
          } catch {}
        }

        if ((hasValidRefParam || hasHostelParam) && !bootParams.get('order_id')) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        const initialPathView = getViewFromPathname(window.location.pathname);
        const cachedUser = state.token ? getCachedUser() : null;
        if (!initialPathView) {
          state.activeView = 'notFound';
          state.loading = false;
        } else if (cachedUser) {
          state.user = cachedUser;
          state.activeView = resolveViewForState(initialPathView, cachedUser);
          if (['home', 'login', 'register', 'dashboard'].includes(initialPathView)) {
            syncUrlForView(state.activeView, { replace: true });
          }
          state.loading = false;
        } else if ((hasValidRefParam || hasHostelParam) && !bootParams.get('order_id')) {
          state.activeView = 'register';
          syncUrlForView('register', { replace: true });
          state.loading = false;
        } else {
          state.activeView = resolveViewForState(initialPathView, null);
          state.loading = Boolean(state.token);
        }
        render();

        await Promise.all([loadConfig(), loadReferralLeaderboard(), refreshActiveViewData()]);
        // Re-resolve after loadConfig() so Admin-added hostels match cleanly
        if (hasHostelParam || state.registerForm.hostel) {
          const desired = hasHostelParam ? rawHostelParam : state.registerForm.hostel;
          const matchedAfterConfig = resolveMatchingHostel(desired);
          if (matchedAfterConfig) {
            state.registerForm.hostel = matchedAfterConfig;
            if (hasHostelParam) state.promoHostel = matchedAfterConfig;
            try {
              if (hasHostelParam) localStorage.setItem('ls_promo_hostel', matchedAfterConfig);
            } catch {}
          }
        }
        if ((hasValidRefParam || hasHostelParam) && !state.user && !bootParams.get('order_id')) {
          state.activeView = 'register';
          syncUrlForView('register', { replace: true });
        }
        render();

        const params = new URLSearchParams(window.location.search);
        const returnedOrderId = params.get('order_id');
        if (returnedOrderId) {
          let pendingMeta = {};
          try {
            pendingMeta = JSON.parse(sessionStorage.getItem('ls_pending_cf') || '{}') || {};
          } catch {}
          window.history.replaceState({}, document.title, window.location.pathname);
          if (state.token) {
            await verifyAndFinalizeOrder(returnedOrderId, pendingMeta);
          } else {
            state.failedPayment = {
              orderId: returnedOrderId,
              cardHolderId: '',
              clothCount: 1,
              amount: 0,
              status: 'AUTH_REQUIRED',
              error: 'Please sign in to verify your payment order with Cashfree.',
            };
            state.activeView = 'paymentFailed';
            render();
          }
        } else if (!hasValidRefParam && !hasHostelParam) {
          setTimeout(() => { ensureChunk('public').then((m) => m.maybeOpenWelcomeOfferModal()).catch(() => {}); }, 350);
        }
      }

      async function handleGoogleSignIn() {
        if (!state.config.firebase || !state.config.firebase.apiKey) {
          showToast('Google Sign-In is temporarily unavailable. Please sign in with Email & Password.', 'error');
          return;
        }
        try {
          const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup }] = await Promise.all([
            import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
            import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
          ]);
          const app = getApps().length ? getApps()[0] : initializeApp(state.config.firebase);
          const auth = getAuth(app);
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          const cred = await signInWithPopup(auth, provider);
          const firebaseIdToken = await cred.user.getIdToken();

          try {
            const loginRes = await api('/api/auth/login', {
              method: 'POST',
              body: JSON.stringify({ firebaseIdToken }),
            });
            stopSelfieCamera();
            setToken(loginRes.token);
            state.user = loginRes.user;
            setCachedUser(loginRes.user);
            state.activeView = defaultViewForUser(loginRes.user);
            syncUrlForView(state.activeView, { replace: true });
            showToast(`Welcome back, ${loginRes.user.name}!`);
            await refreshActiveViewData();
          } catch (loginErr) {
            if (loginErr.status === 404 && loginErr.data?.needsRegistration) {
              const unmatchedEmail = loginErr.data.email || cred.user.email || '';
              state.registerForm.email = unmatchedEmail;
              state.registerForm.name = loginErr.data.name || cred.user.displayName || '';
              state.registerForm.firebaseIdToken = firebaseIdToken;
              if (!state.registerForm.referralCode) {
                try {
                  const savedRef = localStorage.getItem('ls_referral_code') || '';
                  const savedLocked = localStorage.getItem('ls_referral_locked') === '1';
                  if (savedRef) {
                    state.registerForm.referralCode = savedRef;
                    state.registerForm.referralCodeLocked = savedLocked;
                  }
                  const savedHostel = localStorage.getItem('ls_promo_hostel') || '';
                  const matchedHostel = resolveMatchingHostel(savedHostel);
                  if (matchedHostel) state.registerForm.hostel = matchedHostel;
                } catch {}
              }
              state.activeView = 'register';
              syncUrlForView('register');
              render();
              showToast(
                unmatchedEmail
                  ? `No existing account for ${unmatchedEmail} — complete registration or sign in with your registered email.`
                  : 'Google account verified — complete your details & set a mandatory password.',
                'info'
              );
            } else {
              throw loginErr;
            }
          }
        } catch (err) {
          showToast(err.message || 'Google Sign-In failed.', 'error');
        }
      }


      document.addEventListener('click', async (e) => {
        const btn = e.target.closest('button, a[data-nav], [data-nav]');
        if (!btn) return;
        if (btn.tagName === 'A' && btn.dataset.nav) {
          e.preventDefault();
        }

        if (btn.dataset.homeSim) {
          state.homeSimClothes = Number(btn.dataset.homeSim);
          render();
          return;
        }

        if (btn.dataset.openWelcome) {
          const m = await ensureChunk('public');
          m.openWelcomeOfferModal();
          return;
        }
        if (btn.dataset.loginMode) {
          state.otp.mode = btn.dataset.loginMode === 'otp' ? 'otp' : 'password';
          render();
          return;
        }
        if (btn.dataset.resetMethod) {
          state.otp.resetMethod = btn.dataset.resetMethod === 'google' ? 'google' : 'otp';
          const m = await ensureChunk('public');
          m.openForgotPasswordModal();
          return;
        }
        if (btn.dataset.action === 'send-login-otp') {
          const inp = document.getElementById('otpLoginEmail');
          await requestEmailOtp(inp ? inp.value : state.otp.email, 'login', false);
          return;
        }
        if (btn.dataset.action === 'send-reset-otp') {
          const inp = document.getElementById('otpResetEmail');
          await requestEmailOtp(inp ? inp.value : state.otp.email, 'reset', true);
          return;
        }
        if (btn.dataset.action === 'load-more-holders') {
          state.searchVisibleCount = Number(state.searchVisibleCount || 12) + 12;
          render();
          return;
        }
        if (btn.dataset.action === 'admin-more-users') {
          state.adminUsersVisibleCount = Number(state.adminUsersVisibleCount || 25) + 25;
          render();
          return;
        }
        if (btn.dataset.action === 'admin-more-bookings') {
          state.adminBookingsVisibleCount = Number(state.adminBookingsVisibleCount || 25) + 25;
          render();
          return;
        }
        if (btn.dataset.action === 'refresh-perf') {
          await loadAdminPerformance();
          render();
          return;
        }

        if (btn.dataset.claimWelcome) {
          closeModal();
          stopSelfieCamera();
          state.activeView = resolveViewForState(btn.dataset.claimWelcome, state.user);
          syncUrlForView(state.activeView);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (state.user && !['home', 'login', 'register'].includes(state.activeView)) {
            await refreshActiveViewData();
          } else {
            render();
          }
          return;
        }

        if (btn.dataset.nav) {
          stopSelfieCamera();
          const requested = btn.dataset.nav;
          state.activeView = resolveViewForState(requested, state.user);
          syncUrlForView(state.activeView);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (state.activeView !== 'search') state.paymentError = '';
          render();
          if (state.activeView === 'leaderboard' || state.activeView === 'home' || state.activeView === 'promote') {
            loadReferralLeaderboard().then(() => render());
          }
          if (
            state.user &&
            !['home', 'login', 'register', 'leaderboard', 'promote', 'contact', 'terms', 'refunds', 'privacy', 'paymentFailed', 'notFound'].includes(
              state.activeView
            )
          ) {
            await refreshActiveViewData();
          }
          return;
        }

        if (btn.dataset.action === 'copy-referral-link') {
          const code = btn.dataset.refCode || state.user?.referralCode || state.myReferralStats?.referralCode || '';
          const url = getReferralShareUrl(code);
          if (!url) {
            showToast('Your referral link is loading — please try again in a moment.', 'info');
            return;
          }
          try {
            await navigator.clipboard.writeText(url);
            showToast('Referral sharing link copied! Share it with hostel friends.');
          } catch {
            showToast(`Share link: ${url}`, 'info');
          }
          return;
        }

        if (btn.dataset.action === 'share-referral-whatsapp') {
          const code = btn.dataset.refCode || state.user?.referralCode || state.myReferralStats?.referralCode || '';
          const url = getReferralShareUrl(code);
          if (!url) {
            showToast('Your referral link is loading — please try again in a moment.', 'info');
            return;
          }
          const msg = `Join LaundryShare (₹10/cloth hostel laundry sharing & 1st cloth FREE on your first booking!) using my referral link: ${url}`;
          window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
          return;
        }

        if (btn.dataset.action === 'download-promo-poster') {
          (await ensureChunk('promo')).downloadPromoPosterPng();
          return;
        }

        if (btn.dataset.action === 'print-promo-poster') {
          (await ensureChunk('promo')).printPromoPoster();
          return;
        }

        if (btn.dataset.copyPromo) {
          const m = await ensureChunk('promo');
          const user = state.user;
          const refCode = user && !user.isAdmin ? (user.referralCode || state.myReferralStats?.referralCode || '') : '';
          const selectedHostel = state.promoHostel || (user?.hostel && !user?.isAdmin ? user.hostel : 'ALL');
          const cleanHostel = selectedHostel && selectedHostel !== 'ALL' ? String(selectedHostel).trim() : '';
          const shareUrl = refCode
            ? getReferralShareUrl(refCode, cleanHostel)
            : `${window.location.origin}/register${cleanHostel ? `?hostel=${encodeURIComponent(cleanHostel)}` : ''}`;
          const tpl = m.getPromoTemplates(shareUrl, selectedHostel).find((t) => t.id === btn.dataset.copyPromo);
          if (tpl) {
            try {
              await navigator.clipboard.writeText(tpl.text);
              showToast(`Copied "${tpl.title}"! Ready to paste in LPU groups.`);
            } catch {
              showToast(tpl.text, 'info');
            }
          }
          return;
        }

        if (btn.dataset.action === 'toggle-free-day-mode') {
          state.useFreeDayReward = !state.useFreeDayReward;
          render();
          return;
        }

        if (btn.dataset.action === 'claim-referral-reward') {
          markRewardPopupSeenIfOpen();
          closeModal();
          state.useFreeDayReward = true;
          state.activeView = resolveViewForState('search', state.user);
          syncUrlForView(state.activeView);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (state.user) {
            await refreshActiveViewData();
          } else {
            render();
          }
          return;
        }

        if (btn.dataset.openQuickQuery) {
          const [cat = 'General / Contact Query', subj = ''] = String(btn.dataset.openQuickQuery).split('|');
          if (state.user && state.user.isVerified && !state.user.isBanned && state.user.hasPassword) {
            (await ensureChunk('dashboard')).openRaiseTicketModal({ category: cat, subject: subj });
          } else {
            state.queryDraft = { category: cat, subject: subj };
            state.publicQuerySuccess = null;
            state.activeView = 'contact';
            syncUrlForView('contact');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            render();
          }
          return;
        }

        if (btn.dataset.ticketPreset) {
          const [cat = 'Other', subj = ''] = String(btn.dataset.ticketPreset).split('|');
          const form = document.getElementById('raiseTicketForm');
          if (form) {
            const catEl = form.elements.namedItem('category');
            const subjEl = form.elements.namedItem('subject');
            if (catEl) catEl.value = cat;
            if (subjEl && subj) subjEl.value = subj;
          }
          return;
        }

        if (btn.dataset.redeemFreeDayHolder) {
          const holderId = btn.dataset.redeemFreeDayHolder;
          const holder = state.cardHolders.find((h) => h._id === holderId);
          if (!holder) return;
          const count = Math.min(state.selectedClothes[holderId] || Math.min(3, holder.remainingSlots), holder.remainingSlots);
          try {
            state.payingHolderId = holderId;
            render();
            const res = await api('/api/bookings/redeem-free-day', {
              method: 'POST',
              body: JSON.stringify({ cardHolderId: holderId, clothCount: count }),
            });
            state.payingHolderId = '';
            if (state.user) {
              state.user.freeLaundryDayCredits = Number(res.freeLaundryDayCredits ?? Math.max(0, Number(state.user.freeLaundryDayCredits || 1) - 1));
              setCachedUser(state.user);
            }
            showToast(`Free 1-Day Laundry booked (${count} cloth${count > 1 ? 'es' : ''} for ₹0)!`);
            state.activeView = 'requester';
            syncUrlForView('requester', { replace: true });
            await refreshActiveViewData();
          } catch (err) {
            state.payingHolderId = '';
            showToast(err.message || 'Could not redeem free laundry day.', 'error');
            render();
          }
          return;
        }

        if (btn.dataset.action === 'start-selfie') {
          await startSelfieCamera(btn.dataset.selfieTarget || 'register');
          return;
        }

        if (btn.dataset.action === 'capture-selfie') {
          captureSelfieSnapshot(btn.dataset.selfieTarget || 'register');
          return;
        }

        if (btn.dataset.action === 'stop-selfie') {
          syncFormsFromDom();
          stopSelfieCamera(true);
          render();
          return;
        }

        if (btn.dataset.action === 'logout') {
          stopSelfieCamera();
          setToken('');
          state.user = null;
          state.bookings = [];
          state.tickets = [];
          state.cardHolders = [];
          state.adminFeedbacks = [];
          state.myReferralStats = null;
          state.adminReferrals = null;
          state.failedPayment = null;
          state.feedbackPromptDismissed = false;
          state.activeView = 'home';
          syncUrlForView('home', { replace: true });
          render();
          showToast('Signed out', 'info');
          return;
        }

        if (btn.dataset.action === 'google-login') {
          await handleGoogleSignIn();
          return;
        }

        if (btn.dataset.action === 'open-password-modal') {
          (await ensureChunk('dashboard')).openSetPasswordModal({ afterGoogleLogin: false });
          return;
        }

        if (btn.dataset.action === 'open-feedback-modal') {
          (await ensureChunk('dashboard')).openFeedbackModal();
          return;
        }

        if (btn.dataset.action === 'dismiss-feedback-modal') {
          state.feedbackPromptDismissed = true;
          closeModal();
          return;
        }

        if (btn.dataset.feedbackRating) {
          state.feedbackRating = Number(btn.dataset.feedbackRating);
          const wrap = document.getElementById('feedbackStarsWrap');
          if (wrap) wrap.innerHTML = (await ensureChunk('dashboard')).renderFeedbackStarButtons();
          return;
        }

        if (btn.dataset.action === 'recheck-failed-payment') {
          if (state.failedPayment?.orderId) {
            await (await ensureChunk('dashboard')).verifyAndFinalizeOrder(state.failedPayment.orderId, state.failedPayment);
          }
          return;
        }

        if (btn.dataset.action === 'retry-failed-payment') {
          if (state.failedPayment?.cardHolderId) {
            await (await ensureChunk('dashboard')).handleCashfreeCheckout(state.failedPayment.cardHolderId, state.failedPayment.clothCount || 1);
          } else {
            state.activeView = 'search';
            render();
          }
          return;
        }

        if (btn.dataset.action === 'admin-approve-all') {
          try {
            const res = await api('/api/admin/approve-all-pending', { method: 'POST', body: JSON.stringify({}) });
            showToast(`Approved ${res.approvedCount || 0} waiting student(s)!`);
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'admin-send-approval-report') {
          try {
            showToast('Sending approval report to durgasravan21@gmail.com...');
            const res = await api('/api/admin/approval-report/send', { method: 'POST', body: JSON.stringify({}) });
            if (res.mailResult?.sent) {
              showToast(`Approval report (${res.pendingCount} waiting) sent to durgasravan21@gmail.com!`);
            } else {
              showToast(res.mailResult?.reason || 'Approval report failed.', 'error');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'admin-test-mail') {
          try {
            const targetTo = (document.getElementById('adminTestMailTo')?.value || '').trim();
            showToast(`Testing email delivery${targetTo ? ' to ' + targetTo : ''}...`);
            const res = await api('/api/admin/mail-test', {
              method: 'POST',
              body: JSON.stringify(targetTo ? { to: targetTo } : {}),
            });
            state.adminMailStatus = res.mailStatus || state.adminMailStatus;
            state.adminMailReport = {
              failedCount: res.sent ? 0 : 1,
              summary: res.sent
                ? `Test mail sent via ${res.provider}${targetTo ? ' to ' + targetTo : ''}!`
                : `Test mail failed: ${res.reason || 'Unknown error'}`,
              sentTo: res.sent ? [targetTo || state.adminMailStatus?.senderEmail || 'laundryshareservice@gmail.com'] : [],
              failed: res.sent ? [] : [{ email: targetTo || 'service', reason: res.reason || 'Failed' }],
              skippedCount: 0,
            };
            if (res.sent) {
              showToast(`Test mail sent via ${res.provider}!`);
            } else {
              showToast(res.reason || 'Test mail failed.', 'error');
            }
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'admin-resend-onboarding') {
          try {
            showToast('Sending onboarding mails sequentially to students...');
            const res = await api('/api/admin/mail-onboarding-all', { method: 'POST', body: JSON.stringify({}) });
            state.adminMailStatus = res.mailStatus || state.adminMailStatus;
            state.adminMailReport = {
              failedCount: res.failedCount || 0,
              skippedCount: res.skippedCount || 0,
              sentTo: res.sentTo || [],
              failed: res.failed || [],
              summary:
                res.sentCount > 0 && res.failedCount === 0
                  ? `Welcome email delivered to all ${res.sentCount} real student account(s)!`
                  : `Sent ${res.sentCount}/${res.total} (${res.failedCount} failed${res.sampleReason ? ': ' + res.sampleReason : ''})`,
            };
            if (res.sentCount > 0 && res.failedCount === 0) {
              showToast(`Sent welcome email to all ${res.sentCount} students!`);
            } else {
              showToast(state.adminMailReport.summary, res.sentCount > 0 ? 'info' : 'error');
            }
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'admin-send-offer-mail') {
          try {
            showToast('Sending 1-cloth-free offer email to eligible students...');
            const res = await api('/api/admin/mail-offer-all', {
              method: 'POST',
              body: JSON.stringify({ onlyEligible: true }),
            });
            state.adminMailStatus = res.mailStatus || state.adminMailStatus;
            state.adminMailReport = {
              failedCount: res.failedCount || 0,
              skippedCount: res.skippedCount || 0,
              skippedAlreadyBooked: res.skippedAlreadyBooked || 0,
              sentTo: res.sentTo || [],
              failed: res.failed || [],
              summary:
                res.sentCount > 0 && res.failedCount === 0
                  ? `1-cloth-free offer email delivered to all ${res.sentCount} eligible student account(s)!`
                  : `Offer mail: sent ${res.sentCount}/${res.total} (${res.failedCount} failed${res.sampleReason ? ': ' + res.sampleReason : ''})`,
            };
            if (res.sentCount > 0 && res.failedCount === 0) {
              showToast(`Sent 1-cloth-free offer email to ${res.sentCount} eligible student(s)!`);
            } else {
              showToast(state.adminMailReport.summary, res.sentCount > 0 ? 'info' : 'error');
            }
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'admin-send-referral-mail') {
          try {
            showToast('Sending referral leaderboard emails to all registered students...');
            const res = await api('/api/admin/mail-referrals-all', {
              method: 'POST',
              body: JSON.stringify({}),
            });
            state.adminMailStatus = res.mailStatus || state.adminMailStatus;
            state.adminMailReport = {
              failedCount: res.failedCount || 0,
              skippedCount: res.skippedCount || 0,
              sentTo: res.sentTo || [],
              failed: res.failed || [],
              summary:
                res.sentCount > 0 && res.failedCount === 0
                  ? `Referral link & leaderboard email delivered to all ${res.sentCount} registered student(s)!`
                  : `Referral mail: sent ${res.sentCount}/${res.total} (${res.failedCount} failed${res.sampleReason ? ': ' + res.sampleReason : ''})`,
            };
            if (res.sentCount > 0 && res.failedCount === 0) {
              showToast(`Sent referral email to all ${res.sentCount} student(s)!`);
            } else {
              showToast(state.adminMailReport.summary, res.sentCount > 0 ? 'info' : 'error');
            }
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'copy-apps-script') {
          const scriptCode = `function doPost(e) {\n  var p = JSON.parse(e.postData.contents || '{}');\n  if (!p.to || !p.subject || (!p.html && !p.text)) return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Missing fields' })).setMimeType(ContentService.MimeType.JSON);\n  GmailApp.sendEmail(p.to, p.subject, p.text || '', { htmlBody: p.html || undefined, name: p.senderName || 'LaundryShare' });\n  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);\n}`;
          navigator.clipboard?.writeText(scriptCode).then(() => showToast('Google Apps Script code copied!')).catch(() => showToast('Copy failed — please check permissions.', 'error'));
          return;
        }

        if (btn.dataset.previewPromo) {
          const adminMod = await ensureChunk('admin');
          const poster = adminMod.getPromoPosterById(btn.dataset.previewPromo);
          if (poster) adminMod.openPromoPreviewModal(poster);
          return;
        }

        if (btn.dataset.copyPromoUrl) {
          navigator.clipboard?.writeText(btn.dataset.copyPromoUrl)
            .then(() => showToast('Promo link copied!'))
            .catch(() => showToast('Copy failed — please check permissions.', 'error'));
          return;
        }

        if (btn.dataset.copyPromoMsg) {
          const adminMod = await ensureChunk('admin');
          const tpl = adminMod.getPromoMessageById(btn.dataset.copyPromoMsg);
          if (tpl) {
            navigator.clipboard?.writeText(tpl.text)
              .then(() => showToast(`Copied "${tpl.title}"!`))
              .catch(() => showToast('Copy failed — please check permissions.', 'error'));
          }
          return;
        }

        if (btn.dataset.sharePromo || btn.dataset.shareQr) {
          const adminMod = await ensureChunk('admin');
          const item = btn.dataset.sharePromo
            ? adminMod.getPromoPosterById(btn.dataset.sharePromo)
            : adminMod.getPromoQrById(btn.dataset.shareQr);
          if (!item) return;
          const shareText = item.caption || `LaundryShare — ${item.targetUrl}`;
          const prevLabel = btn.textContent;
          btn.disabled = true;
          btn.textContent = 'Preparing...';
          try {
            const resp = await fetch(item.url);
            if (!resp.ok) throw new Error('Could not load image.');
            const blob = await resp.blob();
            const file = new File([blob], item.download, { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({
                title: `LaundryShare — ${item.title}`,
                text: shareText,
                files: [file],
              });
              showToast('Shared!');
            } else {
              const objUrl = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = objUrl;
              a.download = item.download;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
              navigator.clipboard?.writeText(shareText).catch(() => {});
              showToast('Image downloaded & caption copied — ready to attach on WhatsApp / Canva!');
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
            showToast(err?.message || 'Share failed — use Download PNG.', 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = prevLabel;
          }
          return;
        }

        if (btn.dataset.action === 'open-forgot-password') {
          (await ensureChunk('public')).openForgotPasswordModal();
          return;
        }

        if (btn.dataset.action === 'open-ticket-modal') {
          (await ensureChunk('dashboard')).openRaiseTicketModal();
          return;
        }

        if (btn.dataset.action === 'clear-payment-error') {
          state.paymentError = '';
          render();
          return;
        }

        if (btn.dataset.regRole) {
          syncFormsFromDom();
          state.registerForm.role = btn.dataset.regRole;
          render();
          return;
        }

        if (btn.dataset.regDay) {
          syncFormsFromDom();
          const day = btn.dataset.regDay;
          const days = state.registerForm.depositDays;
          if (days.includes(day)) state.registerForm.depositDays = days.filter((d) => d !== day);
          else if (days.length < 2) state.registerForm.depositDays = [...days, day];
          else showToast('Pick exactly 2 deposit days per week.', 'error');
          render();
          return;
        }

        if (btn.dataset.action === 'remove-coupon') {
          state.appliedCoupon = null;
          state.couponInput = '';
          state.couponError = '';
          showToast('Coupon removed.', 'info');
          render();
          return;
        }

        if (btn.dataset.bookHolder || btn.dataset.payHolder) {
          const holderId = btn.dataset.bookHolder || btn.dataset.payHolder;
          const holder = state.cardHolders.find((h) => h._id === holderId);
          if (!holder) return;
          const hasDiscountPass =
            state.useFreeDayReward !== false &&
            (Number(state.user?.referralDiscount50Credits || 0) > 0 ||
              Number(state.user?.referralDiscount25Credits || 0) > 0);
          const offerEligible = Boolean(state.user && state.user.isFirstBookingEligible && !hasDiscountPass && !state.appliedCoupon);
          const defaultCount = offerEligible && holder.remainingSlots >= 2 ? 2 : Math.min(3, holder.remainingSlots);
          const count = Math.min(state.selectedClothes[holderId] || defaultCount, holder.remainingSlots);
          await (await ensureChunk('dashboard')).handleCashfreeCheckout(
            holderId,
            count,
            state.useFreeDayReward !== false,
            hasDiscountPass ? '' : (state.appliedCoupon?.code || '')
          );
          return;
        }

        if (btn.dataset.confirmReceipt) {
          try {
            await api(`/api/bookings/${btn.dataset.confirmReceipt}/confirm`, { method: 'PATCH' });
            showToast('Receipt confirmed! Booking complete.');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.extendBooking) {
          try {
            const res = await api(`/api/bookings/${btn.dataset.extendBooking}/extend`, { method: 'PATCH' });
            showToast(`Return deadline extended by +2 days (${res.booking.extendCount}/2 used).`);
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.cancelBooking) {
          try {
            await api(`/api/bookings/${btn.dataset.cancelBooking}/cancel`, { method: 'PATCH' });
            showToast('Booking cancelled and refund recorded.', 'info');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.reportBooking) {
          (await ensureChunk('dashboard')).openDisputeModal(btn.dataset.reportBooking);
          return;
        }

        if (btn.dataset.action === 'toggle-availability') {
          const todayName = state.user.todayWeekdayIST || state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
          const todayIST = state.user.todayIST || state.config.todayIST || '';
          const depositDays = Array.isArray(state.user.depositDays) ? state.user.depositDays : [];
          const isDepositDayToday = depositDays.includes(todayName);
          const uploadedToday = Boolean(
            state.user.uploadedToday === true || (todayIST && state.user.selfClothesDate === todayIST)
          );
          if (!state.user.isAvailable) {
            if (!isDepositDayToday) {
              showToast(`Locked today (${todayName}). Unlocks on ${depositDays.join(' & ') || 'your deposit days'}.`, 'info');
              return;
            }
            if (!uploadedToday) {
              showToast("Upload or confirm today's cloth count first so Availability turns ON for today.", 'info');
              return;
            }
          }
          try {
            const res = await api(`/api/users/${state.user._id}`, {
              method: 'PATCH',
              body: JSON.stringify({ isAvailable: !state.user.isAvailable }),
            });
            state.user = res.user;
            setCachedUser(res.user);
            showToast(state.user.isAvailable ? 'Availability ON for today.' : 'Availability paused.', 'info');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'confirm-today-upload') {
          const todayName = state.user.todayWeekdayIST || state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
          const depositDays = Array.isArray(state.user.depositDays) ? state.user.depositDays : [];
          if (!depositDays.includes(todayName)) {
            showToast(`Locked today (${todayName}). Unlocks on ${depositDays.join(' & ') || 'your deposit days'}.`, 'info');
            return;
          }
          const count = Number(state.user.selfClothesToday || 0);
          try {
            const res = await api(`/api/users/${state.user._id}`, {
              method: 'PATCH',
              body: JSON.stringify({ selfClothesToday: count, isAvailable: true }),
            });
            state.user = res.user;
            setCachedUser(res.user);
            showToast(
              `${
                res.user.isAvailable
                  ? `Uploaded (${res.user.selfClothesToday} own clothes) — Availability turned ON for today.`
                  : `Uploaded ${res.user.selfClothesToday} own clothes for today.`
              }${res.referralCredited ? ' Referral accepted (+1 pt to your friend)!' : ''}`,
              'success'
            );
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.selfDelta) {
          const todayName = state.user.todayWeekdayIST || state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
          const depositDays = Array.isArray(state.user.depositDays) ? state.user.depositDays : [];
          if (!depositDays.includes(todayName)) {
            showToast(`Locked today (${todayName}). Unlocks on ${depositDays.join(' & ') || 'your deposit days'}.`, 'info');
            return;
          }
          const delta = Number(btn.dataset.selfDelta);
          const booked = Number(state.user.bookedByOthersToday || 0);
          const maxSelf = Math.max(0, 9 - booked);
          const prevCount = Number(state.user.selfClothesToday || 0);
          const next = Math.max(0, Math.min(maxSelf, prevCount + delta));
          if (next === prevCount) return;

          state.user.selfClothesToday = next;
          state.user.remainingSlots = Math.max(0, 9 - next - booked);
          state.user.uploadedToday = true;
          if (state.user.todayIST || state.config.todayIST) {
            state.user.selfClothesDate = state.user.todayIST || state.config.todayIST;
          }
          if (state.user.upiId) {
            state.user.isAvailable = true;
          }
          setCachedUser(state.user);
          render();

          clearTimeout(window.__lsSelfTimer);
          const targetUserId = state.user._id;
          window.__lsSelfTimer = setTimeout(async () => {
            try {
              const latestCount = Number(state.user?.selfClothesToday ?? next);
              const res = await api(`/api/users/${targetUserId}`, {
                method: 'PATCH',
                body: JSON.stringify({ selfClothesToday: latestCount }),
              });
              if (state.user && String(state.user._id) === String(res.user._id)) {
                state.user = res.user;
                setCachedUser(res.user);
                render();
              }
            } catch (err) {
              showToast(err.message, 'error');
              await refreshActiveViewData();
            }
          }, 280);
          return;
        }

        if (btn.dataset.action === 'lock-self-clothes') {
          const todayName = state.user.todayWeekdayIST || state.config.todayWeekdayIST || VALID_DAYS[new Date().getDay()];
          const depositDays = Array.isArray(state.user.depositDays) ? state.user.depositDays : [];
          if (!depositDays.includes(todayName)) {
            showToast(`Locked today (${todayName}). Unlocks on ${depositDays.join(' & ') || 'your deposit days'}.`, 'info');
            return;
          }
          clearTimeout(window.__lsSelfTimer);
          const fixedCount = Number(state.user.selfClothesToday || 0);
          const prevLocked = Boolean(state.user.selfClothesLocked);
          const prevAvail = Boolean(state.user.isAvailable);
          const prevUploaded = Boolean(state.user.uploadedToday);
          state.user.selfClothesLocked = true;
          state.user.uploadedToday = true;
          if (state.user.upiId) state.user.isAvailable = true;
          render();
          try {
            const res = await api(`/api/users/${state.user._id}`, {
              method: 'PATCH',
              body: JSON.stringify({
                selfClothesToday: fixedCount,
                lockSelfClothesToday: true,
              }),
            });
            state.user = res.user;
            setCachedUser(res.user);
            showToast(`Fixed at ${res.user.selfClothesToday} clothes & Availability turned ON for today.${res.referralCredited ? ' Referral accepted (+1 pt to your friend)!' : ''}`);
            render();
          } catch (err) {
            state.user.selfClothesLocked = prevLocked;
            state.user.isAvailable = prevAvail;
            state.user.uploadedToday = prevUploaded;
            render();
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.acceptBooking) {
          try {
            await api(`/api/bookings/${btn.dataset.acceptBooking}/accept`, { method: 'PATCH' });
            showToast('Order accepted! Phone numbers are now visible.');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.openProof) {
          (await ensureChunk('dashboard')).openProofUploadModal(btn.dataset.bookingId, btn.dataset.openProof);
          return;
        }

        if (btn.dataset.useSampleProof) {
          const sample = btn.dataset.useSampleProof === 'deposited' ? SAMPLE_DEPOSIT_PHOTO : SAMPLE_RETURN_PHOTO;
          const hidden = document.getElementById('proofPhotoData');
          const wrap = document.getElementById('proofPreviewWrap');
          const img = document.getElementById('proofPreviewImg');
          if (hidden && wrap && img) {
            hidden.value = sample;
            img.src = sample;
            wrap.classList.remove('hidden');
          }
          return;
        }

        if (btn.dataset.adminTab) {
          state.adminTab = btn.dataset.adminTab;
          render();
          if (state.adminTab === 'perf') {
            loadAdminPerformance().then(() => render());
          } else if (state.adminTab === 'referrals') {
            loadAdminReferrals().then(() => render());
          } else if (state.adminTab === 'coupons') {
            loadAdminCoupons().then(() => render());
          }
          return;
        }

        if (btn.dataset.action === 'admin-send-coupon-reminders') {
          try {
            showToast('Sending daily expiry reminders to winners with unclaimed coupons...');
            const res = await api('/api/admin/referrals/send-coupon-reminders', {
              method: 'POST',
              body: JSON.stringify({ force: true }),
            });
            state.adminMailReport = res;
            if (res.sentCount > 0) {
              showToast(`Sent ${res.sentCount} coupon expiry reminder(s)!`);
            } else {
              showToast(res.summary || 'No active unclaimed winner coupons to remind.', 'info');
            }
            await loadAdminReferrals();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.toggleCoupon) {
          const cid = btn.dataset.toggleCoupon;
          const nextActive = btn.dataset.nextActive === 'true';
          try {
            await api(`/api/admin/coupons/${cid}`, {
              method: 'PATCH',
              body: JSON.stringify({ active: nextActive }),
            });
            showToast(nextActive ? 'Coupon resumed.' : 'Coupon paused.');
            await loadAdminCoupons();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.editCouponLimit) {
          const cid = btn.dataset.editCouponLimit;
          const current = Number(btn.dataset.currentLimit || 10);
          const code = btn.dataset.couponCode || 'Coupon';
          const input = window.prompt(`New max members limit for ${code} (stops working automatically after this many claims):`, String(current));
          if (input === null) return;
          const val = Math.floor(Number(input));
          if (!Number.isFinite(val) || val < 1) {
            showToast('Enter a valid whole number >= 1.', 'error');
            return;
          }
          try {
            await api(`/api/admin/coupons/${cid}`, {
              method: 'PATCH',
              body: JSON.stringify({ maxUses: val }),
            });
            showToast(`Updated ${code} member limit to ${val}.`);
            await loadAdminCoupons();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.deleteCoupon) {
          const cid = btn.dataset.deleteCoupon;
          const code = btn.dataset.couponCode || 'coupon';
          if (!window.confirm(`Delete coupon "${code}"?`)) return;
          try {
            await api(`/api/admin/coupons/${cid}`, { method: 'DELETE' });
            showToast(`Deleted coupon "${code}".`);
            await loadAdminCoupons();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.viewId) {
          const u = state.adminPendingUsers.find((x) => x._id === btn.dataset.viewId) || state.adminUsers.find((x) => x._id === btn.dataset.viewId);
          if (u) {
            let photo = u.idCardPhoto || '';
            if (!photo) {
              try {
                const photoRes = await api(`/api/admin/users/${u._id}/photo`);
                photo = photoRes.idCardPhoto || '';
                u.idCardPhoto = photo;
              } catch (err) {
                showToast(err.message, 'error');
                return;
              }
            }
            openModal(`
              <div class="surface-card max-w-lg w-full max-h-[90vh] flex flex-col p-5 shadow-2xl fade-in text-center overflow-hidden">
                <div class="flex items-start justify-between gap-3 text-left shrink-0 pb-3">
                  <div class="min-w-0">
                    <h3 class="font-bold text-zinc-900 truncate">Student Selfie Verification — ${esc(u.name)}</h3>
                    <div class="text-xs font-mono text-zinc-600 mt-0.5">Reg No: <strong class="text-zinc-900">${esc(u.registrationNumber || 'N/A')}</strong> • ${esc(u.hostel)} Room ${esc(u.roomNumber)}</div>
                  </div>
                  <button type="button" data-close-modal aria-label="Close selfie preview" class="w-8 h-8 rounded-lg border border-[#e6e4df] bg-white hover:bg-zinc-100 text-zinc-700 flex items-center justify-center text-lg leading-none shrink-0 cursor-pointer">&times;</button>
                </div>
                <div class="flex-1 min-h-0 overflow-auto flex items-center justify-center rounded-xl border border-[#e6e4df] bg-zinc-50 p-2">
                  ${photo ? `<img src="${photo}" alt="Student Selfie" class="max-h-[60vh] max-w-full w-auto h-auto object-contain rounded-lg"/>` : `<div class="p-6 text-xs text-zinc-500">No verification selfie uploaded.</div>`}
                </div>
                <div class="shrink-0 pt-3 flex justify-center">
                  <button type="button" data-close-modal class="btn-secondary px-5 py-2 text-xs cursor-pointer">Close</button>
                </div>
              </div>
            `);
          }
          return;
        }

        if (btn.dataset.openTicketResolve) {
          const t = state.adminTickets.find((x) => x._id === btn.dataset.openTicketResolve);
          if (t) (await ensureChunk('admin')).openResolveTicketModal(t);
          return;
        }

        if (btn.dataset.openResetPwd) {
          const u = state.adminUsers.find((x) => x._id === btn.dataset.openResetPwd);
          if (u) (await ensureChunk('admin')).openAdminResetPasswordModal(u);
          return;
        }

        if (btn.dataset.openRejectUser) {
          const u = state.adminPendingUsers.find((x) => x._id === btn.dataset.openRejectUser) || state.adminUsers.find((x) => x._id === btn.dataset.openRejectUser);
          if (u) (await ensureChunk('admin')).openRejectUserModal(u);
          return;
        }

        if (btn.dataset.approveUser) {
          const uid = btn.dataset.approveUser;
          const prevPending = state.adminPendingUsers;
          state.adminPendingUsers = state.adminPendingUsers.filter((u) => u._id !== uid);
          const targetU = state.adminUsers.find((u) => u._id === uid);
          const prevStatus = targetU ? { isVerified: targetU.isVerified, verificationStatus: targetU.verificationStatus } : null;
          if (targetU) {
            targetU.isVerified = true;
            targetU.verificationStatus = 'approved';
          }
          render();
          try {
            await api(`/api/admin/users/${uid}/verify`, { method: 'PATCH' });
            showToast('Student approved!');
            await refreshActiveViewData();
          } catch (err) {
            state.adminPendingUsers = prevPending;
            if (targetU && prevStatus) Object.assign(targetU, prevStatus);
            render();
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.deleteUser) {
          try {
            await api(`/api/admin/users/${btn.dataset.deleteUser}`, { method: 'DELETE' });
            showToast('Registration rejected and removed.', 'info');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.banUser) {
          try {
            await api(`/api/admin/users/${btn.dataset.banUser}/ban`, { method: 'PATCH' });
            showToast('User ban status updated.', 'info');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'edit-upi') {
          openModal(`
            <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
              <h3 class="text-lg font-extrabold text-zinc-900">Card Holder Payout UPI ID</h3>
              <p class="text-xs text-zinc-500 mt-1">Your ₹8/cloth earnings will be sent to this UPI ID after receipt confirmation.</p>
              <form id="upiForm" class="mt-4 space-y-3">
                <input name="upiId" required value="${esc(state.user?.upiId || '')}" placeholder="student@okicici" class="w-full px-3.5 py-2.5 rounded-xl border border-[#e6e4df] text-sm font-mono focus:outline-none focus:border-[#d94e1f]"/>
                <div class="flex justify-end gap-2">
                  <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                  <button type="submit" class="btn-primary px-4 py-2 text-xs cursor-pointer">Save UPI ID</button>
                </div>
              </form>
            </div>
          `);
          return;
        }

        if (btn.dataset.copyUpi) {
          try {
            await navigator.clipboard.writeText(btn.dataset.copyUpi);
            showToast(`Copied UPI ID: ${btn.dataset.copyUpi}`, 'info');
          } catch {
            showToast(`UPI ID: ${btn.dataset.copyUpi}`, 'info');
          }
          return;
        }

        if (btn.dataset.openPayout) {
          const b = state.adminBookings.find((x) => x._id === btn.dataset.openPayout);
          if (!b) return;
          const ch = b.cardHolder || {};
          const amt = roundMoney(b.cardHolderEarning !== undefined ? b.cardHolderEarning : b.clothCount * 8);
          openModal(`
            <div class="surface-card max-w-md w-full p-6 shadow-2xl fade-in">
              <h3 class="text-lg font-extrabold text-zinc-900">Confirm Card Holder UPI Payout</h3>
              <p class="text-xs text-zinc-500 mt-1">Paying <strong>₹${fmtInr(amt)}</strong> to <strong>${esc(ch.name)}</strong> (<span class="font-mono">${esc(ch.upiId || 'N/A')}</span>)</p>
              <form id="payoutForm" data-booking-id="${b._id}" class="mt-4 space-y-3">
                <div>
                  <label class="block text-xs font-semibold text-zinc-700 mb-1">UPI Transaction / UTR Reference (optional)</label>
                  <input name="payoutReference" placeholder="e.g. 435190882134" class="w-full px-3.5 py-2 rounded-xl border border-[#e6e4df] text-sm font-mono"/>
                </div>
                <div class="flex justify-end gap-2">
                  <button type="button" data-close-modal class="btn-secondary px-4 py-2 text-xs cursor-pointer">Cancel</button>
                  <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">Mark ₹${fmtInr(amt)} Paid Out</button>
                </div>
              </form>
            </div>
          `);
          return;
        }

        if (btn.dataset.action === 'toggle-service') {
          const prev = state.config.serviceActive !== false;
          const next = !prev;
          state.config.serviceActive = next;
          render();
          try {
            const res = await api('/api/admin/settings', {
              method: 'PATCH',
              body: JSON.stringify({ serviceActive: next }),
            });
            state.config.serviceActive = res.settings.serviceActive !== false;
            state.config.serviceMessage = res.settings.serviceMessage || state.config.serviceMessage;
            showToast(state.config.serviceActive ? 'Service is now ON (Live).' : 'Service stopped for students.', 'info');
            render();
          } catch (err) {
            state.config.serviceActive = prev;
            render();
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'toggle-referral') {
          const prev = state.config.referralProgramActive !== false;
          const next = !prev;
          state.config.referralProgramActive = next;
          if (state.adminReferrals) state.adminReferrals.active = next;
          render();
          try {
            const res = await api('/api/admin/settings', {
              method: 'PATCH',
              body: JSON.stringify({ referralProgramActive: next }),
            });
            state.config.referralProgramActive = res.settings.referralProgramActive !== false;
            if (state.adminReferrals) state.adminReferrals.active = state.config.referralProgramActive;
            showToast(
              state.config.referralProgramActive
                ? 'Referral Leaderboard is now ON (Live on Home & Client Dashboards).'
                : 'Referral Leaderboard turned OFF (hidden from clients).',
              'info'
            );
            render();
          } catch (err) {
            state.config.referralProgramActive = prev;
            if (state.adminReferrals) state.adminReferrals.active = prev;
            render();
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'admin-award-winner') {
          const winnerUserId = btn.dataset.winnerUserId || '';
          const winnerRank = Number(btn.dataset.winnerRank || 0);
          const payload = {};
          if (winnerUserId) payload.userId = winnerUserId;
          if ([1, 2, 3].includes(winnerRank)) payload.rank = winnerRank;
          try {
            const res = await api('/api/admin/referrals/award-winner', {
              method: 'POST',
              body: JSON.stringify(payload),
            });
            state.config.referralRound = res.nextRound || (Number(state.config.referralRound || 1) + 1);
            const listSummary = Array.isArray(res.winners) && res.winners.length > 0
              ? res.winners.map((w) => `#${w.rank} ${w.name} (${w.rewardLabel})`).join(', ')
              : `${res.winner?.name || 'Winner'} rewarded`;
            showToast(
              `Awarded ${listSummary}! Round #${state.config.referralRound} started.`
            );
            await Promise.all([loadAdminReferrals(), loadReferralLeaderboard(), refreshActiveViewData()]);
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'admin-reset-referral-round') {
          try {
            const res = await api('/api/admin/referrals/reset-round', {
              method: 'POST',
              body: JSON.stringify({}),
            });
            state.config.referralRound = res.nextRound || (Number(state.config.referralRound || 1) + 1);
            showToast(`Started fresh Round #${state.config.referralRound}!`, 'info');
            await Promise.all([loadAdminReferrals(), loadReferralLeaderboard(), refreshActiveViewData()]);
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.removeHostel) {
          try {
            const res = await api(`/api/admin/hostels/${encodeURIComponent(btn.dataset.removeHostel)}`, {
              method: 'DELETE',
            });
            state.config.hostels = res.hostels;
            showToast(`Removed hostel "${btn.dataset.removeHostel}".`, 'info');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.action === 'annual-bulk-reset') {
          try {
            const res = await api('/api/admin/annual-reset', {
              method: 'POST',
              body: JSON.stringify({ unlockDepositDays: true, requireAnnualUpdate: true }),
            });
            showToast(`Annual update enabled for ${res.updatedCount} student(s). Lifetime approvals kept!`);
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.openUserReset) {
          const u = state.adminUsers.find((x) => String(x._id) === String(btn.dataset.openUserReset));
          const ticket = btn.dataset.fromTicketId
            ? state.adminTickets.find((t) => String(t._id) === String(btn.dataset.fromTicketId))
            : null;
          if (u) (await ensureChunk('admin')).openUserResetModal(u, ticket || null);
          return;
        }

        if (btn.dataset.adminResetDay) {
          const day = btn.dataset.adminResetDay;
          const base = [...(state.adminResetDays || [])];
          if (base.includes(day)) state.adminResetDays = base.filter((d) => d !== day);
          else if (base.length < 2) state.adminResetDays = [...base, day];
          else showToast('Pick exactly 2 deposit days per week.', 'error');
          (await ensureChunk('admin')).renderAdminResetDaysPills();
          return;
        }

        if (btn.dataset.openRoleModal) {
          const u = state.adminUsers.find((x) => x._id === btn.dataset.openRoleModal);
          if (u) (await ensureChunk('admin')).openRoleSwitchModal(u);
          return;
        }

        if (btn.dataset.adminRoleDay) {
          const day = btn.dataset.adminRoleDay;
          const base = [...(state.adminRoleDays || [])];
          if (base.includes(day)) state.adminRoleDays = base.filter((d) => d !== day);
          else if (base.length < 2) state.adminRoleDays = [...base, day];
          else showToast('Pick exactly 2 deposit days per week.', 'error');
          (await ensureChunk('admin')).renderAdminRoleDaysPills();
          return;
        }

        if (btn.dataset.revokeUser) {
          try {
            await api(`/api/admin/users/${btn.dataset.revokeUser}/revoke`, { method: 'PATCH' });
            showToast('User approval revoked.', 'info');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.dataset.annualDay) {
          syncFormsFromDom();
          const day = btn.dataset.annualDay;
          const base = state.annualForm.depositDays.length
            ? state.annualForm.depositDays
            : [...(state.user?.depositDays || [])];
          if (base.includes(day)) state.annualForm.depositDays = base.filter((d) => d !== day);
          else if (base.length < 2) state.annualForm.depositDays = [...base, day];
          else showToast('Pick exactly 2 deposit days per week.', 'error');
          render();
          return;
        }

        if (btn.dataset.resolveBooking) {
          try {
            await api(`/api/admin/bookings/${btn.dataset.resolveBooking}/resolve`, {
              method: 'PATCH',
              body: JSON.stringify({ status: btn.dataset.resolveStatus }),
            });
            showToast(`Dispute resolved as "${btn.dataset.resolveStatus}".`);
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (btn.hasAttribute('data-close-modal')) closeModal();
      });

      const applyDebouncedSearch = debounce(() => render(), 200);
      document.addEventListener('input', (e) => {
        if (e.target.closest('#registerForm') || e.target.closest('#annualUpdateForm')) {
          syncFormsFromDom();
        }
        if (e.target.id === 'otpLoginEmail' || e.target.id === 'otpResetEmail') {
          state.otp.email = e.target.value.trim();
        }
        if (e.target.id === 'searchHolderInput') {
          state.searchFilter = e.target.value;
          state.searchVisibleCount = 12;
          applyDebouncedSearch();
        }
        if (e.target.id === 'adminUserSearchInput') {
          state.adminUserQuery = e.target.value;
          state.adminUsersVisibleCount = 25;
          applyDebouncedSearch();
        }
        if (e.target.id === 'adminBookingSearchInput') {
          state.adminBookingQuery = e.target.value;
          state.adminBookingsVisibleCount = 25;
          applyDebouncedSearch();
        }
        if (e.target.id === 'adminTicketSearchInput') {
          state.adminTicketQuery = e.target.value;
          applyDebouncedSearch();
        }
      });

      document.addEventListener('change', async (e) => {
        if (e.target.closest('#registerForm') || e.target.closest('#annualUpdateForm')) {
          syncFormsFromDom();
        }
        if (e.target.id === 'promoHostelSelect') {
          state.promoHostel = e.target.value;
          render();
          return;
        }
        if (e.target.id === 'adminTicketStatusFilter') {
          state.adminTicketStatus = e.target.value;
          render();
          return;
        }
        if (e.target.id === 'adminTicketCategoryFilter') {
          state.adminTicketCategory = e.target.value;
          render();
          return;
        }
        if (e.target.id === 'searchDaySelect') {
          state.searchDayFilter = e.target.value;
          state.searchVisibleCount = 12;
          render();
          return;
        }
        if (e.target.dataset.clothSelect) {
          state.selectedClothes[e.target.dataset.clothSelect] = Number(e.target.value);
          render();
          return;
        }
        if (e.target.id === 'selfieFallbackInput' && e.target.files?.[0]) {
          try {
            syncFormsFromDom();
            const compressed = await compressImageFile(e.target.files[0], 640, 0.78);
            const target = e.target.dataset.selfieTarget || 'register';
            if (target === 'annual') state.annualForm.idCardPhoto = compressed;
            else if (target === 'resubmit') state.resubmitSelfiePhoto = compressed;
            else state.registerForm.idCardPhoto = compressed;
            stopSelfieCamera(true);
            render();
            showToast('Front-camera selfie captured!');
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }
        if (e.target.id === 'proofFileInput' && e.target.files?.[0]) {
          try {
            const compressed = await compressImageFile(e.target.files[0]);
            const hidden = document.getElementById('proofPhotoData');
            const wrap = document.getElementById('proofPreviewWrap');
            const img = document.getElementById('proofPreviewImg');
            if (hidden && wrap && img) {
              hidden.value = compressed;
              img.src = compressed;
              wrap.classList.remove('hidden');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        }
      });

      document.addEventListener('submit', async (e) => {
        if (e.target.id === 'resubmitSelfieForm') {
          e.preventDefault();
          if (!state.resubmitSelfiePhoto) {
            showToast('Please capture a clear live selfie with your front camera first.', 'error');
            return;
          }
          try {
            const res = await api('/api/users/resubmit-selfie', {
              method: 'PATCH',
              body: JSON.stringify({
                selfiePhoto: state.resubmitSelfiePhoto,
                idCardPhoto: state.resubmitSelfiePhoto,
              }),
            });
            stopSelfieCamera();
            state.resubmitSelfiePhoto = '';
            state.user = res.user;
            setCachedUser(res.user);
            showToast('New selfie submitted! Admin will review it shortly.', 'info');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'rejectUserForm') {
          e.preventDefault();
          const userId = e.target.dataset.userId;
          const reason = e.target.reason.value.trim();
          try {
            await api(`/api/admin/users/${userId}/reject`, {
              method: 'PATCH',
              body: JSON.stringify({ reason }),
            });
            closeModal();
            showToast('Student verification rejected — asked to resubmit selfie.', 'info');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'otpLoginForm') {
          e.preventDefault();
          await verifyOtpLogin(e.target.email.value.trim(), e.target.code.value.trim());
          return;
        }

        if (e.target.id === 'forgotOtpPasswordForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          await resetPasswordWithOtp(
            String(fd.get('email') || '').trim(),
            String(fd.get('code') || '').trim(),
            String(fd.get('newPassword') || ''),
            String(fd.get('confirmPassword') || '')
          );
          return;
        }

        if (e.target.id === 'loginForm') {
          e.preventDefault();
          try {
            const email = e.target.email.value.trim();
            const password = e.target.password.value;
            const res = await api('/api/auth/login', {
              method: 'POST',
              body: JSON.stringify({ email, password }),
            });
            stopSelfieCamera();
            setToken(res.token);
            state.user = res.user;
            setCachedUser(res.user);
            state.activeView = defaultViewForUser(res.user);
            syncUrlForView(state.activeView, { replace: true });
            showToast(`Welcome back, ${res.user.name}!`);
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'registerForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          const f = state.registerForm;
          if (f.role === 'cardHolder' && f.depositDays.length !== 2) {
            showToast('Card holders must pick exactly 2 deposit days.', 'error');
            return;
          }
          if (!f.idCardPhoto) {
            showToast('Please take a live selfie using your front camera before submitting.', 'error');
            return;
          }
          try {
            const res = await api('/api/auth/register', {
              method: 'POST',
              body: JSON.stringify({
                name: String(fd.get('name') || '').trim(),
                email: String(fd.get('email') || '').trim(),
                password: String(fd.get('password') || ''),
                registrationNumber: String(fd.get('registrationNumber') || '').trim(),
                mobileNumber: String(fd.get('mobileNumber') || '').trim(),
                hostel: String(fd.get('hostel') || getHostels()[0]),
                roomNumber: String(fd.get('roomNumber') || '').trim(),
                isCardHolder: f.role === 'cardHolder',
                laundryCardNumber: f.role === 'cardHolder' ? String(fd.get('laundryCardNumber') || '').trim() : '',
                upiId: f.role === 'cardHolder' ? String(fd.get('upiId') || '').trim() : '',
                depositDays: f.role === 'cardHolder' ? f.depositDays : [],
                selfiePhoto: f.idCardPhoto,
                idCardPhoto: f.idCardPhoto,
                firebaseIdToken: f.firebaseIdToken || undefined,
                referralCode: (f.referralCodeLocked && f.referralCode ? f.referralCode : String(fd.get('referralCode') || f.referralCode || '')).trim() || undefined,
              }),
            });
            try {
              localStorage.removeItem('ls_referral_code');
              localStorage.removeItem('ls_referral_locked');
              localStorage.removeItem('ls_promo_hostel');
            } catch {}
            state.registerForm.referralCode = '';
            state.registerForm.referralCodeLocked = false;
            stopSelfieCamera();
            setToken(res.token);
            state.user = res.user;
            setCachedUser(res.user);
            state.activeView = defaultViewForUser(res.user);
            syncUrlForView(state.activeView, { replace: true });
            showToast(
              res.user.isAdmin
                ? 'Admin auto-verified!'
                : 'Thanks for choosing LaundryShare! Account active right away — selfie queued for review.',
              'info'
            );
            await refreshActiveViewData();
            if (!res.user.hasPassword) {
              (await ensureChunk('dashboard')).openSetPasswordModal({ afterGoogleLogin: true });
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'setPasswordForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          const currentPassword = String(fd.get('currentPassword') || '');
          const newPassword = String(fd.get('newPassword') || '');
          const confirmPassword = String(fd.get('confirmPassword') || '');
          if (newPassword.length < 6) {
            showToast('Password must be at least 6 characters.', 'error');
            return;
          }
          if (newPassword !== confirmPassword) {
            showToast('Passwords do not match.', 'error');
            return;
          }
          try {
            const res = await api('/api/auth/set-password', {
              method: 'POST',
              body: JSON.stringify({ currentPassword, newPassword }),
            });
            state.user = res.user;
            setCachedUser(res.user);
            closeModal();
            showToast('Password saved! Loading your dashboard...');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'forgotPasswordForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          const newPassword = String(fd.get('newPassword') || '');
          const confirmPassword = String(fd.get('confirmPassword') || '');
          if (newPassword.length < 6) {
            showToast('New password must be at least 6 characters.', 'error');
            return;
          }
          if (newPassword !== confirmPassword) {
            showToast('Passwords do not match.', 'error');
            return;
          }
          if (!state.config.firebase || !state.config.firebase.apiKey) {
            showToast('Google verification is unavailable right now.', 'error');
            return;
          }
          try {
            const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup }] = await Promise.all([
              import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
              import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
            ]);
            const app = getApps().length ? getApps()[0] : initializeApp(state.config.firebase);
            const auth = getAuth(app);
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
            const cred = await signInWithPopup(auth, provider);
            const firebaseIdToken = await cred.user.getIdToken();
            const res = await api('/api/auth/reset-password-google', {
              method: 'POST',
              body: JSON.stringify({ firebaseIdToken, newPassword }),
            });
            stopSelfieCamera();
            setToken(res.token);
            state.user = res.user;
            setCachedUser(res.user);
            state.activeView = defaultViewForUser(res.user);
            syncUrlForView(state.activeView, { replace: true });
            closeModal();
            showToast('Password reset successfully! Signed in.');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message || 'Password reset failed.', 'error');
          }
          return;
        }

        if (e.target.id === 'publicQueryForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await api('/api/tickets/public', {
              method: 'POST',
              body: JSON.stringify({
                name: String(fd.get('name') || '').trim(),
                email: String(fd.get('email') || '').trim(),
                hostel: String(fd.get('hostel') || '').trim(),
                registrationNumber: String(fd.get('registrationNumber') || '').trim(),
                category: String(fd.get('category') || 'General / Contact Query'),
                subject: String(fd.get('subject') || '').trim(),
                description: String(fd.get('description') || '').trim(),
                source: 'contact',
              }),
            });
            state.publicQuerySuccess = res.ticket;
            state.queryDraft = null;
            if (state.user) {
              state.tickets = [res.ticket, ...(state.tickets || [])];
            }
            showToast('Your query was added to the Tickets system!');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'raiseTicketForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await api('/api/tickets', {
              method: 'POST',
              body: JSON.stringify({
                category: String(fd.get('category') || 'Other'),
                bookingId: String(fd.get('bookingId') || ''),
                subject: String(fd.get('subject') || '').trim(),
                description: String(fd.get('description') || '').trim(),
              }),
            });
            state.tickets = [res.ticket, ...(state.tickets || [])];
            closeModal();
            showToast('Support ticket submitted to Admin!');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'resolveTicketForm') {
          e.preventDefault();
          const ticketId = e.target.dataset.ticketId;
          const fd = new FormData(e.target);
          try {
            await api(`/api/admin/tickets/${ticketId}/resolve`, {
              method: 'PATCH',
              body: JSON.stringify({
                status: String(fd.get('status') || 'resolved'),
                adminReply: String(fd.get('adminReply') || '').trim(),
              }),
            });
            closeModal();
            showToast('Ticket updated and reply sent!');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'adminResetPwdForm') {
          e.preventDefault();
          const userId = e.target.dataset.userId;
          const newPassword = e.target.newPassword.value;
          try {
            await api(`/api/admin/users/${userId}/reset-password`, {
              method: 'PATCH',
              body: JSON.stringify({ newPassword }),
            });
            closeModal();
            showToast('Student password reset successfully!');
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'serviceMsgForm') {
          e.preventDefault();
          const serviceMessage = e.target.serviceMessage.value.trim();
          try {
            const res = await api('/api/admin/settings', {
              method: 'PATCH',
              body: JSON.stringify({ serviceMessage }),
            });
            state.config.serviceMessage = res.settings.serviceMessage;
            showToast('Service notice message saved.');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'feeSettingsForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await api('/api/admin/settings', {
              method: 'PATCH',
              body: JSON.stringify({
                customerGatewayFeePercent: Number(fd.get('customerGatewayFeePercent')),
                cardHolderFeePercent: Number(fd.get('cardHolderFeePercent')),
                gstPercent: Number(fd.get('gstPercent')),
              }),
            });
            state.config.fees = {
              customerGatewayFeePercent: Number(res.settings.customerGatewayFeePercent),
              cardHolderFeePercent: Number(res.settings.cardHolderFeePercent),
              gstPercent: Number(res.settings.gstPercent),
            };
            showToast('Order fee & GST rates saved!');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'applyCouponForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          const code = String(fd.get('couponCode') || '').trim().toUpperCase();
          if (!code) {
            state.couponError = 'Please enter a coupon code.';
            render();
            return;
          }
          state.couponInput = code;
          state.couponError = '';
          state.validatingCoupon = true;
          render();
          try {
            const res = await api('/api/payment/cashfree/validate-coupon', {
              method: 'POST',
              body: JSON.stringify({ code }),
            });
            state.appliedCoupon = res.coupon;
            state.couponError = '';
            showToast(`Coupon ${res.coupon.code} applied! (${res.coupon.remainingUses} member slot(s) left)`);
          } catch (err) {
            state.appliedCoupon = null;
            state.couponError = err.message || 'Invalid or expired coupon.';
            showToast(state.couponError, 'error');
          } finally {
            state.validatingCoupon = false;
            render();
          }
          return;
        }

        if (e.target.id === 'firstOfferLimitForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          const active = fd.get('firstBookingOfferActive') === 'on';
          const limit = Math.max(0, Math.floor(Number(fd.get('firstBookingOfferLimit') || 0)));
          try {
            const res = await api('/api/admin/settings', {
              method: 'PATCH',
              body: JSON.stringify({
                firstBookingOfferActive: active,
                firstBookingOfferLimit: limit,
              }),
            });
            state.config.firstBookingOffer = res.firstBookingOffer;
            if (state.adminCoupons) state.adminCoupons.firstBookingOffer = res.firstBookingOffer;
            showToast(
              limit > 0
                ? `Welcome Offer limit saved: max ${limit} members (${res.firstBookingOffer?.usedCount || 0} used).`
                : 'Welcome Offer updated (unlimited members).'
            );
            await loadAdminCoupons();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'createCouponForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            code: String(fd.get('code') || '').trim().toUpperCase(),
            label: String(fd.get('label') || '').trim(),
            discountType: String(fd.get('discountType') || 'percent'),
            discountValue: Number(fd.get('discountValue') || 0),
            minClothes: Math.max(1, Math.min(9, Math.floor(Number(fd.get('minClothes') || 1)))),
            minAmount: Math.max(0, Number(fd.get('minAmount') || 0)),
            maxUses: Math.floor(Number(fd.get('maxUses') || 1)),
            expiresInDays: String(fd.get('expiresInDays') || '').trim() || undefined,
          };
          try {
            await api('/api/admin/coupons', {
              method: 'POST',
              body: JSON.stringify(payload),
            });
            showToast(`Created coupon "${payload.code}" (limit: ${payload.maxUses} members)!`);
            e.target.reset();
            await loadAdminCoupons();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'addHostelForm') {
          e.preventDefault();
          const hostel = e.target.hostel.value.trim();
          try {
            const res = await api('/api/admin/hostels', {
              method: 'POST',
              body: JSON.stringify({ hostel }),
            });
            state.config.hostels = res.hostels;
            showToast(`Added "${hostel}" to hostel dropdowns!`);
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'roleSwitchForm') {
          e.preventDefault();
          const userId = e.target.dataset.userId;
          const isCardHolder = e.target.dataset.targetCardHolder === 'true';
          const fd = new FormData(e.target);
          const payload = { isCardHolder };
          if (isCardHolder) {
            if ((state.adminRoleDays || []).length !== 2) {
              showToast('Pick exactly 2 deposit days.', 'error');
              return;
            }
            payload.laundryCardNumber = String(fd.get('laundryCardNumber') || '').trim();
            payload.upiId = String(fd.get('upiId') || '').trim();
            payload.depositDays = state.adminRoleDays;
          }
          try {
            await api(`/api/admin/users/${userId}/role`, {
              method: 'PATCH',
              body: JSON.stringify(payload),
            });
            closeModal();
            showToast(isCardHolder ? 'Switched student to Card Holder!' : 'Switched student to Requester!');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'userResetForm') {
          e.preventDefault();
          const userId = e.target.dataset.userId;
          const isCardHolder = e.target.dataset.isCardHolder === 'true';
          const ticketId = e.target.dataset.ticketId || '';
          const fd = new FormData(e.target);
          const hostel = String(fd.get('hostel') || '');
          const roomNumber = String(fd.get('roomNumber') || '').trim();
          const unlockDepositDays = fd.get('unlockDepositDays') === 'on';
          const selectedDays = state.adminResetDays || [];
          if (isCardHolder && selectedDays.length !== 2) {
            showToast('Pick exactly 2 deposit days for this Card Holder.', 'error');
            return;
          }
          try {
            const payload = {
              hostel,
              roomNumber,
              laundryCardNumber: fd.get('laundryCardNumber') !== null ? String(fd.get('laundryCardNumber') || '') : undefined,
              unlockDepositDays,
              requireAnnualUpdate: fd.get('requireAnnualUpdate') === 'on',
            };
            if (isCardHolder) {
              payload.depositDays = selectedDays;
            }
            await api(`/api/admin/users/${userId}/reset-details`, {
              method: 'PATCH',
              body: JSON.stringify(payload),
            });
            if (ticketId && fd.get('markTicketResolved') === 'on') {
              const customReply = String(fd.get('ticketReply') || '').trim();
              const autoReply = `Updated your profile to ${hostel} (Room ${roomNumber})${
                isCardHolder ? ` with deposit days ${selectedDays.map((d) => d.slice(0, 3)).join(' & ')}` : ''
              }.`;
              await api(`/api/admin/tickets/${ticketId}/resolve`, {
                method: 'PATCH',
                body: JSON.stringify({
                  status: 'resolved',
                  adminReply: customReply || autoReply,
                }),
              });
            }
            closeModal();
            showToast(ticketId ? 'Student Hostel/Days updated & ticket resolved!' : 'Student Hostel/Days updated!');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'annualUpdateForm') {
          e.preventDefault();
          const fd = new FormData(e.target);
          const u = state.user;
          const body = {
            hostel: String(fd.get('hostel') || u.hostel),
            roomNumber: String(fd.get('roomNumber') || '').trim(),
          };
          if (state.annualForm.idCardPhoto) {
            body.selfiePhoto = state.annualForm.idCardPhoto;
            body.idCardPhoto = state.annualForm.idCardPhoto;
          }
          if (u.isCardHolder) {
            body.laundryCardNumber = String(fd.get('laundryCardNumber') || '').trim();
            body.upiId = String(fd.get('upiId') || '').trim();
            if (!u.depositDaysLocked) {
              const days = state.annualForm.depositDays.length
                ? state.annualForm.depositDays
                : (u.depositDays || []);
              if (days.length !== 2) {
                showToast('Pick exactly 2 deposit days.', 'error');
                return;
              }
              body.depositDays = days;
            }
          }
          try {
            const res = await api(`/api/users/${u._id}/annual-update`, {
              method: 'PATCH',
              body: JSON.stringify(body),
            });
            stopSelfieCamera();
            state.user = res.user;
            setCachedUser(res.user);
            state.annualForm = { depositDays: [], idCardPhoto: '' };
            showToast('Academic year details updated!');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'upiForm') {
          e.preventDefault();
          const upiId = e.target.upiId.value.trim();
          try {
            const res = await api(`/api/users/${state.user._id}`, {
              method: 'PATCH',
              body: JSON.stringify({ upiId }),
            });
            state.user = res.user;
            closeModal();
            showToast(`Saved Payout UPI ID: ${res.user.upiId}`);
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'payoutForm') {
          e.preventDefault();
          const bookingId = e.target.dataset.bookingId;
          const payoutReference = e.target.payoutReference.value.trim();
          try {
            await api(`/api/admin/bookings/${bookingId}/payout`, {
              method: 'PATCH',
              body: JSON.stringify({ payoutReference }),
            });
            closeModal();
            showToast('Card Holder UPI payout marked complete!');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'proofUploadForm') {
          e.preventDefault();
          const bookingId = e.target.dataset.bookingId;
          const stage = e.target.dataset.stage;
          const photo = document.getElementById('proofPhotoData')?.value || '';
          if (!photo) {
            showToast('Please select a proof photo (or click Use Sample Proof).', 'error');
            return;
          }
          try {
            const body = stage === 'deposited' ? { depositPhoto: photo } : { returnPhoto: photo };
            await api(`/api/bookings/${bookingId}/${stage}`, {
              method: 'PATCH',
              body: JSON.stringify(body),
            });
            closeModal();
            showToast(stage === 'deposited' ? 'Deposit photo uploaded! 3-day return deadline started.' : 'Return photo uploaded! Ready for pickup.');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'disputeForm') {
          e.preventDefault();
          const id = e.target.dataset.bookingId;
          const reason = e.target.reason.value.trim();
          try {
            await api(`/api/bookings/${id}/report`, {
              method: 'PATCH',
              body: JSON.stringify({ reason }),
            });
            closeModal();
            showToast('Dispute filed! Admin will review.', 'info');
            await refreshActiveViewData();
          } catch (err) {
            showToast(err.message, 'error');
          }
          return;
        }

        if (e.target.id === 'feedbackForm') {
          e.preventDefault();
          const comment = e.target.comment.value.trim();
          try {
            await api('/api/feedback', {
              method: 'POST',
              body: JSON.stringify({
                rating: Number(state.feedbackRating || 5),
                comment,
              }),
            });
            if (state.user) {
              state.user.hasSubmittedFeedback = true;
              setCachedUser(state.user);
            }
            closeModal();
            showToast('Thank you! Your feedback has been sent to the Admin.');
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
        }
      });


export {
  VALID_DAYS,
  LPU_HOSTELS,
  STEPS,
  STATUS_META,
  TICKET_STATUS_META,
  state,
  esc,
  roundMoney,
  fmtInr,
  getHostels,
  getFeeRates,
  calculateOrderPricing,
  makeProofSvg,
  syncFormsFromDom,
  stopSelfieCamera,
  attachSelfieStreamToDom,
  startSelfieCamera,
  captureSelfieSnapshot,
  renderSelfieCaptureWidget,
  openModal,
  closeModal,
  setCachedUser,
  syncUrlForView,
  refreshActiveViewData,
  defaultViewForUser,
};

let lastOpenState = getClientScheduleStatus().isWithinServiceHours;
let lastBookState = getClientScheduleStatus().isBookingOpenToday;
setInterval(() => {
  const s = getClientScheduleStatus();
  if (s.isWithinServiceHours !== lastOpenState || s.isBookingOpenToday !== lastBookState) {
    lastOpenState = s.isWithinServiceHours;
    lastBookState = s.isBookingOpenToday;
    loadConfig().then(() => render({ force: true })).catch(() => render({ force: true }));
  }
}, 30000);

initWebVitalsTracker();
bootstrap();
