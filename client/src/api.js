// Unified API — calls Express backend (localhost in dev, Render in prod)
const BASE = import.meta.env.VITE_API_URL || 'https://laundry-sharing-platform.onrender.com';

const post  = (path, body) => fetch(`${BASE}${path}`, { method:'POST',  headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }).then(r=>r.json());
const patch = (path, body) => fetch(`${BASE}${path}`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body:body?JSON.stringify(body):undefined }).then(r=>r.json());
const get   = (path)       => fetch(`${BASE}${path}`).then(r=>r.json());

// Auth
export const apiGoogleLogin = (email, name)     => post('/api/auth/google',    { email, name });
export const apiRegister    = (form)             => post('/api/auth/register',  form);

// Card holders
export const apiGetCardHolders       = ()        => get('/api/cardholders');
export const apiToggleAvailability   = (id)      => patch(`/api/cardholders/${id}/toggle`);

// Bookings
export const apiCreateBooking  = (data)          => post('/api/bookings', data);
export const apiGetUserBookings = (userId)        => get(`/api/bookings/user/${userId}`);
export const apiAcceptBooking   = (id)            => patch(`/api/bookings/${id}/accept`);
export const apiMarkDeposited   = (id, photo)     => patch(`/api/bookings/${id}/deposited`, { depositPhoto: photo });
export const apiMarkReturned    = (id, photo)     => patch(`/api/bookings/${id}/returned`,  { returnPhoto:  photo });
export const apiConfirmReturn   = (id)            => patch(`/api/bookings/${id}/confirm`);
export const apiExtendDeadline  = (id)            => patch(`/api/bookings/${id}/extend`);
export const apiReportBooking   = (id, by, why)   => patch(`/api/bookings/${id}/report`, { reportedBy:by, reportReason:why });
export const apiCancelBooking   = (id)            => patch(`/api/bookings/${id}/cancel`);

// Admin
export const apiGetPendingUsers = ()              => get('/api/admin/pending-users');
export const apiVerifyUser      = (id)            => patch(`/api/admin/verify-user/${id}`);
export const apiRejectUser      = (id)            => patch(`/api/admin/reject-user/${id}`);
export const apiGetAllBookings  = ()              => get('/api/admin/all-bookings');
export const apiResolveDispute  = (id, resolution) => patch(`/api/admin/resolve-dispute/${id}`, { resolution });

// Cashfree Payments
export const apiCreateCashfreeOrder = (bookingId) => post('/api/payment/cashfree/create-order', { bookingId });
export const apiVerifyCashfreePayment = (orderId, bookingId) => post('/api/payment/cashfree/verify', { orderId, bookingId });
