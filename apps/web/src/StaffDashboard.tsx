import { useEffect, useState } from 'react';
import { ShieldCheck, FileUp, BookOpen, CheckCircle2, XCircle, LogIn } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

type User = { id: string; email: string; displayName: string; role: string };
type Gap = { id: string; question: string; language: string; occurrenceCount: number; status: string };
type Entry = {
  id: string;
  question: string;
  answer: string;
  status: string;
  language: string;
  category: string;
};
type Doc = {
  id: string;
  title: string;
  mimeType?: string;
  source?: { status: string };
  _count?: { chunks: number };
};

export default function StaffDashboard({ onBack }: { onBack: () => void }) {
  const [token, setToken] = useState(localStorage.getItem('dbe_staff_token') || '');
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [tab, setTab] = useState<'gaps' | 'entries' | 'docs'>('gaps');
  const [busy, setBusy] = useState(false);

  async function api(path: string, init: RequestInit = {}) {
    const headers: Record<string, string> = {
      ...(init.headers as any),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (!(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${API}${path}`, { ...init, headers });
    if (!res.ok) throw new Error((await res.text()) || res.statusText);
    return res.json();
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(data.accessToken);
      setUser(data.user);
      localStorage.setItem('dbe_staff_token', data.accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      const [g, en, d] = await Promise.all([
        api('/knowledge/gaps'),
        api('/knowledge/entries'),
        api('/knowledge/documents'),
      ]);
      setGaps(g);
      setEntries(en);
      setDocs(d);
      if (!user) {
        // lightweight profile from token payload is not decoded here; keep session
        setUser({ id: 'session', email: '', displayName: 'Staff', role: 'STAFF' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (token) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function review(id: string, decision: 'APPROVE' | 'REJECT') {
    setBusy(true);
    try {
      await api(`/knowledge/entries/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    } finally {
      setBusy(false);
    }
  }

  async function publish(id: string) {
    setBusy(true);
    try {
      await api(`/knowledge/entries/${id}/publish`, { method: 'POST', body: '{}' });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publish failed');
    } finally {
      setBusy(false);
    }
  }

  async function approveDoc(id: string) {
    setBusy(true);
    try {
      await api(`/knowledge/documents/${id}/approve`, { method: 'POST', body: '{}' });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approve failed');
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('visibility', 'PUBLIC');
      const res = await fetch(`${API}/ingestion/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!res.ok) throw new Error(await res.text());
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="app-shell">
        <main className="main" style={{ maxWidth: 480, margin: '0 auto', padding: '3rem 1.25rem' }}>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Staff knowledge workspace</h1>
          <p style={{ color: '#5b564f', marginBottom: '1.5rem' }}>Sign in to review gaps, approve knowledge, and ingest documents.</p>
          <form onSubmit={login} className="composer" style={{ flexDirection: 'column', gap: 12 }}>
            <input type="email" placeholder="Work email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
            <button disabled={busy} type="submit"><LogIn size={16} /> Sign in</button>
          </form>
          {error && <div className="error">{error}</div>}
          <button className="new-chat" style={{ marginTop: 16 }} onClick={onBack}>Back to public chat</button>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><ShieldCheck size={22} /></div>
          <div><b>DBE Knowledge Ops</b><small>Review & ingestion</small></div>
        </div>
        <button className={`nav ${tab === 'gaps' ? 'active' : ''}`} onClick={() => setTab('gaps')}><BookOpen size={17} /> Knowledge gaps</button>
        <button className={`nav ${tab === 'entries' ? 'active' : ''}`} onClick={() => setTab('entries')}><CheckCircle2 size={17} /> Review queue</button>
        <button className={`nav ${tab === 'docs' ? 'active' : ''}`} onClick={() => setTab('docs')}><FileUp size={17} /> Documents</button>
        <div className="side-note"><ShieldCheck size={17} /><span>Only approved, published knowledge is used for customer answers.</span></div>
        <button className="new-chat" onClick={onBack}>Public chat</button>
        <button className="new-chat" onClick={() => { localStorage.removeItem('dbe_staff_token'); setToken(''); setUser(null); }}>Sign out</button>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="secure"><span className="dot"></span> Staff workspace {busy ? '· working…' : ''}</div>
          <button onClick={refresh}>Refresh</button>
        </header>
        <section className="content" style={{ padding: '1.25rem' }}>
          {error && <div className="error">{error}</div>}

          {tab === 'gaps' && (
            <div className="chat-panel">
              <div className="chat-heading"><div><b>Open knowledge gaps</b><small>Unanswered or abstained customer questions</small></div></div>
              <div className="messages">
                {gaps.map((g) => (
                  <div className="message-row assistant" key={g.id}>
                    <div className="message-body">
                      <div className="message-text">{g.question}</div>
                      <div className="citations"><span>{g.language}</span><span>×{g.occurrenceCount}</span><span>{g.status}</span></div>
                    </div>
                  </div>
                ))}
                {!gaps.length && <p>No open gaps.</p>}
              </div>
            </div>
          )}

          {tab === 'entries' && (
            <div className="chat-panel">
              <div className="chat-heading"><div><b>Knowledge review</b><small>Approve, reject, or publish candidate answers</small></div></div>
              <div className="messages">
                {entries.map((e) => (
                  <div className="message-row assistant" key={e.id}>
                    <div className="message-body">
                      <div className="message-text"><b>{e.question}</b><br />{e.answer}</div>
                      <div className="citations"><span>{e.status}</span><span>{e.language}</span><span>{e.category}</span></div>
                      <div className="feedback" style={{ gap: 8 }}>
                        {(e.status === 'IN_REVIEW' || e.status === 'DRAFT') && (
                          <>
                            <button onClick={() => review(e.id, 'APPROVE')}><CheckCircle2 size={14} /> Approve</button>
                            <button onClick={() => review(e.id, 'REJECT')}><XCircle size={14} /> Reject</button>
                          </>
                        )}
                        {e.status === 'APPROVED' && (
                          <button onClick={() => publish(e.id)}>Publish</button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {!entries.length && <p>No knowledge entries yet.</p>}
              </div>
            </div>
          )}

          {tab === 'docs' && (
            <div className="chat-panel">
              <div className="chat-heading">
                <div><b>Document ingestion</b><small>PDF, DOCX, Excel → chunked knowledge</small></div>
                <label className="new-chat" style={{ cursor: 'pointer' }}>
                  <FileUp size={16} /> Upload
                  <input type="file" accept=".pdf,.docx,.xlsx,.xls,.csv,.txt" hidden onChange={(e) => onUpload(e.target.files?.[0] || null)} />
                </label>
              </div>
              <div className="messages">
                {docs.map((d) => (
                  <div className="message-row assistant" key={d.id}>
                    <div className="message-body">
                      <div className="message-text">{d.title}</div>
                      <div className="citations">
                        <span>{d.mimeType || 'file'}</span>
                        <span>{d._count?.chunks ?? 0} chunks</span>
                        <span>{d.source?.status}</span>
                      </div>
                      {d.source?.status !== 'VERIFIED' && (
                        <div className="feedback">
                          <button onClick={() => approveDoc(d.id)}>Verify & index</button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {!docs.length && <p>No documents uploaded yet.</p>}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
