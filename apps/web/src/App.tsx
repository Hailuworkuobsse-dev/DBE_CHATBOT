import { useState } from 'react';
import { Bot, Send, ShieldCheck, BookOpen, Plus, Globe2, ThumbsUp, ThumbsDown } from 'lucide-react';
import StaffDashboard from './StaffDashboard';

type Citation = { document: string; page?: number | null; excerpt?: string };
type Message = { role: 'assistant' | 'user'; text: string; citations?: Citation[]; status?: string };

const sessionKey = (() => {
  const key = 'dbe-chat-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  return key;
})();

export default function App() {
  const [view, setView] = useState<'chat' | 'staff'>('chat');
  const [language, setLanguage] = useState('en');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: 'Hello. I can help you find information about DBE financing, application requirements and lease financing. What would you like to know?' }
  ]);

  if (view === 'staff') {
    return <StaffDashboard onBack={() => setView('chat')} />;
  }

  async function send(value = input) {
    const question = value.trim();
    if (!question || busy) return;
    setInput('');
    setError('');
    setMessages(current => [...current, { role: 'user', text: question }]);
    setBusy(true);
    try {
      const response = await fetch((import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1') + '/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question, sessionKey, language, channel: 'WEB' })
      });
      if (!response.ok) throw new Error('The assistant service is currently unavailable.');
      const data = await response.json();
      setMessages(current => [...current, {
        role: 'assistant', text: data.answer, citations: data.citations || [], status: data.status
      }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to send your question.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Bot size={23}/></div><div><b>DBE Assistant</b><small>Development Bank of Ethiopia</small></div></div>
      <button className="new-chat" onClick={() => setMessages([{role:'assistant',text:'Hello. How can I help you with DBE financing information today?'}])}><Plus size={17}/> New conversation</button>
      <div className="side-label">YOUR WORKSPACE</div>
      <div className="nav active"><BookOpen size={17}/> Chat assistant</div>
      <button className="nav" onClick={() => setView('staff')}><ShieldCheck size={17}/> Staff knowledge</button>
      <div className="side-note"><ShieldCheck size={17}/><span>Answers should be grounded in approved knowledge. This assistant does not approve or reject financing.</span></div>
      <div className="profile"><div className="avatar">G</div><div><b>Guest user</b><small>Public access</small></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="mobile-brand"><Bot/><b>DBE Assistant</b></div><div className="secure"><span className="dot"></span> Public information assistant</div><select value={language} onChange={e=>setLanguage(e.target.value)}><option value="en">English</option><option value="am">አማርኛ</option></select></header>
      <section className="content">
        <div className="welcome"><div className="eyebrow">DIGITAL BANKING KNOWLEDGE</div><h1>How can we help you<br/><span>move your project forward?</span></h1><p>Ask about DBE financing, application requirements, lease financing, or general banking information.</p></div>
        <div className="suggestions">
          {['What financing services does DBE provide?','What documents are needed to apply?','Explain lease financing','How can I follow up on an application?'].map((s,i)=><button key={i} onClick={()=>send(s)}>{s}<span>↗</span></button>)}
        </div>
        <div className="chat-panel">
          <div className="chat-heading"><div><b>Conversation</b><small>Responses grounded in available approved sources</small></div><span className="live"><i/> READY</span></div>
          <div className="messages">
            {messages.map((m,i)=><div className={`message-row ${m.role}`} key={i}><div className="msg-avatar">{m.role==='assistant'?<Bot size={18}/>: 'You'}</div><div className="message-body"><div className="message-text">{m.text}</div>{m.citations?.length ? <div className="citations"><b>Sources</b>{m.citations.map((c,j)=><span key={j}><BookOpen size={13}/>{c.document}{c.page? ` · p. ${c.page}`:''}</span>)}</div>:null}{m.status==='ABSTAINED'&&<div className="abstain">Not verified from approved knowledge · Your question has been captured for review.</div>}{m.role==='assistant'&&i>0&&<div className="feedback"><button title="Helpful"><ThumbsUp size={14}/></button><button title="Not helpful"><ThumbsDown size={14}/></button></div>}</div></div>)}
            {busy&&<div className="typing"><span/><span/><span/> Searching approved knowledge…</div>}
          </div>
          {error&&<div className="error">{error}</div>}
          <form className="composer" onSubmit={e=>{e.preventDefault();send();}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Type your question here…" maxLength={6000}/><button disabled={!input.trim()||busy}><Send size={17}/> Send</button></form>
          <div className="disclaimer">Do not share passwords, account numbers, national ID numbers, or confidential borrower information in this public chat.</div>
        </div>
        <footer><span>DEVELOPMENT BANK OF ETHIOPIA</span><span><Globe2 size={13}/> Information assistant · Pilot interface</span></footer>
      </section>
    </main>
  </div>;
}
