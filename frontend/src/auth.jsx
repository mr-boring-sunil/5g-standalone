import React, { useEffect, useState } from 'react';

export async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (response.status === 401 && path !== '/auth/login') {
    window.dispatchEvent(new Event('session-ended'));
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error.message);
  return result.data;
}

export function Login({ onLogin }) {
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      onLogin(await request('/auth/login', { method: 'POST', body: JSON.stringify(body) }));
    } catch (failure) { setError(failure.message); }
  }
  return <form onSubmit={submit}>
    <label>Username <input name="username" autoComplete="username" required /></label>
    <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
    <button>Sign in</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function AccountForm({ user, onSave }) {
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const body = Object.fromEntries(fields);
    body.active = fields.has('active');
    if (!body.password && user) delete body.password;
    if (await onSave(user, body)) form.reset();
  }
  return <form onSubmit={submit}>
    <label>Username <input name="username" defaultValue={user?.username} required /></label>
    <label>Password <input name="password" type="password" autoComplete="new-password" minLength={12} required={!user} /></label>
    <label>Role <select name="role" defaultValue={user?.role ?? 'viewer'}>
      <option value="administrator">Administrator</option><option value="operator">Operator</option><option value="viewer">Viewer</option>
    </select></label>
    <label><input name="active" type="checkbox" defaultChecked={user?.active ?? true} /> Active</label>
    <button>{user ? 'Save account' : 'Create account'}</button>
  </form>;
}

export function Administration() {
  const [users, setUsers] = useState([]);
  const [audit, setAudit] = useState([]);
  const [error, setError] = useState('');
  async function refresh() {
    const [accounts, events] = await Promise.all([request('/users'), request('/audit')]);
    setUsers(accounts);
    setAudit(events);
  }
  useEffect(() => { refresh().catch((failure) => setError(failure.message)); }, []);
  async function save(user, fields) {
    setError('');
    try {
      await request(user ? `/users/${user.id}` : '/users', {
        method: user ? 'PATCH' : 'POST', body: JSON.stringify(fields),
      });
      await refresh();
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    }
  }
  return <>
    {error && <p role="alert">{error}</p>}
    <h2>Create account</h2>
    <AccountForm onSave={save} />
    <h2>Accounts</h2>
    {users.map((user) => <AccountForm key={JSON.stringify(user)} user={user} onSave={save} />)}
    <h2>Audit log</h2>
    <ul>{audit.map((event) => <li key={event.id}>
      {new Date(event.occurred_at).toLocaleString()} · {event.action} · {event.outcome}
      {event.actor_id && ` · Actor #${event.actor_id}`}
      {event.target_id && ` · Account #${event.target_id}`}
    </li>)}</ul>
  </>;
}
