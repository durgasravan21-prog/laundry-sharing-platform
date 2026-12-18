import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Login from './pages/Login';
import Register from './pages/Register';
import CardHolderDashboard from './pages/CardHolderDashboard';
import RequesterDashboard from './pages/RequesterDashboard';
import AdminDashboard from './pages/AdminDashboard';
import SearchCardHolders from './pages/SearchCardHolders';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('lpu_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Validate the saved user has required fields
        if (parsed && parsed.email) {
          setUser(parsed);
        } else {
          localStorage.removeItem('lpu_user');
        }
      } catch {
        localStorage.removeItem('lpu_user');
      }
    }
    setLoading(false);
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    localStorage.setItem('lpu_user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('lpu_user');
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#07070f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ display: 'inline-block', width: 36, height: 36, border: '3px solid rgba(139,92,246,0.3)', borderTopColor: '#8b5cf6', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // Decide which dashboard to show
  const getDashboard = () => {
    if (!user) return <Navigate to="/" replace />;
    if (user.isAdmin || user.email === 'durgasravan21@gmail.com') return <AdminDashboard onLogout={handleLogout} />;
    if (user.isCardHolder) return <CardHolderDashboard user={user} onLogout={handleLogout} />;
    return <RequesterDashboard user={user} onLogout={handleLogout} />;
  };

  return (
    <Router>
      <Routes>
        <Route
          path="/"
          element={user ? <Navigate to="/dashboard" replace /> : <Login onLogin={handleLogin} />}
        />
        <Route
          path="/register"
          element={<Register />}
        />
        <Route
          path="/dashboard"
          element={getDashboard()}
        />
        <Route
          path="/search"
          element={user ? <SearchCardHolders user={user} onLogout={handleLogout} /> : <Navigate to="/" replace />}
        />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
