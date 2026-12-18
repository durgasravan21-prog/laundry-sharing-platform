import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { C, btn, input } from '../design';
import { apiRegister } from '../api';

const DAYS    = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const HOSTELS = ['Boys Hostel 1','Boys Hostel 2','Boys Hostel 3','Boys Hostel 4',
                 'Girls Hostel 1','Girls Hostel 2','Girls Hostel 3'];

// ── Defined OUTSIDE component so it never remounts on re-render ──
function Field({ label, name, placeholder, type='text', value, onChange }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={S.label}>{label}</label>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        style={S.input}
        onFocus={e  => { e.target.style.borderColor = C.accentHi; e.target.style.boxShadow = `0 0 0 3px ${C.accentRing}`; }}
        onBlur={e   => { e.target.style.borderColor = C.border;   e.target.style.boxShadow = 'none'; }}
      />
    </div>
  );
}

export default function Register() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [step,    setStep]    = useState(0);
  const [loading, setLoading] = useState(false);
  const [form,    setForm]    = useState({
    email:              state?.email || '',
    name:               state?.name  || '',
    registrationNumber: '',
    roomNumber:         '',
    mobileNumber:       '',
    hostel:             '',
    isCardHolder:       false,
    depositDays:        [],
    laundryCardNumber:  '', // NEW
    idCardPhoto:        '', // NEW: base64 image
  });

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    if (file.size > 5 * 1024 * 1024) {
      alert('File size must be less than 5MB');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = () => set('idCardPhoto', reader.result);
    reader.readAsDataURL(file);
  };

  const toggleDay = d => setForm(p => ({
    ...p,
    depositDays: p.depositDays.includes(d)
      ? p.depositDays.filter(x => x !== d)
      : p.depositDays.length < 2 ? [...p.depositDays, d] : p.depositDays,
  }));

  const valid = [
    () => form.name && form.registrationNumber && form.mobileNumber && form.roomNumber && form.idCardPhoto,
    () => form.hostel && (!form.isCardHolder || form.laundryCardNumber),
    () => !form.isCardHolder || form.depositDays.length === 2,
  ][step];

  const submit = async () => {
    setLoading(true);
    try {
      const d = await apiRegister(form);
      if (d.success) {
        navigate('/');
        setTimeout(() => alert('Registration submitted! An admin will verify your account shortly.'), 100);
      } else {
        alert(d.error || 'Registration failed — please try again.');
      }
    } catch { alert('Server not reachable.'); }
    finally { setLoading(false); }
  };

  const stepLabels = ['Personal info', 'Hostel & card', form.isCardHolder ? 'Deposit days' : 'Review'];

  return (
    <div style={S.page}>
      <div style={S.gridBg} />

      <div style={S.wrap} className="anim-fadeUp">
        <button onClick={() => step === 0 ? navigate('/') : setStep(s => s - 1)} style={S.back}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          {step === 0 ? 'Back to sign in' : 'Previous step'}
        </button>

        <div style={S.card}>
          {/* Step indicator */}
          <div style={S.steps}>
            {stepLabels.map((s, i) => (
              <div key={i} style={{ display:'flex', alignItems:'center', gap:8, flex: i < stepLabels.length - 1 ? 1 : 'initial' }}>
                <div style={{
                  width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 700,
                  background: i < step ? C.green : i === step ? C.accent : C.surfaceHi,
                  color: i <= step ? '#fff' : C.textMuted,
                  transition: 'all .25s',
                }}>
                  {i < step
                    ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    : i + 1}
                </div>
                <span style={{ fontSize: 12, fontWeight: 500, color: i === step ? C.text : C.textMuted, whiteSpace: 'nowrap' }}>{s}</span>
                {i < stepLabels.length - 1 && (
                  <div style={{ flex:1, height:1, background: i < step ? C.green : C.border, transition:'background .3s', marginRight:8 }} />
                )}
              </div>
            ))}
          </div>

          {/* ── Step 0: Personal info ── */}
          {step === 0 && (
            <div className="anim-fadeUp">
              <h2 style={S.title}>Personal information</h2>
              <p style={S.sub}>Enter your LPU student details exactly as registered.</p>

              <Field label="Full name"           name="name"               placeholder="e.g. Rahul Sharma"    value={form.name}               onChange={e => set('name', e.target.value)} />
              <Field label="Registration number" name="registrationNumber" placeholder="e.g. 12308001"         value={form.registrationNumber} onChange={e => set('registrationNumber', e.target.value)} />
              <Field label="Mobile number"        name="mobileNumber"       placeholder="e.g. 9876543210"       value={form.mobileNumber}       onChange={e => set('mobileNumber', e.target.value)} type="tel" />
              <Field label="Room number"           name="roomNumber"         placeholder="e.g. A-301"            value={form.roomNumber}         onChange={e => set('roomNumber', e.target.value)} />
              
              {/* ID Card Photo Upload */}
              <div style={{ marginBottom: 16 }}>
                <label style={S.label}>LPU ID Card Photo *</label>
                <div style={{
                  border: `2px dashed ${form.idCardPhoto ? C.green : C.border}`,
                  borderRadius: 10,
                  padding: 20,
                  textAlign: 'center',
                  background: C.surfaceHi,
                  cursor: 'pointer',
                  transition: 'all .2s',
                }}
                onClick={() => document.getElementById('idCardInput').click()}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = C.accent; }}
                onDragLeave={(e) => { e.currentTarget.style.borderColor = form.idCardPhoto ? C.green : C.border; }}
                onDrop={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = C.border; const file = e.dataTransfer.files[0]; if (file) handlePhotoUpload({ target: { files: [file] } }); }}
                >
                  <input
                    id="idCardInput"
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                  />
                  {form.idCardPhoto ? (
                    <div>
                      <img src={form.idCardPhoto} alt="ID Card" style={{ maxWidth: '100%', maxHeight: 200, borderRadius: 8, marginBottom: 10 }} />
                      <div style={{ fontSize: 12, color: C.green, fontWeight: 500 }}>✓ ID Card uploaded</div>
                      <div style={{ fontSize: 11, color: C.textMuted, marginTop: 4 }}>Click to change</div>
                    </div>
                  ) : (
                    <div>
                      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={C.textMuted} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto 12px' }}>
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                        <circle cx="8.5" cy="8.5" r="1.5"/>
                        <polyline points="21 15 16 10 5 21"/>
                      </svg>
                      <div style={{ fontSize: 13, color: C.textSub, fontWeight: 500, marginBottom: 4 }}>Upload LPU ID Card</div>
                      <div style={{ fontSize: 11, color: C.textMuted }}>Click or drag and drop (max 5MB)</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── Step 1: Hostel & card ── */}
          {step === 1 && (
            <div className="anim-fadeUp">
              <h2 style={S.title}>Hostel &amp; card status</h2>
              <p style={S.sub}>Tell us where you stay and whether you hold a laundry card.</p>

              <div style={{ marginBottom: 20 }}>
                <label style={S.label}>Hostel</label>
                <select
                  value={form.hostel}
                  onChange={e => set('hostel', e.target.value)}
                  style={{ ...S.input, cursor: 'pointer' }}
                  onFocus={e  => { e.target.style.borderColor = C.accentHi; e.target.style.boxShadow = `0 0 0 3px ${C.accentRing}`; }}
                  onBlur={e   => { e.target.style.borderColor = C.border;   e.target.style.boxShadow = 'none'; }}
                >
                  <option value="">Select your hostel</option>
                  {HOSTELS.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>

              {/* Card holder toggle */}
              <button
                type="button"
                onClick={() => set('isCardHolder', !form.isCardHolder)}
                style={{
                  width: '100%', padding: '14px 16px', borderRadius: 10,
                  background:   form.isCardHolder ? C.accentDim : C.surfaceHi,
                  border:      `1.5px solid ${form.isCardHolder ? C.accentHi : C.border}`,
                  cursor: 'pointer', textAlign: 'left', transition: 'all .2s',
                  display: 'flex', alignItems: 'flex-start', gap: 14,
                }}
              >
                <div style={{
                  width: 18, height: 18, borderRadius: 4, flexShrink: 0, marginTop: 1,
                  background:  form.isCardHolder ? C.accent : 'transparent',
                  border:     `2px solid ${form.isCardHolder ? C.accent : C.borderHi}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all .15s',
                }}>
                  {form.isCardHolder && (
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 3 }}>
                    I have an LPU laundry card
                  </div>
                  <div style={{ fontSize: 12, color: C.textSub, lineHeight: 1.5 }}>
                    Share unused deposits and earn ₹8 per cloth deposited through your card.
                  </div>
                </div>
              </button>

              {/* Laundry Card Number - only if card holder */}
              {form.isCardHolder && (
                <div style={{ marginTop: 16 }}>
                  <Field 
                    label="Laundry Card Number *" 
                    name="laundryCardNumber" 
                    placeholder="e.g. LC123456" 
                    value={form.laundryCardNumber} 
                    onChange={e => set('laundryCardNumber', e.target.value)}
                  />
                  <p style={{ fontSize: 11, color: C.textMuted, marginTop: -8 }}>
                    Enter the number printed on your LPU laundry card
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── Step 2: Deposit days / Review ── */}
          {step === 2 && (
            <div className="anim-fadeUp">
              {form.isCardHolder ? (
                <>
                  <h2 style={S.title}>Deposit days</h2>
                  <p style={S.sub}>Choose exactly 2 days per week when you can deposit clothes.</p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 12 }}>
                    {DAYS.map(d => {
                      const sel = form.depositDays.includes(d);
                      const dis = !sel && form.depositDays.length >= 2;
                      return (
                        <button key={d} disabled={dis} onClick={() => toggleDay(d)} type="button"
                          style={{
                            padding: '9px 4px', borderRadius: 7, fontSize: 12, fontWeight: 600,
                            cursor:     dis ? 'not-allowed' : 'pointer',
                            background: sel ? C.accent    : C.surfaceHi,
                            border:    `1.5px solid ${sel ? C.accentHi : C.border}`,
                            color:      sel ? '#fff' : dis ? C.textMuted : C.textSub,
                            transition: 'all .15s',
                          }}>
                          {d.slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ padding: '10px 14px', borderRadius: 8, background: C.surfaceHi, marginBottom: 20 }}>
                    <p style={{ fontSize: 13, color: form.depositDays.length === 2 ? C.green : C.textSub }}>
                      {form.depositDays.length === 2
                        ? `✓ You can deposit on ${form.depositDays[0]} and ${form.depositDays[1]} · up to 9 clothes each day`
                        : `Select ${2 - form.depositDays.length} more day${form.depositDays.length === 1 ? '' : 's'}`}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <h2 style={S.title}>Review &amp; submit</h2>
                  <p style={S.sub}>Confirm your details before submitting for admin review.</p>
                </>
              )}

              {/* Summary table */}
              <div style={S.summary}>
                {[
                  ['Name',         form.name],
                  ['Reg. number',  form.registrationNumber],
                  ['Mobile',       form.mobileNumber],
                  ['Room',         form.roomNumber],
                  ['Hostel',       form.hostel],
                  ['Role',         form.isCardHolder ? 'Card holder' : 'Requester'],
                  ...(form.isCardHolder ? [
                    ['Laundry card', form.laundryCardNumber || '—'],
                    ['Deposit days', form.depositDays.join(' & ') || '—']
                  ] : []),
                  ['ID Card', form.idCardPhoto ? '✓ Uploaded' : '—'],
                ].map(([k, v], i, arr) => (
                  <div key={k} style={{ ...S.summaryRow, borderBottom: i < arr.length - 1 ? `1px solid ${C.border}` : 'none' }}>
                    <span style={{ fontSize: 12, color: C.textSub }}>{k}</span>
                    <span style={{ fontSize: 13, fontWeight: 500, color: C.text, textAlign: 'right' }}>{v || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CTA */}
          <button
            disabled={!valid() || loading}
            onClick={step < 2 ? () => setStep(s => s + 1) : submit}
            style={{
              ...btn.primary,
              width: '100%', marginTop: 20, padding: '11px',
              opacity: !valid() || loading ? 0.45 : 1,
              cursor:  !valid() || loading ? 'not-allowed' : 'pointer',
            }}
            onMouseEnter={e => { if (valid() && !loading) e.currentTarget.style.background = C.accentHi; }}
            onMouseLeave={e => { e.currentTarget.style.background = C.accent; }}
          >
            {loading
              ? <><span className="spinner"/> Submitting…</>
              : step < 2 ? 'Continue' : 'Submit registration'}
          </button>

          {step === 2 && (
            <p style={{ fontSize: 11, color: C.textMuted, textAlign: 'center', marginTop: 12, lineHeight: 1.5 }}>
              Your account will be reviewed and approved by an admin before you can sign in.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const S = {
  page: {
    minHeight: '100vh', background: C.bg,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '40px 24px', position: 'relative',
  },
  gridBg: {
    position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0,
    backgroundImage: `linear-gradient(${C.border} 1px, transparent 1px), linear-gradient(90deg, ${C.border} 1px, transparent 1px)`,
    backgroundSize: '48px 48px', opacity: 0.3,
    maskImage: 'radial-gradient(ellipse 80% 80% at 50% 50%, black 40%, transparent 100%)',
    WebkitMaskImage: 'radial-gradient(ellipse 80% 80% at 50% 50%, black 40%, transparent 100%)',
  },
  wrap: { position: 'relative', zIndex: 1, width: '100%', maxWidth: 480 },
  back: {
    display: 'flex', alignItems: 'center', gap: 6, marginBottom: 16,
    background: 'none', border: 'none', cursor: 'pointer',
    fontSize: 13, fontWeight: 500, color: C.textSub, padding: 0,
  },
  card: {
    background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 28,
    boxShadow: '0 0 0 1px rgba(255,255,255,0.02), 0 24px 48px rgba(0,0,0,0.5)',
  },
  steps: { display: 'flex', alignItems: 'center', marginBottom: 28 },
  title: { fontSize: 18, fontWeight: 700, color: C.text, letterSpacing: '-0.03em', marginBottom: 4 },
  sub:   { fontSize: 13, color: C.textSub, lineHeight: 1.5, marginBottom: 20 },
  label: { display: 'block', fontSize: 12, fontWeight: 500, color: C.textSub, marginBottom: 6 },
  input: {
    width: '100%', padding: '10px 12px',
    background: C.surfaceHi, border: `1.5px solid ${C.border}`,
    borderRadius: 8, color: C.text, fontSize: 14, outline: 'none',
    transition: 'border-color .15s, box-shadow .15s',
    display: 'block',
  },
  summary: {
    background: C.surfaceHi, border: `1px solid ${C.border}`,
    borderRadius: 10, overflow: 'hidden', marginBottom: 4,
  },
  summaryRow: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '10px 14px',
  },
};
