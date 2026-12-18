import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { C, btn, nav } from '../design';
import { apiGetCardHolders, apiCreateBooking } from '../api';

export default function SearchCardHolders({ user, onLogout }) {
  const navigate = useNavigate();
  const [holders,  setHolders]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [modal,    setModal]    = useState(null);
  const [count,    setCount]    = useState(1);
  const [booking,  setBooking]  = useState(false);

  useEffect(() => {
    apiGetCardHolders()
      .then(d=>setHolders(Array.isArray(d)?d:[]))
      .catch(()=>setHolders([]))
      .finally(()=>setLoading(false));
  }, []);

  const book = async () => {
    if (count<1||count>9) return alert('Enter between 1 and 9 clothes.');
    setBooking(true);
    try {
      const d = await apiCreateBooking({ requesterId:user._id, cardHolderId:modal._id, clothCount:count });
      if (d.success) { setModal(null); navigate('/dashboard'); }
      else alert('Booking failed — please try again.');
    } catch { alert('Server not reachable.'); }
    finally { setBooking(false); }
  };

  return (
    <div style={{ minHeight:'100vh', background:C.bg }}>
      <nav style={nav.nav}>
        <div style={nav.inner}>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <button onClick={()=>navigate('/dashboard')} style={btn.ghost}
              onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi}
              onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
              ← Back
            </button>
            <div style={nav.logo}>
              <div style={nav.logoMark}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                </svg>
              </div>
              <div style={nav.logoText}>LaundryShare</div>
            </div>
          </div>
          <button onClick={onLogout} style={btn.ghost} onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi} onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>Sign out</button>
        </div>
      </nav>

      <div style={S.page}>
        <div style={S.pageHeader} className="anim-fadeUp">
          <h1 style={S.h1}>Available card holders</h1>
          <p style={S.sub}>{loading ? 'Loading…' : `${holders.length} student${holders.length!==1?'s':''} accepting bookings right now`}</p>
        </div>

        {loading ? (
          <div style={{ display:'flex', justifyContent:'center', padding:60 }}>
            <span className="spinner" style={{ width:28, height:28, borderWidth:3 }}/>
          </div>
        ) : holders.length===0 ? (
          <div style={S.empty}>
            <p style={{ fontSize:16, fontWeight:600, color:C.textSub, marginBottom:6 }}>No one available right now</p>
            <p style={{ fontSize:13, color:C.textMuted }}>Card holders set their availability daily — check back later.</p>
          </div>
        ) : (
          <div style={S.grid}>
            {holders.map((h, i) => (
              <div key={h._id} style={S.card} className={`anim-fadeUp d${(i%4)+1}`}
                onMouseEnter={e=>{ e.currentTarget.style.borderColor=C.borderHi; e.currentTarget.style.background=C.surfaceHi; }}
                onMouseLeave={e=>{ e.currentTarget.style.borderColor=C.border;   e.currentTarget.style.background=C.surface; }}>

                <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:16 }}>
                  <div style={S.avatar}>{h.name?.[0]?.toUpperCase()}</div>
                  <div>
                    <div style={{ fontSize:15, fontWeight:700, color:C.text, marginBottom:2 }}>{h.name}</div>
                    <div style={{ fontSize:12, color:C.textSub }}>{h.hostel}</div>
                  </div>
                  <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:5, padding:'3px 9px', borderRadius:999, background:C.greenDim, border:`1px solid ${C.greenBorder}` }}>
                    <div style={{ width:5, height:5, borderRadius:'50%', background:C.green }}/>
                    <span style={{ fontSize:10, fontWeight:600, color:C.green }}>Available</span>
                  </div>
                </div>

                <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:16 }}>
                  {[
                    ['Deposit days', h.depositDays?.join(' & ') || '—'],
                    ['Daily limit',  'Up to 9 clothes'],
                    ['Contact',      'Visible after booking is accepted'],
                  ].map(([k,v])=>(
                    <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:12 }}>
                      <span style={{ color:C.textMuted }}>{k}</span>
                      <span style={{ color:C.textSub, fontWeight:500 }}>{v}</span>
                    </div>
                  ))}
                </div>

                <div style={{ borderTop:`1px solid ${C.border}`, paddingTop:14, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                  <div>
                    <span style={{ fontSize:20, fontWeight:800, color:C.text, letterSpacing:'-0.03em' }}>₹10</span>
                    <span style={{ fontSize:12, color:C.textMuted, marginLeft:4 }}>per cloth</span>
                  </div>
                  <button onClick={()=>{ setModal(h); setCount(1); }} style={btn.primary}
                    onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                    onMouseLeave={e=>e.currentTarget.style.background=C.accent}>
                    Book
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      {modal && (
        <div style={S.overlay} onClick={e=>{ if(e.target===e.currentTarget) setModal(null); }}>
          <div style={S.modal} className="anim-scaleIn">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
              <h2 style={{ fontSize:18, fontWeight:700, color:C.text, letterSpacing:'-0.03em' }}>Book a slot</h2>
              <button onClick={()=>setModal(null)} style={{ background:C.surfaceHi, border:`1px solid ${C.border}`, borderRadius:6, width:28, height:28, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:C.textSub, fontSize:16 }}>×</button>
            </div>

            {/* Card holder row */}
            <div style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', borderRadius:9, background:C.surfaceHi, border:`1px solid ${C.border}`, marginBottom:20 }}>
              <div style={S.avatar}>{modal.name?.[0]?.toUpperCase()}</div>
              <div>
                <div style={{ fontSize:14, fontWeight:600, color:C.text }}>{modal.name}</div>
                <div style={{ fontSize:12, color:C.textSub }}>Deposits on {modal.depositDays?.join(' & ')}</div>
              </div>
            </div>

            {/* Count */}
            <label style={{ display:'block', fontSize:12, fontWeight:500, color:C.textSub, marginBottom:8 }}>
              Number of clothes (1–9)
            </label>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:20 }}>
              <button onClick={()=>setCount(c=>Math.max(1,c-1))} style={S.counterBtn}>−</button>
              <input type="number" min="1" max="9" value={count}
                onChange={e=>setCount(Math.min(9,Math.max(1,parseInt(e.target.value)||1)))}
                style={{ width:60, padding:'9px', textAlign:'center', background:C.surfaceHi, border:`1.5px solid ${C.border}`, borderRadius:7, color:C.text, fontSize:18, fontWeight:700, outline:'none' }}
              />
              <button onClick={()=>setCount(c=>Math.min(9,c+1))} style={S.counterBtn}>+</button>
            </div>

            {/* Breakdown */}
            <div style={{ background:C.surfaceHi, border:`1px solid ${C.border}`, borderRadius:9, padding:'12px 14px', marginBottom:16 }}>
              {[['Card holder receives',`₹${count*8}`],['Platform fee',`₹${count*2}`]].map(([k,v])=>(
                <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:13, padding:'4px 0' }}>
                  <span style={{ color:C.textSub }}>{k}</span>
                  <span style={{ color:C.textSub, fontWeight:500 }}>{v}</span>
                </div>
              ))}
              <div style={{ borderTop:`1px solid ${C.border}`, marginTop:8, paddingTop:8, display:'flex', justifyContent:'space-between' }}>
                <span style={{ fontSize:14, fontWeight:600, color:C.text }}>Total</span>
                <span style={{ fontSize:18, fontWeight:800, color:C.text, letterSpacing:'-0.02em' }}>₹{count*10}</span>
              </div>
            </div>

            {/* Payment Instructions - Cashfree Only */}
            <div style={{ background:C.accentDim, border:`1px solid ${C.accentRing}`, borderRadius:9, padding:'12px 14px', marginBottom:20 }}>
              <div style={{ fontSize:12, fontWeight:600, color:C.accentHi, marginBottom:6 }}>💳 Secure Online Payment</div>
              <p style={{ fontSize:12, color:C.text, lineHeight:1.5 }}>
                Pay <strong>₹{count*10}</strong> securely via Cashfree. Card holder receives <strong>₹{count*8}</strong> instantly. 
                Platform fee of <strong>₹{count*2}</strong> included.
              </p>
            </div>

            <div style={{ display:'flex', gap:10 }}>
              <button onClick={()=>setModal(null)} style={{ ...btn.ghost, flex:1 }}
                onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi}
                onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
                Cancel
              </button>
              <button onClick={book} disabled={booking} style={{ ...btn.primary, flex:2, opacity:booking?0.6:1, cursor:booking?'wait':'pointer' }}
                onMouseEnter={e=>{ if(!booking) e.currentTarget.style.background=C.accentHi; }}
                onMouseLeave={e=>{ e.currentTarget.style.background=C.accent; }}>
                {booking ? <><span className="spinner"/> Booking…</> : 'Confirm booking'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const S = {
  page:       { maxWidth:1120, margin:'0 auto', padding:'32px 24px' },
  pageHeader: { marginBottom:28 },
  h1:         { fontSize:22, fontWeight:800, color:C.text, letterSpacing:'-0.03em', marginBottom:4 },
  sub:        { fontSize:13, color:C.textSub },
  empty:      { textAlign:'center', padding:'80px 24px' },
  grid:       { display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:12 },
  card:       { background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, padding:'18px 20px', transition:'all .2s', cursor:'default' },
  avatar:     { width:36, height:36, borderRadius:'50%', background:C.accentDim, border:`1px solid ${C.accentRing}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700, color:C.accentHi, flexShrink:0 },
  overlay:    { position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20, zIndex:100 },
  modal:      { background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:24, width:'100%', maxWidth:420, boxShadow:'0 32px 64px rgba(0,0,0,0.6)' },
  counterBtn: { width:38, height:38, borderRadius:7, background:C.surfaceHi, border:`1px solid ${C.border}`, color:C.text, fontSize:18, fontWeight:600, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 },
};
