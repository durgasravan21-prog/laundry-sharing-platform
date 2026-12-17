// ── Single source of truth for all visual tokens ──────────────
export const C = {
  bg:        '#0c0c0f',
  surface:   '#111114',
  surfaceHi: '#18181b',
  border:    '#27272a',
  borderHi:  '#3f3f46',
  text:      '#e4e4e7',
  textSub:   '#71717a',
  textMuted: '#3f3f46',
  accent:    '#4f46e5',       // indigo-600
  accentHi:  '#6366f1',       // indigo-500
  accentDim: 'rgba(79,70,229,0.12)',
  accentRing:'rgba(79,70,229,0.25)',
  green:     '#22c55e',
  greenDim:  'rgba(34,197,94,0.1)',
  greenBorder:'rgba(34,197,94,0.2)',
  amber:     '#f59e0b',
  amberDim:  'rgba(245,158,11,0.1)',
  amberBorder:'rgba(245,158,11,0.2)',
  red:       '#ef4444',
  redDim:    'rgba(239,68,68,0.1)',
  redBorder: 'rgba(239,68,68,0.2)',
  blue:      '#3b82f6',
  blueDim:   'rgba(59,130,246,0.1)',
  blueBorder:'rgba(59,130,246,0.2)',
  violet:    '#8b5cf6',
  violetDim: 'rgba(139,92,246,0.1)',
};

// ── Reusable component styles ──────────────────────────────────
export const btn = {
  primary: {
    display:'inline-flex', alignItems:'center', justifyContent:'center', gap:8,
    padding:'10px 18px', borderRadius:8, border:'none', cursor:'pointer',
    background: C.accent, color:'#fff', fontSize:14, fontWeight:600,
    transition:'background .15s, transform .1s, box-shadow .15s',
    letterSpacing: '-0.01em',
  },
  ghost: {
    display:'inline-flex', alignItems:'center', justifyContent:'center', gap:8,
    padding:'10px 18px', borderRadius:8, cursor:'pointer',
    background:'transparent', color: C.textSub, fontSize:14, fontWeight:500,
    border:`1px solid ${C.border}`, transition:'all .15s',
  },
  danger: {
    display:'inline-flex', alignItems:'center', justifyContent:'center', gap:8,
    padding:'10px 18px', borderRadius:8, border:'none', cursor:'pointer',
    background: C.red, color:'#fff', fontSize:14, fontWeight:600,
    transition:'all .15s',
  },
  success: {
    display:'inline-flex', alignItems:'center', justifyContent:'center', gap:8,
    padding:'10px 18px', borderRadius:8, border:'none', cursor:'pointer',
    background: C.green, color:'#fff', fontSize:14, fontWeight:600,
    transition:'all .15s',
  },
  sm: {
    display:'inline-flex', alignItems:'center', justifyContent:'center', gap:6,
    padding:'7px 14px', borderRadius:6, border:'none', cursor:'pointer',
    background: C.accent, color:'#fff', fontSize:12, fontWeight:600,
    transition:'all .15s',
  },
};

export const input = {
  base: {
    width:'100%', padding:'10px 12px',
    background: C.surface, border:`1.5px solid ${C.border}`,
    borderRadius:8, color: C.text, fontSize:14, outline:'none',
    transition:'border-color .15s, box-shadow .15s',
  },
};

export const card = {
  base: {
    background: C.surface, border:`1px solid ${C.border}`,
    borderRadius:12, padding:'20px 24px',
  },
};

export const badge = {
  pending:   { background: C.amberDim,  color: C.amber,  border:`1px solid ${C.amberBorder}`  },
  accepted:  { background: C.blueDim,   color: C.blue,   border:`1px solid ${C.blueBorder}`   },
  deposited: { background: C.violetDim, color: C.violet, border:`1px solid rgba(139,92,246,.2)` },
  returned:  { background: C.accentDim, color: C.accentHi, border:`1px solid ${C.accentRing}` },
  confirmed: { background: C.greenDim,  color: C.green,  border:`1px solid ${C.greenBorder}`  },
  cancelled: { background: C.redDim,    color: C.red,    border:`1px solid ${C.redBorder}`    },
  disputed:  { background: C.redDim,    color: C.red,    border:`1px solid ${C.redBorder}`    },
};

export const badgeBase = {
  display:'inline-flex', alignItems:'center', gap:4,
  padding:'3px 10px', borderRadius:999,
  fontSize:11, fontWeight:600, letterSpacing:'0.03em',
};

export const nav = {
  nav: {
    background:'rgba(12,12,15,0.9)', backdropFilter:'blur(16px)',
    WebkitBackdropFilter:'blur(16px)',
    borderBottom:`1px solid ${C.border}`,
    position:'sticky', top:0, zIndex:50,
  },
  inner: {
    maxWidth:1120, margin:'0 auto', padding:'0 24px',
    height:56, display:'flex', alignItems:'center', justifyContent:'space-between',
  },
  logo: {
    display:'flex', alignItems:'center', gap:10,
  },
  logoMark: {
    width:30, height:30, borderRadius:7,
    background: C.accent,
    display:'flex', alignItems:'center', justifyContent:'center',
    fontSize:14,
  },
  logoText: { fontSize:14, fontWeight:700, color: C.text, letterSpacing:'-0.02em' },
  logoBadge: {
    fontSize:9, fontWeight:700, letterSpacing:'0.1em', color: C.textSub,
    textTransform:'uppercase', marginTop:1,
  },
};
