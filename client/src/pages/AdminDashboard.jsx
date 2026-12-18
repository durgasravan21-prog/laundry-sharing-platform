import { useState, useEffect, useCallback } from 'react';
import { C, btn, badge, badgeBase, nav } from '../design';
import { apiGetPendingUsers, apiGetAllBookings, apiVerifyUser, apiRejectUser } from '../api';

export default function AdminDashboard({ onLogout }) {
  const [pending,  setPending]  = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [tab,      setTab]      = useState('users');
  const [verifying, setVerifying] = useState({});
  const [viewingIdCard, setViewingIdCard] = useState(null); // ID card modal

  const load = useCallback(async () => {
    try {
      const [u, b] = await Promise.all([apiGetPendingUsers(), apiGetAllBookings()]);
      setPending(Array.isArray(u) ? u : []);
      setBookings(Array.isArray(b) ? b : []);
    } catch {}
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const verify = async (id) => {
    setVerifying(v => ({...v,[id]:true}));
    try {
      await apiVerifyUser(id);
      await load();
    } finally { setVerifying(v => ({...v,[id]:false})); }
  };

  const reject = async (id) => {
    await apiRejectUser(id);
    await load();
  };

  const revenue   = bookings.filter(b=>b.status==='confirmed').reduce((s,b)=>s+(b.clothCount*2),0);
  const completed = bookings.filter(b=>b.status==='confirmed').length;

  const stats = [
    { label:'Pending approval', value: pending.length,   accent: C.amber  },
    { label:'Total bookings',   value: bookings.length,  accent: C.accentHi },
    { label:'Completed',        value: completed,         accent: C.green  },
    { label:'Commission earned',value: `₹${revenue}`,    accent: C.text   },
  ];

  return (
    <div style={{ minHeight:'100vh', background:C.bg }}>
      {/* Nav */}
      <nav style={nav.nav}>
        <div style={nav.inner}>
          <div style={nav.logo}>
            <div style={nav.logoMark}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
              </svg>
            </div>
            <div>
              <div style={nav.logoText}>LaundryShare</div>
              <div style={nav.logoBadge}>Admin</div>
            </div>
          </div>
          <button onClick={onLogout} style={btn.ghost} onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi} onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
            Sign out
          </button>
        </div>
      </nav>

      <div style={S.page}>
        {/* Page header */}
        <div style={S.pageHeader} className="anim-fadeUp">
          <h1 style={S.h1}>Admin dashboard</h1>
          <p style={S.sub}>Review registrations and monitor platform activity.</p>
        </div>

        {/* Stats */}
        <div style={S.statsRow} className="anim-fadeUp d1">
          {stats.map(({ label, value, accent }) => (
            <div key={label} style={S.statCard}>
              <div style={{ fontSize:26, fontWeight:800, color:accent, letterSpacing:'-0.03em', marginBottom:4 }}>
                {value}
              </div>
              <div style={{ fontSize:12, color:C.textSub, fontWeight:500 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={S.tabRow} className="anim-fadeUp d2">
          {[['users','Pending users', pending.length],['bookings','All bookings', bookings.length]].map(([id,label,count])=>(
            <button key={id} onClick={()=>setTab(id)} style={{
              ...S.tab,
              background: tab===id ? C.surfaceHi : 'transparent',
              color:       tab===id ? C.text      : C.textSub,
              borderColor: tab===id ? C.borderHi  : 'transparent',
            }}>
              {label}
              <span style={{
                ...S.tabCount,
                background: tab===id ? C.accentDim : C.surfaceHi,
                color:       tab===id ? C.accentHi  : C.textSub,
              }}>{count}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        {loading ? (
          <div style={{ display:'flex', justifyContent:'center', padding:60 }}>
            <span className="spinner" style={{ width:28, height:28, borderWidth:3 }}/>
          </div>
        ) : tab==='users' ? (
          <div style={S.section} className="anim-fadeUp">
            {pending.length===0 ? (
              <div style={S.empty}>
                <div style={S.emptyIcon}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.textMuted} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </div>
                <p style={{ fontSize:14, fontWeight:600, color:C.textSub }}>All caught up</p>
                <p style={{ fontSize:13, color:C.textMuted, marginTop:4 }}>No pending user verifications</p>
              </div>
            ) : (
              <div style={{ display:'flex', flexDirection:'column', gap:1 }}>
                {pending.map((u, i) => (
                  <div key={u._id} style={{ ...S.userRow, borderBottom: i<pending.length-1 ? `1px solid ${C.border}` : 'none' }}>
                    <div style={S.userAvatar}>{u.name?.[0]?.toUpperCase() || '?'}</div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:3, flexWrap:'wrap' }}>
                        <span style={{ fontSize:14, fontWeight:600, color:C.text }}>{u.name}</span>
                        {u.isCardHolder && (
                          <span style={{ fontSize:10, fontWeight:700, padding:'2px 7px', borderRadius:999,
                            background:C.accentDim, color:C.accentHi, letterSpacing:'0.05em' }}>
                            CARD HOLDER
                          </span>
                        )}
                      </div>
                      <div style={{ display:'flex', gap:16, flexWrap:'wrap' }}>
                        {[u.email, u.registrationNumber, `Room ${u.roomNumber}`, u.hostel].map(v=>(
                          <span key={v} style={{ fontSize:12, color:C.textSub }}>{v}</span>
                        ))}
                      </div>
                      {u.isCardHolder && u.depositDays?.length>0 && (
                        <p style={{ fontSize:12, color:C.accentHi, marginTop:4 }}>
                          Deposit days: {u.depositDays.join(', ')}
                        </p>
                      )}
                      {u.laundryCardNumber && (
                        <p style={{ fontSize:12, color:C.textSub, marginTop:4 }}>
                          Laundry card: {u.laundryCardNumber}
                        </p>
                      )}
                    </div>
                    <div style={{ display:'flex', gap:8, flexShrink:0 }}>
                      {u.idCardPhoto && (
                        <button
                          onClick={() => setViewingIdCard(u)}
                          style={{ ...btn.ghost, fontSize:12, padding:'6px 12px' }}
                          onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi}
                          onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}
                        >
                          View ID
                        </button>
                      )}
                      <button
                        onClick={() => verify(u._id)}
                        disabled={verifying[u._id]}
                        style={{ ...btn.sm, opacity: verifying[u._id] ? 0.6 : 1, cursor: verifying[u._id] ? 'wait' : 'pointer' }}
                        onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                        onMouseLeave={e=>e.currentTarget.style.background=C.accent}
                      >
                        {verifying[u._id] ? <span className="spinner"/> : 'Approve'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={S.section} className="anim-fadeUp">
            {bookings.length===0 ? (
              <div style={S.empty}>
                <p style={{ fontSize:14, color:C.textSub }}>No bookings recorded yet.</p>
              </div>
            ) : (
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', borderCollapse:'collapse' }}>
                  <thead>
                    <tr>
                      {['Requester','Card holder','Clothes','Amount','Status','Date'].map(h=>(
                        <th key={h} style={S.th}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b,i)=>{
                      const st = badge[b.status] || badge.pending;
                      return (
                        <tr key={b._id} style={{ borderBottom:`1px solid ${C.border}` }}
                          onMouseEnter={e=>e.currentTarget.style.background=C.surfaceHi}
                          onMouseLeave={e=>e.currentTarget.style.background='transparent'}
                        >
                          <td style={S.td}>{b.requester?.name || '—'}</td>
                          <td style={S.td}>{b.cardHolder?.name || '—'}</td>
                          <td style={{ ...S.td, textAlign:'center' }}>{b.clothCount}</td>
                          <td style={{ ...S.td, fontWeight:600 }}>₹{b.totalAmount}</td>
                          <td style={S.td}>
                            <span style={{ ...badgeBase, ...st, textTransform:'capitalize' }}>{b.status}</span>
                          </td>
                          <td style={{ ...S.td, color:C.textSub }}>
                            {new Date(b.createdAt).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ID Card Modal */}
      {viewingIdCard && (
        <div style={S.overlay} onClick={e=>{ if(e.target===e.currentTarget) setViewingIdCard(null); }}>
          <div style={S.modal} className="anim-scaleIn">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
              <div>
                <h3 style={{ fontSize:16, fontWeight:700, color:C.text, marginBottom:2 }}>
                  {viewingIdCard.name}'s ID Card
                </h3>
                <p style={{ fontSize:12, color:C.textSub }}>
                  {viewingIdCard.registrationNumber} · {viewingIdCard.email}
                </p>
              </div>
              <button onClick={() => setViewingIdCard(null)} style={S.closeBtn}>✕</button>
            </div>
            
            <div style={{ 
              maxHeight:'60vh', 
              overflow:'auto', 
              background:C.surfaceHi, 
              borderRadius:10, 
              padding:12,
              display:'flex',
              alignItems:'center',
              justifyContent:'center'
            }}>
              <img 
                src={viewingIdCard.idCardPhoto} 
                alt="ID Card" 
                style={{ 
                  maxWidth:'100%', 
                  height:'auto',
                  borderRadius:8,
                  boxShadow:'0 4px 12px rgba(0,0,0,0.3)'
                }}
              />
            </div>

            <div style={{ display:'flex', gap:10, marginTop:16 }}>
              <button 
                onClick={() => setViewingIdCard(null)} 
                style={{ ...btn.ghost, flex:1 }}
                onMouseEnter={e=>e.currentTarget.style.borderColor=C.borderHi}
                onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}
              >
                Close
              </button>
              <button 
                onClick={() => {
                  verify(viewingIdCard._id);
                  setViewingIdCard(null);
                }}
                disabled={verifying[viewingIdCard._id]}
                style={{ ...btn.primary, flex:1 }}
                onMouseEnter={e=>e.currentTarget.style.background=C.accentHi}
                onMouseLeave={e=>e.currentTarget.style.background=C.accent}
              >
                {verifying[viewingIdCard._id] ? <span className="spinner"/> : 'Approve user'}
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
  statsRow:   { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:24 },
  statCard:   { background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:'18px 20px' },
  tabRow:     { display:'flex', gap:4, marginBottom:16 },
  tab: {
    display:'flex', alignItems:'center', gap:8, padding:'8px 14px',
    borderRadius:7, fontSize:13, fontWeight:500, cursor:'pointer',
    border:'1px solid transparent', transition:'all .15s',
  },
  tabCount: { fontSize:11, fontWeight:700, padding:'1px 7px', borderRadius:999 },
  section:  { background:C.surface, border:`1px solid ${C.border}`, borderRadius:12, overflow:'hidden' },
  empty:    { textAlign:'center', padding:'48px 24px' },
  emptyIcon:{ width:40, height:40, borderRadius:10, background:C.surfaceHi, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px' },
  userRow:  { display:'flex', alignItems:'center', gap:16, padding:'16px 20px', transition:'background .15s' },
  userAvatar:{ width:36, height:36, borderRadius:'50%', background:C.accentDim, border:`1px solid ${C.accentRing}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700, color:C.accentHi, flexShrink:0 },
  th:       { padding:'10px 16px', textAlign:'left', fontSize:11, fontWeight:600, color:C.textMuted, letterSpacing:'0.06em', textTransform:'uppercase', borderBottom:`1px solid ${C.border}`, background:C.surfaceHi, whiteSpace:'nowrap' },
  td:       { padding:'13px 16px', fontSize:13, color:C.text, transition:'background .15s' },
  overlay:  { position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:20, zIndex:100 },
  modal:    { background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:24, width:'100%', maxWidth:600, boxShadow:'0 32px 64px rgba(0,0,0,0.6)' },
  closeBtn: { background:C.surfaceHi, border:`1px solid ${C.border}`, borderRadius:6, width:28, height:28, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:C.textSub, fontSize:14 },
};
