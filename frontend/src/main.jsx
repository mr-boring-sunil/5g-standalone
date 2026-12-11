import { Performance } from './Performance.jsx';
import { LinuxLab } from './LinuxLab.jsx';
import { LinuxNetwork } from './LinuxNetwork.jsx';
import React, { useSyncExternalStore, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Administration, Login, request } from './auth.jsx';

const pages = [
  ['login', 'Login Page'],
  ['overview', 'Overview Dashboard'],
  ['linux', 'Linux Network Management'],
  ['core', '5G Core Management'],
  ['open-ran', 'Open RAN Management'],
  ['slicing', 'Network Slicing'],
  ['simulation', 'NS-3 Simulation'],
  ['ntn', 'NTN RF Planning'],
  ['security', 'Security Monitoring'],
  ['containers', 'Container and Kubernetes Management'],
  ['performance', 'Performance Monitoring'],
  ['reports', 'Reports and Administration'],
];

function subscribe(onChange) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function currentPage() {
  return window.location.hash.slice(1) || 'overview';
}

function App() {
  const route = useSyncExternalStore(subscribe, currentPage);
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    const end = () => setUser(null);
    window.addEventListener('session-ended', end);
    request('/auth/me').then(setUser).catch(end);
    return () => window.removeEventListener('session-ended', end);
  }, []);
  if (user === undefined) return <main>Loading…</main>;
  if (!user) return <main><h1>Login Page</h1><Login onLogin={(identity) => {
    setUser(identity);
    window.location.hash = 'overview';
  }} /></main>;
  async function logout() {
    try {
      await request('/auth/logout', { method: 'POST' });
      setUser(null);
    } catch (failure) { setError(failure.message); }
  }
  const title = pages.find(([id]) => id === route)?.[1] ?? 'Page not found';

  return (
    <div className="layout">
      <nav aria-label="Main navigation">
        <p className="brand">5G Network Management</p>
        {pages.filter(([id]) => id !== 'login' && (id !== 'reports' || user.role === 'administrator')).map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={id === route ? 'page' : undefined}>
            {label}
          </a>
        ))}
        <button onClick={logout}>Sign out</button>
      </nav>
      <main>
        <h1>{title}</h1>
        {error && <p role="alert">{error}</p>}
        {route === 'reports' && user.role === 'administrator' && <Administration />}
        {route === 'performance' && <Performance role={user.role} />}
        {route === 'linux' && <>
          <LinuxNetwork />
          {user.role === 'administrator' && <LinuxLab />}
        </>}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
