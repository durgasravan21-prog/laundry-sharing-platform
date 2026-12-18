import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { C, btn } from '../design';
import { signInWithGoogle } from '../firebase';
import { apiGoogleLogin } from '../api';

export default function Login({ onLogin }) {
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [mode,    setMode]    = useState('google'); // 'google' or 'email'
  const [email,   setEmail]   = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const tryLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const { email, name } = await signInWithGoogle();
      
      // Check if it's the admin email
      if (email === 'durgasravan21@gmail.com') {
        const d = await apiGoogleLogin(email, name);
        if (d.user && d.user.isAdmin) {
          onLogin(d.user);
          navigate('/dashboard');
        } else {
          setError('Admin account not configured. Contact system administrator.');
        }
        return;
      }
      
      // Regular user login
      const d = await apiGoogleLogin(email, name);
      if      (d.newUser)                        navigate('/register', { state: { email, name } });
      else if (d.pendingVerification)             setError('Your account is awaiting admin approval.');
      else if (d.user && !d.user.isVerified)      setError('Your account is awaiting admin approval.');
      else if (d.user)                            { onLogin(d.user); navigate('/dashboard'); }
      else                                        setError('Sign in failed. Please try again.');
    } catch (e) {
      console.error('Login error:', e);
      if (e.code === 'auth/popup-closed-by-user') setError('Sign-in was cancelled.');
      else if (e.code === 'auth/unauthorized-domain') setError('Domain not authorised in Firebase. Add it in Firebase Console → Authentication → Authorized domains.');
      else setError(e.message || 'Sign in failed. Please try again.');
    } finally { setLoading(false); }
  };

  const tryEmailLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'https://laundry-sharing-platform.onrender.com'}/api/auth/email-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      
      const d = await response.json();
      
      if (response.ok && d.success) {
        onLogin(d.user);
        navigate('/dashboard');
      } else if (d.pendingVerification) {
        setError('Your account is awaiting admin approval.');
      } else if (d.error) {
        setError(d.error);
      } else {
        setError('Invalid email or password');
      }
    } catch (e) {
      console.error('Email login error:', e);
      setError('Server not reachable. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={S.page}>
      <div style={S.grid} />
      <div style={S.wrap}>
        {/* Left */}
        <div className="anim-fadeUp">
          <div style={S.logoRow}>
            <div style={S.mark}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
              </svg>
            </div>
            <span style={{ fontSize:16, fontWeight:700, color:C.text, letterSpacing:'-0.02em' }}>LaundryShare</span>
          </div>

          <h1 style={S.h1}>Share your card.<br/>Help a classmate.</h1>
          <p style={S.p}>LPU students share unused laundry deposits. Card holders earn, requesters save.</p>

          <div style={S.propList}>
            {[
              'Card holders earn ₹8 per cloth deposited through their card.',
              'Requesters pay ₹10 total — ₹8 to the holder, ₹2 platform fee.',
              'Phone numbers only revealed after a booking is accepted.',
              'Pay after clothes are returned and confirmed by both parties.',
            ].map((t,i) => (
              <div key={i} style={S.prop} className={`anim-fadeUp d${i+1}`}>
                <div style={S.propDot} />
                <span style={{ fontSize:14, color:C.textSub, lineHeight:1.5 }}>{t}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right */}
        <div style={S.card} className="anim-fadeUp d2">
          <h2 style={S.cardTitle}>Sign in</h2>
          <p style={S.cardSub}>Use your LPU Google account to continue.</p>

          {error && (
            <div style={S.errBox}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.red} strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              {error}
            </div>
          )}

          {/* Mode Toggle */}
          <div style={S.modeToggle}>
            <button
              onClick={() => setMode('google')}
              style={{
                ...S.modeBtn,
                background: mode === 'google' ? C.accentDim : 'transparent',
                color: mode === 'google' ? C.accentHi : C.textMuted,
                borderColor: mode === 'google' ? C.accentRing : C.border,
              }}
            >
              Google Sign-In
            </button>
            <button
              onClick={() => setMode('email')}
              style={{
                ...S.modeBtn,
                background: mode === 'email' ? C.accentDim : 'transparent',
                color: mode === 'email' ? C.accentHi : C.textMuted,
                borderColor: mode === 'email' ? C.accentRing : C.border,
              }}
            >
              Email & Password
            </button>
          </div>

          {mode === 'google' ? (
            <button
              onClick={tryLogin}
              disabled={loading}
              style={{ ...S.btn, opacity: loading ? 0.6 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
              onMouseEnter={e => { if(!loading) e.currentTarget.style.background = C.accentHi; }}
              onMouseLeave={e => { e.currentTarget.style.background = C.accent; }}
            >
              {loading ? (
                <><span className="spinner"/> Signing in…</>
              ) : (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  Continue with Google
                </>
              )}
            </button>
          ) : (
            <form onSubmit={tryEmailLogin} style={{ marginBottom: 0 }}>
              <div style={{ marginBottom: 16 }}>
                <label style={S.label}>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="demo.requester@test.com"
                  required
                  style={S.input}
                  onFocus={e => { e.target.style.borderColor = C.accentHi; e.target.style.boxShadow = `0 0 0 3px ${C.accentRing}`; }}
                  onBlur={e => { e.target.style.borderColor = C.border; e.target.style.boxShadow = 'none'; }}
                />
              </div>
              
              <div style={{ marginBottom: 20 }}>
                <label style={S.label}>Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  style={S.input}
                  onFocus={e => { e.target.style.borderColor = C.accentHi; e.target.style.boxShadow = `0 0 0 3px ${C.accentRing}`; }}
                  onBlur={e => { e.target.style.borderColor = C.border; e.target.style.boxShadow = 'none'; }}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{ ...S.btn, opacity: loading ? 0.6 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
                onMouseEnter={e => { if(!loading) e.currentTarget.style.background = C.accentHi; }}
                onMouseLeave={e => { e.currentTarget.style.background = C.accent; }}
              >
                {loading ? <><span className="spinner"/> Signing in…</> : 'Sign in with Email'}
              </button>

              <div style={S.demoBox}>
                <p style={{ fontSize: 11, color: C.textMuted, marginBottom: 6 }}>🧪 <strong>Demo Accounts</strong></p>
                <div style={{ fontSize: 11, color: C.textSub, lineHeight: 1.5 }}>
                  <strong>Requester:</strong> demo.requester@test.com / demo123<br/>
                  <strong>Card Holder:</strong> demo.cardholder@test.com / demo123
                </div>
              </div>
            </form>
          )}

          <div style={S.divider}/>

          <div style={S.notice}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.green} strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <div>
              <div style={{ fontSize:12, fontWeight:700, color:C.green }}>Admin-verified platform</div>
              <div style={{ fontSize:11, color:C.textMuted }}>Every user manually approved before access</div>
            </div>
          </div>

          <p style={{ fontSize:11, color:C.textMuted, textAlign:'center', marginTop:16, lineHeight:1.5 }}>
            {mode === 'google' ? (
              <>Only <strong style={{ color:C.textSub }}>@lpu.in</strong> Google accounts are accepted.</>
            ) : (
              <>Use demo accounts for testing. Contact admin for new accounts.</>
            )}
          </p>
          
          {/* Footer */}
          <div style={{ marginTop:20, paddingTop:16, borderTop:`1px solid ${C.border}`, textAlign:'center' }}>
            <a href="/privacy" style={{ fontSize:12, color:C.textSub, textDecoration:'none', marginRight:12 }}>Privacy Policy</a>
            <span style={{ color:C.borderHi }}>•</span>
            <a href="/terms" style={{ fontSize:12, color:C.textSub, textDecoration:'none', marginLeft:12 }}>Terms of Service</a>
          </div>
        </div>
      </div>
    </div>
  );
}

const S = {
  page: { minHeight:'100vh', background:C.bg, display:'flex', alignItems:'center', justifyContent:'center', padding:'40px 24px', position:'relative' },
  grid: { position:'fixed', inset:0, pointerEvents:'none', zIndex:0, backgroundImage:`linear-gradient(${C.border} 1px, transparent 1px), linear-gradient(90deg, ${C.border} 1px, transparent 1px)`, backgroundSize:'48px 48px', opacity:0.3, maskImage:'radial-gradient(ellipse 80% 80% at 50% 50%, black 40%, transparent 100%)', WebkitMaskImage:'radial-gradient(ellipse 80% 80% at 50% 50%, black 40%, transparent 100%)' },
  wrap: { position:'relative', zIndex:1, width:'100%', maxWidth:1000, display:'grid', gridTemplateColumns:'1fr 400px', gap:64, alignItems:'center' },
  logoRow: { display:'flex', alignItems:'center', gap:10, marginBottom:40 },
  mark: { width:34, height:34, borderRadius:8, background:C.accent, display:'flex', alignItems:'center', justifyContent:'center' },
  h1: { fontSize:'clamp(1.9rem,3vw,2.8rem)', fontWeight:800, color:C.text, lineHeight:1.15, letterSpacing:'-0.04em', marginBottom:16 },
  p: { fontSize:15, color:C.textSub, lineHeight:1.7, marginBottom:32, maxWidth:400 },
  propList: { display:'flex', flexDirection:'column', gap:12 },
  prop: { display:'flex', alignItems:'flex-start', gap:12 },
  propDot: { width:6, height:6, borderRadius:'50%', background:C.accent, flexShrink:0, marginTop:5 },
  card: { background:C.surface, border:`1px solid ${C.border}`, borderRadius:16, padding:28, boxShadow:'0 0 0 1px rgba(255,255,255,0.03), 0 24px 48px rgba(0,0,0,0.5)' },
  cardTitle: { fontSize:20, fontWeight:700, color:C.text, letterSpacing:'-0.03em', marginBottom:4 },
  cardSub: { fontSize:13, color:C.textSub, marginBottom:20 },
  errBox: { display:'flex', alignItems:'flex-start', gap:8, fontSize:12, color:C.red, padding:'10px 12px', borderRadius:8, background:C.redDim, border:`1px solid ${C.redBorder}`, marginBottom:16, lineHeight:1.4 },
  modeToggle: { display:'flex', gap:6, marginBottom:20 },
  modeBtn: { flex:1, padding:'8px 12px', borderRadius:8, fontSize:12, fontWeight:600, border:`1.5px solid`, cursor:'pointer', transition:'all .15s' },
  label: { display:'block', fontSize:12, fontWeight:500, color:C.textSub, marginBottom:6 },
  input: { width:'100%', padding:'10px 12px', background:C.surfaceHi, border:`1.5px solid ${C.border}`, borderRadius:8, color:C.text, fontSize:14, outline:'none', transition:'border-color .15s, box-shadow .15s' },
  btn: { width:'100%', padding:'13px 18px', borderRadius:10, background:C.accent, color:'#fff', fontWeight:700, fontSize:14, border:'none', display:'flex', alignItems:'center', justifyContent:'center', gap:10, cursor:'pointer', transition:'background .15s', letterSpacing:'-0.01em', boxShadow:`0 2px 8px ${C.accentRing}` },
  divider: { height:1, background:C.border, margin:'20px 0' },
  notice: { display:'flex', alignItems:'center', gap:10, padding:'10px 14px', borderRadius:10, background:C.greenDim, border:`1px solid ${C.greenBorder}` },
  demoBox: { marginTop:16, padding:'10px 12px', borderRadius:8, background:C.surfaceHi, border:`1px solid ${C.border}` },
};
