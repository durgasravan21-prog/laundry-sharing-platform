import { useState, useEffect, useCallback, useRef } from 'react';
import { C, btn, badge, badgeBase, nav } from '../design';
import {
  apiGetUserBookings, apiToggleAvailability,
  apiAcceptBooking, apiMarkDeposited, apiMarkReturned,
} from '../api';

const DAY_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const getTodayName = () => DAY_NAMES[new Date().getDay()];

const clothesToday = (bookings) => {
  const today = new Date(); today.setHours(0,0,0,0);
  return bookings
    .filter(b => ['deposited','returned','confirmed'].includes(b.status) && (() => { const d=new Date(b.createdAt); d.setHours(0,0,0,0); return d.getTime()===today.getTime(); })())
    .reduce((s,b) => s + b.clothCount, 0);
};

const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}) : '—';
const isOverdue = d => d && new Date(d) < new Date();

// Convert file to base64
const toBase64 = file => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(file);
});

export default function CardHolderDashboard({ user, onLogout }) {
  const [available, setAvailable] = useState(user.isAvailable || false);
  const [bookings,  setBookings]  = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [toggling,  setToggling]  = useState(false);
  const [photoModal, setPhotoModal] = useState(null); // { bookingId, type: 'deposit'|'return' }
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef();

  const depositDays = user.depositDays || [];
  const today = getTodayName();
  const isTodayDepositDay = depositDays.includes(today);

  const load = useCallback(async () => {
    try {
      const d = await apiGetUserBookings(user._id);
      setBookings(Array.isArray(d) ? d : []);
    } catch {}
    finally { setLoading(false); }
  }, [user._id]);

  useEffect(() => { load(); }, [load]);

  const usedToday      = clothesToday(bookings);
  const remainingToday = Math.max(0, 9 - usedToday);

  const toggle = async () => {
    if (!isTodayDepositDay || (!available && remainingToday === 0)) return;
    setToggling(true);
    try {
      const d = await apiToggleAvailability(user._id);
      if (d.success) setAvailable(d.isAvailable);
      else alert(d.error || 'Failed to toggle');
    } finally { setToggling(false); }
  };

  const acceptBooking = async (id) => {
    await apiAcceptBooking(id);
    load();
  };

  const openPhotoModal = (bookingId, type) => {
    setPhotoModal({ bookingId, type });
    setPhotoPreview(null);
    setPhotoFile(null);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const submitPhoto = async () => {
    if (!photoFile && !photoPreview) return;
    setUploading(true);
    try {
      const base64 = photoFile ? await toBase64(photoFile) : null;
      if (photoModal.type === 'deposit') {
        await apiMarkDeposited(photoModal.bookingId, base64);
      } else {
        await apiMarkReturned(photoModal.bookingId, base64);
      }
      setPhotoModal(null);
      load();
    } finally { setUploading(false); }
  };

  const availBlockReason = !isTodayDepositDay
    ? `Today is ${today} — your deposit days are ${depositDays.join(' & ')}`
    : remainingToday === 0 && !available ? 'All 9 slots used today' : null;

  const earnings  = bookings.filter(b=>b.status==='confirmed').reduce((s,b)=>s+(b.clothCount*8),0);
  const active    = bookings.filter(b=>['pending','accepted','deposited','returned'].includes(b.status)).length;
  const completed = bookings.filter(b=>b.status==='confirmed').length;

  return (
    <div style={{ minHeight:'100vh', background:C.bg }}>
      <nav style={nav.nav}>
        <div style={nav.inner}>
          <div style={nav.logo}>
            <div style={nav.logoMark}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            </div>
            <div><div style={nav.logoText}>LaundryShare</div><div style={nav.logoBadge}>Card holder</div></div>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <span style={{ fontSize:13, color:C.textSub }}>{user.name}</span>
            <button onClick={onLogout} style={btn.ghost} onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi} onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>Sign out</button>
          </div>
        </div>
      </nav>

      <div style={S.page}>
        {/* Availability panel */}
        <div style={S.panel} className="anim-fadeUp">
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:16 }}>
            <div style={{ flex:1, minWidth:260 }}>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
                <div style={{ width:8, height:8, borderRadius:'50%', background: available ? C.green : C.textMuted, boxShadow: available ? `0 0 0 3px ${C.greenDim}` : 'none' }}/>
                <h2 style={{ fontSize:16, fontWeight:700, color:C.text }}>
                  {available ? 'Accepting bookings' : isTodayDepositDay ? 'Not accepting bookings' : `No deposits today (${today})`}
                </h2>
              </div>

              {/* Day pills */}
              <div style={{ display:'flex', gap:6, marginBottom:12, flexWrap:'wrap' }}>
                {DAY_NAMES.slice(1).concat(['Sunday']).map(d => {
                  const isD = depositDays.includes(d), isT = d===today;
                  return (
                    <div key={d} style={{ padding:'2px 9px', borderRadius:999, fontSize:11, fontWeight:600,
                      background: isD ? (isT ? C.accentDim : 'rgba(79,70,229,0.06)') : C.surfaceHi,
                      border:`1px solid ${isD ? (isT ? C.accentHi : C.accent+'66') : C.border}`,
                      color: isD ? (isT ? C.accentHi : C.accent) : C.textMuted,
                    }}>
                      {d.slice(0,3)}{isT ? ' · today' : ''}
                    </div>
                  );
                })}
              </div>

              {/* Clothes bar */}
              {isTodayDepositDay && (
                <div>
                  <div style={{ display:'flex', justifyContent:'space-between', marginBottom:5 }}>
                    <span style={{ fontSize:12, color:C.textSub }}>Clothes deposited today</span>
                    <span style={{ fontSize:12, fontWeight:700, color: usedToday>=9 ? C.red : C.text }}>{usedToday} / 9</span>
                  </div>
                  <div style={{ height:4, background:C.border, borderRadius:99, overflow:'hidden' }}>
                    <div style={{ height:'100%', borderRadius:99, width:`${(usedToday/9)*100}%`, transition:'width .4s', background: usedToday>=9 ? C.red : usedToday>=6 ? C.amber : C.accentHi }}/>
                  </div>
                  <p style={{ fontSize:11, color: remainingToday===0 ? C.red : C.textMuted, marginTop:4 }}>
                    {remainingToday===0 ? 'All 9 slots used for today' : `${remainingToday} slot${remainingToday!==1?'s':''} remaining`}
                  </p>
                </div>
              )}

              {availBlockReason && (
                <div style={{ marginTop:10, padding:'8px 12px', borderRadius:8, background:C.amberDim, border:`1px solid ${C.amberBorder}` }}>
                  <p style={{ fontSize:12, color:C.amber }}>⚠ {availBlockReason}</p>
                </div>
              )}
            </div>

            <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:6 }}>
              <button onClick={toggle} disabled={toggling || !!availBlockReason} style={{
                padding:'9px 20px', borderRadius:8, fontWeight:600, fontSize:13,
                display:'flex', alignItems:'center', gap:8, transition:'all .2s',
                cursor: (toggling||availBlockReason) ? 'not-allowed' : 'pointer',
                opacity: availBlockReason ? 0.45 : 1,
                background: available ? C.greenDim : C.accentDim,
                border: `1.5px solid ${available ? C.green : C.accentHi}`,
                color:  available ? C.green : C.accentHi,
              }}>
                {toggling ? <span className="spinner"/> : available ? 'Go offline' : 'Go available'}
              </button>
              <span style={{ fontSize:11, color:C.textMuted, textAlign:'right' }}>
                {depositDays.join(' & ')} · 9 clothes max/day
              </span>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div style={S.statsRow} className="anim-fadeUp d1">
          {[
            { label:'Total earned',    value:`₹${earnings}`, accent:C.green    },
            { label:'Active bookings', value:active,          accent:C.accentHi },
            { label:'Completed',       value:completed,        accent:C.text     },
            { label:'All time',        value:bookings.length,  accent:C.text     },
          ].map(({label,value,accent}) => (
            <div key={label} style={S.statCard}>
              <div style={{ fontSize:24, fontWeight:800, color:accent, letterSpacing:'-0.03em', marginBottom:3 }}>{value}</div>
              <div style={{ fontSize:12, color:C.textSub }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Bookings list */}
        <div style={S.section} className="anim-fadeUp d2">
          <div style={S.sHead}>
            <h3 style={S.sTitle}>Bookings</h3>
            <button onClick={load} style={{ background:'none', border:'none', cursor:'pointer', color:C.textSub, fontSize:12 }}>↻ Refresh</button>
          </div>

          {loading ? (
            <div style={S.center}><span className="spinner" style={{ width:24, height:24, borderWidth:2 }}/></div>
          ) : bookings.length === 0 ? (
            <div style={S.empty}>
              <p style={{ fontSize:14, fontWeight:600, color:C.textSub, marginBottom:4 }}>No bookings yet</p>
              <p style={{ fontSize:13, color:C.textMuted }}>Go available to start receiving requests.</p>
            </div>
          ) : bookings.map((b, i) => {
            const st = badge[b.status] || badge.pending;
            const overdue = isOverdue(b.expectedReturnDate) && b.status === 'deposited';
            return (
              <div key={b._id} style={{ ...S.bookRow, borderBottom: i<bookings.length-1 ? `1px solid ${C.border}` : 'none', background: overdue ? 'rgba(239,68,68,0.04)' : 'transparent' }}
                onMouseEnter={e=>e.currentTarget.style.background = overdue ? 'rgba(239,68,68,0.07)' : C.surfaceHi}
                onMouseLeave={e=>e.currentTarget.style.background = overdue ? 'rgba(239,68,68,0.04)' : 'transparent'}>

                <div style={{ flex:1, minWidth:0 }}>
                  {/* Row 1: name + status */}
                  <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4, flexWrap:'wrap' }}>
                    <div style={S.miniAv}>{b.requester?.name?.[0]?.toUpperCase()||'?'}</div>
                    <span style={{ fontSize:14, fontWeight:600, color:C.text }}>{b.requester?.name||'Unknown'}</span>
                    <span style={{ fontSize:12, color:C.textSub }}>Room {b.requester?.roomNumber}</span>
                    <span style={{ ...badgeBase, ...st }}>{b.status}</span>
                    {overdue && <span style={{ fontSize:11, fontWeight:600, color:C.red }}>⚠ Overdue</span>}
                  </div>

                  {/* Row 2: details */}
                  <div style={{ display:'flex', gap:16, flexWrap:'wrap', paddingLeft:40 }}>
                    <span style={{ fontSize:12, color:C.textSub }}>{b.clothCount} clothes</span>
                    <span style={{ fontSize:12, color:C.textSub }}>Earn ₹{b.clothCount*8}</span>
                    {/* Phone — only after accepted */}
                    {['accepted','deposited','returned','confirmed'].includes(b.status) && b.requester?.mobileNumber && (
                      <span style={{ fontSize:12, color:C.accentHi, fontWeight:600 }}>📞 {b.requester.mobileNumber}</span>
                    )}
                    {/* Return date */}
                    {b.expectedReturnDate && (
                      <span style={{ fontSize:12, color: overdue ? C.red : C.textSub }}>
                        Return by: {fmtDate(b.expectedReturnDate)}
                        {b.extendCount > 0 && ` (extended ${b.extendCount}×)`}
                      </span>
                    )}
                  </div>

                  {/* Deposit photo thumbnail */}
                  {b.depositPhoto && (
                    <div style={{ marginTop:8, paddingLeft:40 }}>
                      <img src={b.depositPhoto} alt="deposit" style={{ height:48, borderRadius:6, border:`1px solid ${C.border}`, cursor:'pointer', objectFit:'cover' }}
                        onClick={() => window.open(b.depositPhoto, '_blank')}/>
                      <span style={{ fontSize:11, color:C.textMuted, marginLeft:8 }}>Deposit photo</span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div style={{ display:'flex', flexDirection:'column', gap:6, flexShrink:0, alignItems:'flex-end' }}>
                  {b.status === 'pending' && (
                    <button onClick={() => acceptBooking(b._id)} style={btn.sm}
                      onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                      onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
                      Accept
                    </button>
                  )}
                  {b.status === 'accepted' && (
                    <button onClick={() => openPhotoModal(b._id, 'deposit')} style={btn.sm}
                      onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                      onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
                      + Deposit photo
                    </button>
                  )}
                  {b.status === 'deposited' && (
                    <button onClick={() => openPhotoModal(b._id, 'return')} style={btn.sm}
                      onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                      onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
                      + Return photo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Photo upload modal */}
      {photoModal && (
        <div style={S.overlay} onClick={e=>{ if(e.target===e.currentTarget) setPhotoModal(null); }}>
          <div style={S.modal} className="anim-scaleIn">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
              <h3 style={{ fontSize:16, fontWeight:700, color:C.text }}>
                {photoModal.type === 'deposit' ? 'Upload deposit photo' : 'Upload return photo'}
              </h3>
              <button onClick={() => setPhotoModal(null)} style={S.closeBtn}>✕</button>
            </div>
            <p style={{ fontSize:13, color:C.textSub, marginBottom:16 }}>
              {photoModal.type === 'deposit'
                ? 'Take a photo of the clothes being deposited at the laundry counter. This will set a 3-day return deadline.'
                : 'Take a photo confirming the clothes are ready for pickup.'}
            </p>

            {/* Upload area */}
            <div
              onClick={() => fileRef.current?.click()}
              style={{
                border:`2px dashed ${photoPreview ? C.accentHi : C.border}`, borderRadius:10,
                padding:'24px', textAlign:'center', cursor:'pointer', marginBottom:16,
                background: photoPreview ? C.accentDim : C.surfaceHi,
                transition:'all .15s',
              }}
            >
              {photoPreview ? (
                <img src={photoPreview} alt="preview" style={{ maxHeight:200, borderRadius:8, maxWidth:'100%', objectFit:'contain' }}/>
              ) : (
                <>
                  <div style={{ fontSize:28, marginBottom:8 }}>📷</div>
                  <p style={{ fontSize:13, color:C.textSub }}>Click to select a photo</p>
                  <p style={{ fontSize:11, color:C.textMuted, marginTop:4 }}>JPG, PNG or WEBP · Max 5MB</p>
                </>
              )}
              <input ref={fileRef} type="file" accept="image/*" style={{ display:'none' }} onChange={handleFileChange}/>
            </div>

            <div style={{ display:'flex', gap:10 }}>
              <button onClick={() => setPhotoModal(null)} style={{ ...btn.ghost, flex:1 }}
                onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi}
                onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
                Cancel
              </button>
              <button onClick={submitPhoto} disabled={uploading || !photoPreview} style={{
                ...btn.primary, flex:2,
                opacity: (uploading||!photoPreview) ? 0.45 : 1,
                cursor:  (uploading||!photoPreview) ? 'not-allowed' : 'pointer',
              }}
                onMouseEnter={e=>{ if(photoPreview&&!uploading) e.currentTarget.style.background=C.accentHi; }}
                onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
                {uploading ? <><span className="spinner"/> Uploading…</> : photoModal.type==='deposit' ? 'Confirm deposited' : 'Confirm returned'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const S = {
  page:    { maxWidth:1120, margin:'0 auto', padding:'32px 24px' },
  panel:   { background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, padding:'20px 24px', marginBottom:20 },
  statsRow:{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:20 },
  statCard:{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:'16px 20px' },
  section: { background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, overflow:'hidden' },
  sHead:   { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'14px 20px', borderBottom:`1px solid ${C.border}` },
  sTitle:  { fontSize:14, fontWeight:600, color:C.text },
  center:  { display:'flex', justifyContent:'center', padding:40 },
  empty:   { textAlign:'center', padding:'40px 24px' },
  bookRow: { display:'flex', alignItems:'flex-start', gap:16, padding:'16px 20px', transition:'background .15s' },
  miniAv:  { width:28, height:28, borderRadius:'50%', background:C.accentDim, border:`1px solid ${C.accentRing}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:700, color:C.accentHi, flexShrink:0 },
  overlay: { position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20, zIndex:100 },
  modal:   { background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:24, width:'100%', maxWidth:420, boxShadow:'0 32px 64px rgba(0,0,0,0.6)' },
  closeBtn:{ background:C.surfaceHi, border:`1px solid ${C.border}`, borderRadius:6, width:28, height:28, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:C.textSub, fontSize:14 },
};
