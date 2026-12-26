import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { VisitsContext } from '../context/VisitsContext';
import { VisitJourney } from './VisitJourney';
import { statusLabels } from '../services/visits';

export function CommandMenu({ nav, base, demo, admin }) {
  const { visits, loading, error } = useContext(VisitsContext);
  const navigate = useNavigate();
  const dialog = useRef(null);
  const input = useRef(null);
  const trigger = useRef(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  function open() { setQuery(''); dialog.current.showModal(); input.current.focus(); }
  function close() { dialog.current.close(); trigger.current?.focus(); }
  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (document.querySelector('dialog[open]')) return;
        event.preventDefault(); open();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  const needle = query.trim().toLocaleLowerCase();
  const links = nav.filter(item => item.label.toLocaleLowerCase().includes(needle));
  const records = !needle || loading || error ? [] : visits.filter(visit =>
    [visit.visitorName, visit.host, visit.purpose, visit.id].some(text => text?.toLocaleLowerCase().includes(needle))).slice(0, 8);
  const selected = visits.find(visit => visit.id === selectedId);
  return <>
    <button ref={trigger} type="button" className="command-trigger" aria-label="Search workspace" aria-haspopup="dialog" onClick={open}><Search size={16} /><span>Find anything</span><kbd>⌘ / Ctrl K</kbd></button>
    <dialog ref={dialog} className="visit-dialog command-dialog" aria-labelledby="command-title" onCancel={event => { event.preventDefault(); close(); }} onClose={() => trigger.current?.focus()}>
      <h2 id="command-title">Your workspace, a little faster.</h2>
      <label className="sr-only" htmlFor="workspace-search">Search pages and loaded visits</label>
      <input ref={input} id="workspace-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search pages, people, hosts or visit references…" autoComplete="off" onKeyDown={event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); dialog.current.querySelector('.command-results button')?.focus(); }
      }} />
      <div className="command-results" onKeyDown={event => {
        if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        const buttons = [...event.currentTarget.querySelectorAll('button')];
        const index = buttons.indexOf(document.activeElement);
        const next = index + (event.key === 'ArrowDown' ? 1 : -1);
        if (next < 0) input.current.focus(); else buttons[next % buttons.length]?.focus();
      }}>
        {links.map(item => <button type="button" key={item.path} onClick={() => { close(); navigate(base + item.path); }}><span>{item.label}<small>Workspace page</small></span><ArrowUpRight size={15} /></button>)}
        {records.map(visit => <button type="button" key={visit.id} onClick={() => { close(); setSelectedId(visit.id); }}><span>{visit.visitorName} · {visit.host}<small>{statusLabels[visit.status]} · {visit.purpose}</small></span><ArrowUpRight size={15} /></button>)}
        {!links.length && !records.length && <p className="command-note">No matches in available pages or loaded visits.</p>}
      </div>
      <p className="command-note">Search uses only records available on this page with your account permissions. Use the archive for older visits.</p>
      <button type="button" className="button secondary" onClick={close}>Close</button>
    </dialog>
    {selected && <VisitJourney visit={selected} demo={demo} admin={admin} onClose={() => setSelectedId(null)} />}
  </>;
}
