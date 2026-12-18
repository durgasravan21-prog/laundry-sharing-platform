import { useNavigate } from 'react-router-dom';
import { C, btn } from '../design';

export default function PrivacyPolicy() {
  const navigate = useNavigate();

  return (
    <div style={S.page}>
      <div style={S.container}>
        <button onClick={() => navigate('/')} style={S.backBtn}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          Back to Home
        </button>

        <h1 style={S.title}>Privacy Policy</h1>
        <p style={S.updated}>Last Updated: December 17, 2024</p>

        <div style={S.content}>
          <section style={S.section}>
            <h2 style={S.h2}>1. Introduction</h2>
            <p style={S.p}>
              Welcome to LaundryShare ("we," "our," or "us"). We are committed to protecting your personal information and your right to privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our platform.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>2. Information We Collect</h2>
            
            <h3 style={S.h3}>2.1 Personal Information</h3>
            <p style={S.p}>When you register on LaundryShare, we collect:</p>
            <ul style={S.ul}>
              <li>Full name</li>
              <li>Email address (via Google Sign-In)</li>
              <li>LPU registration number</li>
              <li>Mobile number</li>
              <li>Room number and hostel information</li>
              <li>LPU ID card photo</li>
              <li>Laundry card number (for card holders)</li>
            </ul>

            <h3 style={S.h3}>2.2 Usage Information</h3>
            <p style={S.p}>We automatically collect:</p>
            <ul style={S.ul}>
              <li>Booking history and transaction records</li>
              <li>Deposit and return photos</li>
              <li>Platform usage data and interactions</li>
              <li>Device information and browser type</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>3. How We Use Your Information</h2>
            <p style={S.p}>We use your information to:</p>
            <ul style={S.ul}>
              <li>Create and manage your account</li>
              <li>Facilitate bookings between users</li>
              <li>Process transactions and maintain records</li>
              <li>Verify your identity and prevent fraud</li>
              <li>Communicate important updates and notifications</li>
              <li>Improve our platform and user experience</li>
              <li>Comply with legal obligations</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>4. Information Sharing</h2>
            
            <h3 style={S.h3}>4.1 With Other Users</h3>
            <p style={S.p}>
              When you create or accept a booking:
            </p>
            <ul style={S.ul}>
              <li>Your name, hostel, and room number become visible to the other party</li>
              <li>Your mobile number is revealed only after booking is accepted</li>
              <li>Photos uploaded for verification are shared between parties</li>
            </ul>

            <h3 style={S.h3}>4.2 With Third Parties</h3>
            <p style={S.p}>We may share information with:</p>
            <ul style={S.ul}>
              <li><strong>Firebase/Google:</strong> For authentication services</li>
              <li><strong>MongoDB Atlas:</strong> For secure data storage</li>
              <li><strong>Payment Processors:</strong> If payment integration is added</li>
              <li><strong>Legal Authorities:</strong> When required by law</li>
            </ul>

            <h3 style={S.h3}>4.3 We Never Sell Your Data</h3>
            <p style={S.p}>
              We do not sell, rent, or trade your personal information to third parties for marketing purposes.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>5. Data Security</h2>
            <p style={S.p}>We implement industry-standard security measures:</p>
            <ul style={S.ul}>
              <li>HTTPS encryption for all data transmission</li>
              <li>Secure cloud storage with MongoDB Atlas</li>
              <li>Firebase Authentication for secure login</li>
              <li>Regular security audits and updates</li>
              <li>Admin verification required for new users</li>
            </ul>
            <p style={S.p}>
              However, no method of transmission over the internet is 100% secure. We cannot guarantee absolute security.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>6. Data Retention</h2>
            <p style={S.p}>We retain your information:</p>
            <ul style={S.ul}>
              <li><strong>Account Data:</strong> Until you delete your account</li>
              <li><strong>Booking Records:</strong> For 2 years for accounting purposes</li>
              <li><strong>Photos:</strong> For 90 days after booking completion</li>
              <li><strong>Legal Records:</strong> As required by law</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>7. Your Rights</h2>
            <p style={S.p}>You have the right to:</p>
            <ul style={S.ul}>
              <li><strong>Access:</strong> Request a copy of your personal data</li>
              <li><strong>Correction:</strong> Update incorrect information</li>
              <li><strong>Deletion:</strong> Request account and data deletion</li>
              <li><strong>Portability:</strong> Receive your data in a standard format</li>
              <li><strong>Objection:</strong> Object to certain data processing</li>
              <li><strong>Withdraw Consent:</strong> At any time</li>
            </ul>
            <p style={S.p}>
              To exercise these rights, contact us at: <strong>durgasravan21@gmail.com</strong>
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>8. Cookies and Tracking</h2>
            <p style={S.p}>
              We use localStorage to maintain your login session. We use Firebase Analytics to understand usage patterns. You can disable analytics in your browser settings.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>9. Children's Privacy</h2>
            <p style={S.p}>
              Our platform is intended for LPU students (18+ years). We do not knowingly collect information from anyone under 18. If you believe we have such information, please contact us immediately.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>10. Changes to Privacy Policy</h2>
            <p style={S.p}>
              We may update this Privacy Policy from time to time. We will notify you of significant changes via email or platform notification. Continued use after changes constitutes acceptance.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>11. Contact Us</h2>
            <p style={S.p}>For privacy-related questions or concerns:</p>
            <ul style={S.ul}>
              <li><strong>Email:</strong> durgasravan21@gmail.com</li>
              <li><strong>Platform:</strong> LaundryShare Admin Dashboard</li>
              <li><strong>Response Time:</strong> Within 48 hours</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>12. Governing Law</h2>
            <p style={S.p}>
              This Privacy Policy is governed by the laws of India. Any disputes shall be resolved in the courts of Punjab, India.
            </p>
          </section>
        </div>

        <div style={S.footer}>
          <button onClick={() => navigate('/')} style={btn.primary}>
            Back to LaundryShare
          </button>
        </div>
      </div>
    </div>
  );
}

const S = {
  page: {
    minHeight: '100vh',
    background: C.bg,
    padding: '40px 20px',
  },
  container: {
    maxWidth: 800,
    margin: '0 auto',
    background: C.surface,
    borderRadius: 16,
    border: `1px solid ${C.border}`,
    padding: 40,
  },
  backBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    background: 'none',
    border: 'none',
    color: C.textSub,
    fontSize: 14,
    fontWeight: 500,
    cursor: 'pointer',
    marginBottom: 24,
    padding: 0,
  },
  title: {
    fontSize: 32,
    fontWeight: 800,
    color: C.text,
    marginBottom: 8,
    letterSpacing: '-0.02em',
  },
  updated: {
    fontSize: 13,
    color: C.textMuted,
    marginBottom: 32,
  },
  content: {
    color: C.textSub,
    lineHeight: 1.7,
  },
  section: {
    marginBottom: 32,
  },
  h2: {
    fontSize: 20,
    fontWeight: 700,
    color: C.text,
    marginBottom: 12,
    marginTop: 24,
  },
  h3: {
    fontSize: 16,
    fontWeight: 600,
    color: C.text,
    marginBottom: 8,
    marginTop: 16,
  },
  p: {
    fontSize: 14,
    color: C.textSub,
    marginBottom: 12,
    lineHeight: 1.7,
  },
  ul: {
    paddingLeft: 24,
    marginBottom: 12,
  },
  footer: {
    marginTop: 40,
    paddingTop: 24,
    borderTop: `1px solid ${C.border}`,
    textAlign: 'center',
  },
};
