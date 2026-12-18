import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { C, btn, badge, badgeBase, nav } from '../design';
import {
  apiGetUserBookings, apiConfirmReturn,
  apiExtendDeadline, apiReportBooking,
  apiCreateCashfreeOrder, apiVerifyCashfreePayment,
} from '../api';

const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN',{day:'numeric',month:'short'}) : '—';
const daysLeft = d => {
  if (!d) return null;
  const diff = Math.ceil((new Date(d) - new Date()) / (1000*60*60*24));
  return diff;
};

const REPORT_REASONS = [
  'Card holder is unresponsive',
  'Clothes not deposited at laundry',
  'Wrong clothes returned',
  'Card holder is fake / scam',
  'Overcharged / payment issue',
  'Other',
];

export default function RequesterDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const [bookings,  setBookings]  = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [reportModal, setReportModal] = useState(null); // bookingId
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [extending, setExtending] = useState({});
  const [paymentModal, setPaymentModal] = useState(null); // booking object for payment confirmation

  const load = useCallback(async () => {
    try {
      const d = await apiGetUserBookings(user._id);
      setBookings(Array.isArray(d) ? d : []);
    } catch {}
    finally { setLoading(false); }
  }, [user._id]);

  useEffect(() => { load(); }, [load]);

  const confirmReturn = async (id) => {
    await apiConfirmReturn(id);
    setPaymentModal(null);
    load();
  };

  const handleCashfreePayment = async (booking) => {
    try {
      setLoading(true);
      
      // Create Cashfree order
      const { orderId, paymentSessionId } = await apiCreateCashfreeOrder(booking._id);
      
      // Load Cashfree SDK
      const cashfree = await window.Cashfree({
        mode: process.env.NODE_ENV === 'production' ? 'production' : 'sandbox',
      });
      
      // Configure checkout
      const checkoutOptions = {
        paymentSessionId: paymentSessionId,
        returnUrl: `${window.location.origin}/dashboard`,
        
      };
      
      // Open Cashfree checkout
      cashfree.checkout(checkoutOptions).then(async (result) => {
        if (result.error) {
          alert('Payment failed: ' + result.error.message);
          return;
        }
        
        if (result.paymentDetails) {
          // Verify payment on backend
          const verifyResult = await apiVerifyCashfreePayment(orderId, booking._id);
          
          if (verifyResult.success) {
            alert('Payment successful! ✅');
            setPaymentModal(null);
            load();
          } else {
            alert('Payment verification failed. Contact admin.');
          }
        }
      });
    } catch (error) {
      console.error('Cashfree payment error:', error);
      alert('Payment failed: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const extendDeadline = async (id, extendCount) => {
    setExtending(e => ({...e,[id]:true}));
    try {
      const d = await apiExtendDeadline(id);
      if (!d.success) alert(d.error || 'Cannot extend further');
      load();
    } finally { setExtending(e => ({...e,[id]:false})); }
  };

  const submitReport = async () => {
    if (!reportReason) return;
    setReporting(true);
    try {
      await apiReportBooking(reportModal, user._id, reportReason);
      setReportModal(null);
      setReportReason('');
      load();
    } finally { setReporting(false); }
  };

  const spent    = bookings.filter(b=>b.status==='confirmed').reduce((s,b)=>s+b.totalAmount,0);
  const active   = bookings.filter(b=>['pending','accepted','deposited','returned'].includes(b.status)).length;
  const done     = bookings.filter(b=>b.status==='confirmed').length;

  return (
    <div style={{ minHeight:'100vh', background:C.bg }}>
      <nav style={nav.nav}>
        <div style={nav.inner}>
          <div style={nav.logo}>
            <div style={nav.logoMark}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            </div>
            <div><div style={nav.logoText}>LaundryShare</div><div style={nav.logoBadge}>Requester</div></div>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <span style={{ fontSize:13, color:C.textSub }}>{user.name}</span>
            <button onClick={() => navigate('/search')} style={btn.primary}
              onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
              onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
              Find card holders
            </button>
            <button onClick={onLogout} style={btn.ghost} onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi} onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>Sign out</button>
          </div>
        </div>
      </nav>

      <div style={S.page}>
        <div style={S.hdr} className="anim-fadeUp">
          <h1 style={S.h1}>Good {gt()}, {user.name.split(' ')[0]}</h1>
          <p style={S.sub}>Manage your laundry bookings below.</p>
        </div>

        <div style={S.statsRow} className="anim-fadeUp d1">
          {[
            { label:'Active',      value:active,                   accent:C.accentHi },
            { label:'Completed',   value:done,                      accent:C.green    },
            { label:'Total spent', value:`₹${spent}`,               accent:C.text     },
            { label:'Avg cost',    value:done?`₹${Math.round(spent/done)}`:'—', accent:C.text },
          ].map(({label,value,accent}) => (
            <div key={label} style={S.statCard}>
              <div style={{ fontSize:24, fontWeight:800, color:accent, letterSpacing:'-0.03em', marginBottom:3 }}>{value}</div>
              <div style={{ fontSize:12, color:C.textSub }}>{label}</div>
            </div>
          ))}
        </div>

        <div style={S.section} className="anim-fadeUp d2">
          <div style={S.sHead}>
            <h3 style={S.sTitle}>My bookings</h3>
            <div style={{ display:'flex', gap:8 }}>
              <button onClick={load} style={{ background:'none', border:'none', cursor:'pointer', color:C.textSub, fontSize:12 }}>↻ Refresh</button>
              <button onClick={() => navigate('/search')} style={btn.sm}
                onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
                New booking
              </button>
            </div>
          </div>

          {loading ? (
            <div style={S.center}><span className="spinner" style={{ width:24, height:24, borderWidth:2 }}/></div>
          ) : bookings.length === 0 ? (
            <div style={S.empty}>
              <p style={{ fontSize:14, fontWeight:600, color:C.textSub, marginBottom:8 }}>No bookings yet</p>
              <button onClick={() => navigate('/search')} style={btn.primary}
                onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
                Find a card holder
              </button>
            </div>
          ) : bookings.map((b, i) => {
            const st       = badge[b.status] || badge.pending;
            const left     = daysLeft(b.expectedReturnDate);
            const overdue  = left !== null && left < 0 && b.status === 'deposited';
            const canExtend = b.status === 'deposited' && (b.extendCount || 0) < 2;

            return (
              <div key={b._id}
                style={{ ...S.bookRow, borderBottom:i<bookings.length-1?`1px solid ${C.border}`:'none', background:overdue?'rgba(239,68,68,0.04)':'transparent' }}
                onMouseEnter={e=>e.currentTarget.style.background = overdue?'rgba(239,68,68,0.07)':C.surfaceHi}
                onMouseLeave={e=>e.currentTarget.style.background = overdue?'rgba(239,68,68,0.04)':'transparent'}>

                <div style={{ flex:1, minWidth:0 }}>
                  {/* Header row */}
                  <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4, flexWrap:'wrap' }}>
                    <div style={S.miniAv}>{b.cardHolder?.name?.[0]?.toUpperCase()||'?'}</div>
                    <span style={{ fontSize:14, fontWeight:600, color:C.text }}>{b.cardHolder?.name||'Unknown'}</span>
                    <span style={{ fontSize:12, color:C.textSub }}>{b.cardHolder?.hostel}</span>
                    <span style={{ ...badgeBase, ...st }}>{b.status}</span>
                    {overdue && <span style={{ fontSize:11, fontWeight:700, color:C.red }}>⚠ Overdue</span>}
                  </div>

                  {/* Info row */}
                  <div style={{ display:'flex', gap:16, flexWrap:'wrap', paddingLeft:40, marginBottom:6 }}>
                    <span style={{ fontSize:12, color:C.textSub }}>{b.clothCount} clothes · ₹{b.totalAmount}</span>

                    {/* Phone — only after accepted */}
                    {['accepted','deposited','returned','confirmed'].includes(b.status) && b.cardHolder?.mobileNumber && (
                      <span style={{ fontSize:12, fontWeight:700, color:C.accentHi }}>
                        📞 {b.cardHolder.mobileNumber}
                      </span>
                    )}
                    {b.status === 'pending' && (
                      <span style={{ fontSize:12, color:C.textMuted }}>📞 Visible after acceptance</span>
                    )}

                    {/* Return deadline */}
                    {b.expectedReturnDate && (
                      <span style={{ fontSize:12, color: overdue ? C.red : left !== null && left <= 1 ? C.amber : C.textSub }}>
                        Return by {fmtDate(b.expectedReturnDate)}
                        {left !== null && ` (${left < 0 ? `${Math.abs(left)}d overdue` : left === 0 ? 'today' : `${left}d left`})`}
                        {b.extendCount > 0 && ` · extended ${b.extendCount}×`}
                      </span>
                    )}
                  </div>

                  {/* Status hints */}
                  <div style={{ paddingLeft:40 }}>
                    {b.status==='pending'   && <p style={S.hint(C.textMuted)}>Waiting for card holder to accept…</p>}
                    {b.status==='accepted'  && <p style={S.hint(C.accentHi)}>Accepted — contact card holder to drop off clothes.</p>}
                    {b.status==='confirmed' && <p style={S.hint(C.green)}>Completed and paid.</p>}
                    {b.status==='disputed'  && <p style={S.hint(C.red)}>Reported — admin is reviewing this booking.</p>}

                    {/* Deposit photo (shown to requester too for transparency) */}
                    {b.depositPhoto && (
                      <div style={{ marginTop:6, display:'flex', alignItems:'center', gap:8 }}>
                        <img src={b.depositPhoto} alt="deposit" style={{ height:40, borderRadius:5, border:`1px solid ${C.border}`, cursor:'pointer', objectFit:'cover' }}
                          onClick={() => window.open(b.depositPhoto,'_blank')}/>
                        <span style={{ fontSize:11, color:C.textMuted }}>Deposit confirmed by card holder</span>
                      </div>
                    )}

                    {/* Return photo */}
                    {b.returnPhoto && (
                      <div style={{ marginTop:6, display:'flex', alignItems:'center', gap:8 }}>
                        <img src={b.returnPhoto} alt="return" style={{ height:40, borderRadius:5, border:`1px solid ${C.border}`, cursor:'pointer', objectFit:'cover' }}
                          onClick={() => window.open(b.returnPhoto,'_blank')}/>
                        <span style={{ fontSize:11, color:C.textMuted }}>Return photo uploaded</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                <div style={{ display:'flex', flexDirection:'column', gap:6, flexShrink:0, alignItems:'flex-end' }}>
                  {b.status === 'returned' && (
                    <button onClick={() => setPaymentModal(b)} style={{ ...btn.sm, background:C.green }}
                      onMouseEnter={e=>e.currentTarget.style.opacity='0.85'}
                      onMouseLeave={e=>e.currentTarget.style.opacity='1'}>
                      Confirm &amp; pay
                    </button>
                  )}

                  {canExtend && (
                    <button
                      onClick={() => extendDeadline(b._id, b.extendCount || 0)}
                      disabled={extending[b._id]}
                      style={{ ...btn.sm, background:'transparent', border:`1px solid ${C.amberBorder}`, color:C.amber, cursor:extending[b._id]?'wait':'pointer' }}>
                      {extending[b._id] ? <span className="spinner"/> : `Extend (+2 days) ${2-(b.extendCount||0)} left`}
                    </button>
                  )}

                  {/* Report button — show for active bookings (not already disputed/confirmed/cancelled) */}
                  {['accepted','deposited','returned'].includes(b.status) && (
                    <button onClick={() => { setReportModal(b._id); setReportReason(''); }}
                      style={{ fontSize:11, padding:'5px 10px', borderRadius:6, background:'transparent', border:`1px solid ${C.border}`, color:C.textSub, cursor:'pointer', transition:'all .15s' }}
                      onMouseEnter={e=>{ e.currentTarget.style.borderColor=C.red; e.currentTarget.style.color=C.red; }}
                      onMouseLeave={e=>{ e.currentTarget.style.borderColor=C.border; e.currentTarget.style.color=C.textSub; }}>
                      Report issue
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Payment confirmation modal */}
      {paymentModal && (
        <div style={S.overlay} onClick={e=>{ if(e.target===e.currentTarget) setPaymentModal(null); }}>
          <div style={S.modal} className="anim-scaleIn">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
              <h3 style={{ fontSize:16, fontWeight:700, color:C.text }}>Confirm payment</h3>
              <button onClick={() => setPaymentModal(null)} style={S.closeBtn}>✕</button>
            </div>

            <div style={{ background:C.surfaceHi, border:`1px solid ${C.border}`, borderRadius:10, padding:'14px 16px', marginBottom:16 }}>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
                <div style={S.miniAv}>{paymentModal.cardHolder?.name?.[0]?.toUpperCase()||'?'}</div>
                <div>
                  <div style={{ fontSize:14, fontWeight:600, color:C.text }}>{paymentModal.cardHolder?.name}</div>
                  <div style={{ fontSize:12, color:C.textSub }}>{paymentModal.clothCount} clothes</div>
                </div>
              </div>
              
              <div style={{ display:'flex', justifyContent:'space-between', paddingTop:10, borderTop:`1px solid ${C.border}` }}>
                <span style={{ fontSize:13, color:C.textSub }}>Total amount</span>
                <span style={{ fontSize:18, fontWeight:800, color:C.text }}>₹{paymentModal.totalAmount}</span>
              </div>
            </div>

            <div style={{ background:C.greenDim, border:`1px solid ${C.greenBorder}`, borderRadius:10, padding:'12px 14px', marginBottom:16 }}>
              <div style={{ fontSize:12, fontWeight:600, color:C.green, marginBottom:6 }}>💰 Payment instructions</div>
              <p style={{ fontSize:12, color:C.text, lineHeight:1.5, marginBottom:8 }}>
                Pay <strong>₹{paymentModal.totalAmount}</strong> to <strong>{paymentModal.cardHolder?.name}</strong> using one of these methods:
              </p>
              <ul style={{ fontSize:12, color:C.text, lineHeight:1.6, margin:0, paddingLeft:20 }}>
                <li>UPI transfer to <strong>{paymentModal.cardHolder?.mobileNumber}</strong></li>
                <li>Cash payment in person</li>
                <li>PhonePe / Google Pay / Paytm</li>
              </ul>
            </div>

            <div style={{ background:C.amberDim, border:`1px solid ${C.amberBorder}`, borderRadius:10, padding:'10px 12px', marginBottom:16 }}>
              <p style={{ fontSize:11, color:C.amber, lineHeight:1.5 }}>
                ⚠️ Only confirm after you have successfully paid the card holder. This action cannot be undone.
              </p>
            </div>

            <div style={{ display:'flex', gap:10 }}>
              <button onClick={() => setPaymentModal(null)} style={{ ...btn.ghost, flex:1 }}
                onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi}
                onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
                Cancel
              </button>
              <button onClick={() => handleCashfreePayment(paymentModal)} style={{ ...btn.primary, flex:2, background:C.green }}
                onMouseEnter={e=>e.currentTarget.style.opacity='0.9'}
                onMouseLeave={e=>e.currentTarget.style.opacity='1'}>
                Pay ₹{paymentModal.totalAmount}
              </button>
            </div>
            
            <div style={{ marginTop: 12, textAlign: 'center' }}>
              <button onClick={() => confirmReturn(paymentModal._id)} style={{ background: 'none', border: 'none', fontSize: 12, color: C.textMuted, cursor: 'pointer', textDecoration: 'underline' }}>
                I paid via cash/UPI (mark as paid)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report modal */}
      {reportModal && (
        <div style={S.overlay} onClick={e=>{ if(e.target===e.currentTarget){ setReportModal(null); setReportReason(''); }}}>
          <div style={S.modal} className="anim-scaleIn">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
              <h3 style={{ fontSize:16, fontWeight:700, color:C.text }}>Report an issue</h3>
              <button onClick={() => setReportModal(null)} style={S.closeBtn}>✕</button>
            </div>
            <p style={{ fontSize:13, color:C.textSub, marginBottom:16 }}>
              Select the reason for your report. An admin will review and resolve this within 24 hours.
            </p>
            <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:20 }}>
              {REPORT_REASONS.map(r => (
                <button key={r} onClick={() => setReportReason(r)} style={{
                  padding:'10px 14px', borderRadius:8, textAlign:'left', cursor:'pointer',
                  background: reportReason===r ? C.redDim    : C.surfaceHi,
                  border:    `1.5px solid ${reportReason===r ? C.red : C.border}`,
                  color:      reportReason===r ? C.red        : C.textSub,
                  fontSize:13, fontWeight:500, transition:'all .15s',
                }}>
                  {reportReason===r && '✓ '}{r}
                </button>
              ))}
            </div>
            <div style={{ display:'flex', gap:10 }}>
              <button onClick={() => setReportModal(null)} style={{ ...btn.ghost, flex:1 }}
                onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi}
                onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
                Cancel
              </button>
              <button onClick={submitReport} disabled={!reportReason||reporting} style={{
                ...btn.primary, flex:2, background:C.red,
                opacity:(!reportReason||reporting)?0.45:1,
                cursor:(!reportReason||reporting)?'not-allowed':'pointer',
              }}>
                {reporting ? <><span className="spinner"/> Submitting…</> : 'Submit report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const gt = () => { const h=new Date().getHours(); return h<12?'morning':h<17?'afternoon':'evening'; };

const S = {
  page:    { maxWidth:1120, margin:'0 auto', padding:'32px 24px' },
  hdr:     { marginBottom:28 },
  h1:      { fontSize:22, fontWeight:800, color:C.text, letterSpacing:'-0.03em', marginBottom:4 },
  sub:     { fontSize:13, color:C.textSub },
  statsRow:{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:20 },
  statCard:{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:'16px 20px' },
  section: { background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, overflow:'hidden' },
  sHead:   { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'14px 20px', borderBottom:`1px solid ${C.border}` },
  sTitle:  { fontSize:14, fontWeight:600, color:C.text },
  center:  { display:'flex', justifyContent:'center', padding:40 },
  empty:   { textAlign:'center', padding:'40px 24px' },
  bookRow: { display:'flex', alignItems:'flex-start', gap:16, padding:'16px 20px', transition:'background .15s' },
  miniAv:  { width:28, height:28, borderRadius:'50%', background:C.accentDim, border:`1px solid ${C.accentRing}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:700, color:C.accentHi, flexShrink:0 },
  hint:    color => ({ fontSize:12, color, marginTop:2 }),
  overlay: { position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20, zIndex:100 },
  modal:   { background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:24, width:'100%', maxWidth:420, boxShadow:'0 32px 64px rgba(0,0,0,0.6)' },
  closeBtn:{ background:C.surfaceHi, border:`1px solid ${C.border}`, borderRadius:6, width:28, height:28, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:C.textSub, fontSize:14 },
};
