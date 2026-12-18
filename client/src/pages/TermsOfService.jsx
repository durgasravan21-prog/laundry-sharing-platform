import { useNavigate } from 'react-router-dom';
import { C, btn } from '../design';

export default function TermsOfService() {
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

        <h1 style={S.title}>Terms of Service</h1>
        <p style={S.updated}>Last Updated: December 17, 2024</p>

        <div style={S.content}>
          <section style={S.section}>
            <h2 style={S.h2}>1. Acceptance of Terms</h2>
            <p style={S.p}>
              By accessing and using LaundryShare ("the Platform"), you accept and agree to be bound by these Terms of Service. If you do not agree, please do not use the Platform.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>2. Eligibility</h2>
            <p style={S.p}>To use LaundryShare, you must:</p>
            <ul style={S.ul}>
              <li>Be a registered student of Lovely Professional University (LPU)</li>
              <li>Be at least 18 years old</li>
              <li>Have a valid LPU registration number</li>
              <li>Provide accurate and complete registration information</li>
              <li>Have admin approval to access full platform features</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>3. User Accounts</h2>
            
            <h3 style={S.h3}>3.1 Registration</h3>
            <p style={S.p}>You must register using:</p>
            <ul style={S.ul}>
              <li>Google Sign-In (required)</li>
              <li>Valid LPU credentials</li>
              <li>Accurate personal information</li>
              <li>Upload of valid LPU ID card photo</li>
            </ul>

            <h3 style={S.h3}>3.2 Account Security</h3>
            <p style={S.p}>You are responsible for:</p>
            <ul style={S.ul}>
              <li>Maintaining the confidentiality of your account</li>
              <li>All activities under your account</li>
              <li>Notifying us of unauthorized access</li>
              <li>Keeping your information updated</li>
            </ul>

            <h3 style={S.h3}>3.3 Account Types</h3>
            <ul style={S.ul}>
              <li><strong>Card Holder:</strong> Students with LPU laundry cards</li>
              <li><strong>Requester:</strong> Students who need laundry services</li>
              <li><strong>Admin:</strong> Platform administrators</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>4. Platform Services</h2>
            
            <h3 style={S.h3}>4.1 For Card Holders</h3>
            <p style={S.p}>Card holders can:</p>
            <ul style={S.ul}>
              <li>Share unused laundry card deposits</li>
              <li>Set availability on specific days</li>
              <li>Accept or reject booking requests</li>
              <li>Earn ₹8 per cloth deposited</li>
              <li>Upload photos for verification</li>
            </ul>

            <h3 style={S.h3}>4.2 For Requesters</h3>
            <p style={S.p}>Requesters can:</p>
            <ul style={S.ul}>
              <li>Search for available card holders</li>
              <li>Create booking requests (1-9 clothes)</li>
              <li>Track booking status</li>
              <li>Pay ₹10 per cloth (₹8 to holder + ₹2 platform fee)</li>
              <li>Rate and review transactions</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>5. Booking Process</h2>
            
            <h3 style={S.h3}>5.1 Creating Bookings</h3>
            <ul style={S.ul}>
              <li>Requesters send booking requests to card holders</li>
              <li>Card holders can accept or reject within 24 hours</li>
              <li>Mobile numbers revealed only after acceptance</li>
              <li>Deposit must occur within agreed timeframe</li>
            </ul>

            <h3 style={S.h3}>5.2 Deposit Process</h3>
            <ul style={S.ul}>
              <li>Requester gives clothes to card holder</li>
              <li>Card holder deposits using their laundry card</li>
              <li>Photo proof required at deposit</li>
              <li>Return deadline: 3 days from deposit</li>
            </ul>

            <h3 style={S.h3}>5.3 Return Process</h3>
            <ul style={S.ul}>
              <li>Card holder returns cleaned clothes</li>
              <li>Photo proof required at return</li>
              <li>Both parties must confirm completion</li>
              <li>Payment processed after confirmation</li>
            </ul>

            <h3 style={S.h3}>5.4 Cancellation</h3>
            <ul style={S.ul}>
              <li>Either party can cancel before deposit</li>
              <li>No cancellation allowed after deposit</li>
              <li>Disputes can be reported to admin</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>6. Payments and Fees</h2>
            
            <h3 style={S.h3}>6.1 Pricing</h3>
            <ul style={S.ul}>
              <li>Requester pays: ₹10 per cloth</li>
              <li>Card holder receives: ₹8 per cloth</li>
              <li>Platform fee: ₹2 per cloth</li>
            </ul>

            <h3 style={S.h3}>6.2 Payment Terms</h3>
            <ul style={S.ul}>
              <li>Payment due after clothes returned and confirmed</li>
              <li>Payment method: As agreed between users (cash/UPI)</li>
              <li>Platform fee collected separately</li>
              <li>No refunds after service completion</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>7. User Conduct</h2>
            
            <h3 style={S.h3}>7.1 You Must NOT:</h3>
            <ul style={S.ul}>
              <li>Provide false information</li>
              <li>Use another person's account</li>
              <li>Harass or abuse other users</li>
              <li>Refuse payment after service</li>
              <li>Damage or not return clothes</li>
              <li>Misuse laundry cards</li>
              <li>Attempt to circumvent the platform</li>
              <li>Use the platform for illegal activities</li>
            </ul>

            <h3 style={S.h3}>7.2 Consequences</h3>
            <p style={S.p}>Violations may result in:</p>
            <ul style={S.ul}>
              <li>Warning from admin</li>
              <li>Temporary account suspension</li>
              <li>Permanent account termination</li>
              <li>Reporting to LPU authorities</li>
              <li>Legal action if applicable</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>8. Disputes and Resolution</h2>
            
            <h3 style={S.h3}>8.1 Reporting</h3>
            <p style={S.p}>If issues arise:</p>
            <ul style={S.ul}>
              <li>Report to admin through platform</li>
              <li>Provide evidence (photos, messages)</li>
              <li>Admin reviews within 48 hours</li>
              <li>Admin decision is final</li>
            </ul>

            <h3 style={S.h3}>8.2 Common Issues</h3>
            <ul style={S.ul}>
              <li>Clothes not returned on time → Extension available once</li>
              <li>Damaged clothes → Evidence required, compensation discussed</li>
              <li>Payment disputes → Admin mediation</li>
              <li>Service not provided → Booking cancelled, no fee</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>9. Liability and Disclaimers</h2>
            
            <h3 style={S.h3}>9.1 Platform Role</h3>
            <p style={S.p}>
              LaundryShare is a facilitator connecting students. We do not:
            </p>
            <ul style={S.ul}>
              <li>Own or operate laundry facilities</li>
              <li>Control laundry card usage</li>
              <li>Guarantee service quality</li>
              <li>Act as an agent for users</li>
            </ul>

            <h3 style={S.h3}>9.2 Limitation of Liability</h3>
            <p style={S.p}>We are not liable for:</p>
            <ul style={S.ul}>
              <li>Lost, damaged, or stolen clothes</li>
              <li>Disputes between users</li>
              <li>Non-payment by either party</li>
              <li>Service interruptions or technical issues</li>
              <li>Third-party actions</li>
            </ul>

            <h3 style={S.h3}>9.3 Use at Your Own Risk</h3>
            <p style={S.p}>
              You acknowledge that use of the platform is at your own risk. Exercise caution and common sense when dealing with other users.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>10. Intellectual Property</h2>
            <p style={S.p}>All platform content, including:</p>
            <ul style={S.ul}>
              <li>Design, layout, and graphics</li>
              <li>Code and software</li>
              <li>Text and documentation</li>
              <li>LaundryShare name and logo</li>
            </ul>
            <p style={S.p}>
              are owned by LaundryShare and protected by intellectual property laws. Unauthorized use is prohibited.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>11. Termination</h2>
            
            <h3 style={S.h3}>11.1 By You</h3>
            <p style={S.p}>
              You may delete your account at any time through platform settings or by contacting admin.
            </p>

            <h3 style={S.h3}>11.2 By Us</h3>
            <p style={S.p}>We may terminate your account if:</p>
            <ul style={S.ul}>
              <li>You violate these Terms</li>
              <li>You are no longer an LPU student</li>
              <li>Your account is inactive for 1 year</li>
              <li>Required by law or LPU authorities</li>
            </ul>

            <h3 style={S.h3}>11.3 Effect of Termination</h3>
            <ul style={S.ul}>
              <li>Access to platform immediately revoked</li>
              <li>Outstanding bookings must be completed</li>
              <li>Personal data retained as per Privacy Policy</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>12. Changes to Terms</h2>
            <p style={S.p}>
              We reserve the right to modify these Terms at any time. Changes will be effective upon posting. Continued use after changes constitutes acceptance. We will notify users of significant changes via email or platform notification.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>13. Governing Law</h2>
            <p style={S.p}>
              These Terms are governed by the laws of India. Any disputes shall be subject to the exclusive jurisdiction of the courts in Punjab, India.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>14. Contact Information</h2>
            <p style={S.p}>For questions about these Terms:</p>
            <ul style={S.ul}>
              <li><strong>Email:</strong> durgasravan21@gmail.com</li>
              <li><strong>Platform:</strong> LaundryShare Admin Dashboard</li>
              <li><strong>Response Time:</strong> Within 48 hours</li>
            </ul>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>15. Severability</h2>
            <p style={S.p}>
              If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions shall continue in full force and effect.
            </p>
          </section>

          <section style={S.section}>
            <h2 style={S.h2}>16. Entire Agreement</h2>
            <p style={S.p}>
              These Terms, together with our Privacy Policy, constitute the entire agreement between you and LaundryShare regarding use of the platform.
            </p>
          </section>
        </div>

        <div style={S.footer}>
          <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 16 }}>
            By using LaundryShare, you acknowledge that you have read, understood, and agree to these Terms of Service.
          </p>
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
