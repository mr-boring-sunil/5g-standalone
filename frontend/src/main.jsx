import React, { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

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
  const title = pages.find(([id]) => id === route)?.[1] ?? 'Page not found';

  return (
    <div className="layout">
      <nav aria-label="Main navigation">
        <p className="brand">5G Network Management</p>
        {pages.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={id === route ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>
      <main>
        <h1>{title}</h1>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
