import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight, CalendarDays, CalendarPlus, CheckCircle2, ClipboardList, Clock3, DoorOpen, Download, Plus, Search,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { Feedback, PageHeader } from '../components/Common';
import { TrafficChart } from '../components/TrafficChart';
import { AnimatedNumber } from '../components/Motion';
import { JourneyProgress } from '../components/JourneyProgress';
import { VisitTable } from '../components/VisitTable';
import { AuthContext } from '../context/AuthContext';
import { VisitsContext } from '../context/VisitsContext';
import { visitErrorMessage } from '../lib/errors';
import { asDate, dayKey, formatStamp, nextVisitTime, parseVisitTime } from '../lib/time';
import { filterVisits, isUpcomingVisit, recentActivity } from '../lib/visitViews';
import { downloadVisitsCsv } from '../lib/csv';
import { createVisit, limits, statusLabels, visitMetrics } from '../services/visits';

function Metric({ icon: Icon, label, count, tone, detail }) {
  return <article className="metric-card">
    <div className={`metric-icon tone-${tone}`}><Icon size={20} aria-hidden="true" /></div>
    <p>{label}</p>
    <AnimatedNumber value={count} />
    <span>{detail}</span>
  </article>;
}

function NewVisitLink({ label = 'New visit request' }) {
  const { base } = useOutletContext();
  return <Link className="button primary" to={base + '/new'}><Plus size={18} aria-hidden="true" />{label}</Link>;
}

function RecordPanel({ title, description, children, next }) {
  return <section className="record-panel" aria-label={title}>
    <header className="record-header"><div><h2>{title}</h2><p>{description}</p></div>{next}</header>
    {children}
  </section>;
}

export function VisitorDashboard() {
  const { base, now } = useOutletContext();
  const { profile } = useContext(AuthContext);
  const { visits, loading, error } = useContext(VisitsContext);
  const counts = loading || error ? null : {
    total: visits.length,
    pending: visits.filter(visit => visit.status === 'pending').length,
    approved: visits.filter(visit => visit.status === 'approved').length,
    completed: visits.filter(visit => visit.status === 'checked_out').length,
  };
  const upcoming = visits.filter(visit => !visit.syncing && isUpcomingVisit(visit, now))
    .sort((a, b) => Number(b.status === 'checked_in') - Number(a.status === 'checked_in')
      || asDate(a.scheduledAt) - asDate(b.scheduledAt))[0];
  const name = profile.displayName?.trim().split(/\s+/)[0] || 'visitor';
  return <>
    <PageHeader eyebrow="VISITOR OVERVIEW" title={`Welcome, ${name}`} description="Plan a visit and see the latest updates to your requests." action={<NewVisitLink />} />
    <div className="metric-grid" aria-label="Visit summary">
      <Metric icon={ClipboardList} tone="blue" label="Total requests" count={counts?.total} detail="All your visit requests" />
      <Metric icon={Clock3} tone="amber" label="Pending" count={counts?.pending} detail="Awaiting a decision" />
      <Metric icon={CalendarDays} tone="violet" label="Approved" count={counts?.approved} detail="Ready for check-in" />
      <Metric icon={CheckCircle2} tone="green" label="Completed" count={counts?.completed} detail="Visits you checked out of" />
    </div>
    {upcoming && <section className="upcoming-visit" aria-label="Next visit">
      <div className="tile-icon"><CalendarDays size={22} aria-hidden /></div>
      <div><h2>{upcoming.status === 'checked_in' ? 'On site' : 'Next visit'} · {upcoming.host}</h2>
        <p>{formatStamp(upcoming.scheduledAt)} IST · {upcoming.status === 'approved' ? 'Show your visitor pass at reception.' :
          upcoming.status === 'checked_in' ? 'Check out at reception before leaving.' : 'Awaiting a decision from the visitor manager.'}</p></div>
      <Link className="text-button" to={base + '/history'}>Visit details <ArrowRight size={16} aria-hidden /></Link>
      <details className="upcoming-progress"><summary>Follow your visit journey</summary><JourneyProgress visit={upcoming} /></details>
    </section>}
    <RecordPanel title="Recent visits" description="Your latest visit requests and their current status."
      next={<Link className="text-button panel-link" to={base + '/history'}>View history <ArrowRight size={16} aria-hidden="true" /></Link>}>
      <VisitTable visits={visits.slice(0, 6)} emptyTitle="No visit requests yet" emptyText="Request a visit to see its progress here."
        emptyAction={<NewVisitLink label="Request a visit" />} allowActions={false} />
    </RecordPanel>
  </>;
}

export function VisitHistory() {
  const { visits } = useContext(VisitsContext);
  const { now, base } = useOutletContext();
  const [view, setView] = useState('all');
  const visible = visits.filter(visit => view === 'all' || (view === 'upcoming' ? isUpcomingVisit(visit, now) : !isUpcomingVisit(visit, now)));
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const [showConfirmation, setShowConfirmation] = useState(() => state?.submitted ?? '');
  const submitted = Boolean(state?.submitted);
  useEffect(() => {
    // Consume this navigation flag; browser history state otherwise survives reload.
    if (submitted) navigate({ pathname, search, hash }, { replace: true, state: null });
  }, [submitted, pathname, search, hash, navigate]);
  useEffect(() => {
    if (!showConfirmation) return;
    const timer = setTimeout(() => setShowConfirmation(false), 6000);
    return () => clearTimeout(timer);
  }, [showConfirmation]);
  return <>
    <PageHeader eyebrow="VISITOR WORKSPACE" title="My visits" description="Track your requests, open approved passes, and cancel pending visits."
      action={<NewVisitLink />} />
    {showConfirmation && <Feedback kind="success">{showConfirmation === 'existing' ? 'This request already exists in your visit history.' : 'Visit request submitted. Its progress will appear here.'}</Feedback>}
    <RecordPanel title="Visit history" description="Only you and authorized administrators can see these requests."
      next={<Link className="text-button panel-link" to={base + '/archive'}>Browse archive <ArrowRight size={16} aria-hidden="true" /></Link>}>
      <div className="view-options" role="group" aria-label="Visit period">
        {[['all', 'All visits'], ['upcoming', 'Upcoming & active'], ['previous', 'Previous visits']].map(([value, label]) => <button type="button" key={value} className={`button small ${view === value ? 'primary' : 'secondary'}`} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}
      </div>
      <VisitTable visits={visible} emptyTitle={view === 'all' ? 'No visit requests yet' : 'No visits in this view'} emptyText="New requests and completed visits will appear here."
        emptyAction={<NewVisitLink label="Request a visit" />} />
    </RecordPanel>
  </>;
}

export function NewVisit() {
  const { base, demo } = useOutletContext();
  const { user, profile } = useContext(AuthContext);
  const navigate = useNavigate();
  const [minimumTime, setMinimumTime] = useState(() => nextVisitTime());
  const timeEdited = useRef(false);
  const submissionInProgress = useRef(false);
  const [fields, setFields] = useState(() => ({
    visitorName: profile.displayName ?? '', contactNumber: '', organisation: '', host: '', purpose: '', scheduledAt: minimumTime, expectedMinutes: '30',
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let timer;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      const minimum = nextVisitTime(now);
      setMinimumTime(minimum);
      // Follow the clock until the visitor deliberately chooses a time.
      if (!timeEdited.current) setFields(previous => ({ ...previous, scheduledAt: minimum }));
      timer = setTimeout(refresh, 60_000 - now.getTime() % 60_000);
    }
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  function update(event) {
    const { name, value } = event.target;
    if (name === 'scheduledAt') timeEdited.current = true;
    setFields(previous => ({ ...previous, [name]: value }));
  }
  async function submit(event) {
    event.preventDefault();
    if (submissionInProgress.current) return;
    setError('');
    const scheduledAt = parseVisitTime(fields.scheduledAt);
    if (!fields.visitorName.trim() || !fields.host.trim() || !fields.purpose.trim()) {
      setError('Enter your name, host or department, and the purpose of your visit.');
      return;
    }
    if (!scheduledAt || scheduledAt.getTime() <= Date.now()) {
      setError('Choose a valid future date and time in Indian Standard Time (IST).');
      return;
    }
    if (!navigator.onLine) {
      setError('You’re offline. Reconnect before submitting your request.');
      return;
    }
    setBusy(true);
    submissionInProgress.current = true;
    try {
      const { reused } = await createVisit(user.uid, { ...fields, scheduledAt, expectedMinutes: Number(fields.expectedMinutes) }, demo);
      navigate(base + '/history', { replace: true, state: { submitted: reused ? 'existing' : 'new' } });
    } catch (failure) {
      setError(visitErrorMessage(failure));
    } finally {
      setBusy(false);
      submissionInProgress.current = false;
    }
  }
  return <>
    <PageHeader back={base} eyebrow="VISITOR WORKSPACE" title="New visit request" description="Tell the security team who you’re visiting and when you’d like to arrive." />
    <div className="request-layout">
      <section className="form-panel" aria-labelledby="request-details">
        <div className="record-header"><div><h2 id="request-details">Visit details</h2><p>Fields marked optional can be left blank.</p></div></div>
        <form onSubmit={submit} className="request-form">
          {error && <Feedback>{error}</Feedback>}
          <div className="form-grid">
            <label>Visitor name<input name="visitorName" autoComplete="name" value={fields.visitorName} maxLength={limits.visitorName} onChange={update} required /></label>
            <label>Contact number <span className="optional">(optional)</span><input name="contactNumber" type="tel" autoComplete="tel" value={fields.contactNumber} maxLength={limits.contactNumber} onChange={update} /></label>
            <label>Organisation <span className="optional">(optional)</span><input name="organisation" autoComplete="organization" value={fields.organisation} maxLength={limits.organisation} onChange={update} /></label>
            <label>Host or department<input name="host" value={fields.host} maxLength={limits.host} onChange={update} required /></label>
          </div>
          <label>Requested date and time<input name="scheduledAt" type="datetime-local" min={minimumTime} step={60} value={fields.scheduledAt} onFocus={() => setMinimumTime(nextVisitTime())} onChange={update} required aria-describedby="timezone-help" /></label>
          <p className="field-hint" id="timezone-help">Choose a future time in IST (Asia/Kolkata). Past dates and times are unavailable.</p>
          <label>Expected visit duration (minutes)<input name="expectedMinutes" type="number" min={limits.minimumDuration}
            max={limits.maximumDuration} step="1" value={fields.expectedMinutes} onChange={update} required /></label>
          <label>Purpose<textarea name="purpose" value={fields.purpose} maxLength={limits.purpose} onChange={update} required rows={4} /></label>
          <div className="form-actions"><Link className="button secondary" to={base}>Back</Link>
            <button type="submit" className="button primary" disabled={busy}>
              <CalendarPlus size={18} aria-hidden="true" /> {busy ? 'Submitting…' : 'Submit request'}
            </button>
          </div>
        </form>
      </section>
      <aside className="request-aside">
        <div className="tile-icon"><CalendarDays size={22} aria-hidden="true" /></div>
        <h2>What happens next?</h2>
        <ol>
          <li><strong>Submit your visit</strong><span>Your request starts as pending.</span></li>
          <li><strong>Wait for review</strong><span>Security will approve or reject the request.</span></li>
          <li><strong>Check My visits</strong><span>See the latest status and open your pass once approved.</span></li>
        </ol>
      </aside>
    </div>
  </>;
}

export function AdminDashboard() {
  const { visits, error, loading, fromCache } = useContext(VisitsContext);
  const reduced = useReducedMotion();
  const { now, base, demo } = useOutletContext();
  const counts = loading || error ? null : visitMetrics(visits, dayKey(now));
  const activity = recentActivity(visits);
  const pending = visits.filter(visit => visit.status === 'pending');
  const approved = visits.filter(visit => visit.status === 'approved' && !visit.syncing);
  const queuePath = base + (demo ? '/visits' : '/pending');
  return <>
    <PageHeader eyebrow="VISITOR MANAGER" title="Visitor operations" description="Review requests, monitor occupancy, and track arrivals and departures." action={
      <Link className="button primary" to={queuePath}><ClipboardList size={18} aria-hidden="true" />View pending requests</Link>
    } />
    <div className="metric-grid" aria-label="Visitor statistics">
      <Metric icon={CalendarDays} tone="blue" label="Requests today" count={counts?.requested} detail="Scheduled for today, IST" />
      <Metric icon={Clock3} tone="amber" label="Pending requests" count={counts?.pending} detail="Awaiting a decision, all dates" />
      <Metric icon={DoorOpen} tone="green" label="Currently inside" count={counts?.inside} detail="Checked in, all dates" />
      <Metric icon={CheckCircle2} tone="violet" label="Completed today" count={counts?.completed} detail="Checked out today, IST" />
    </div>
    <RecordPanel title="Pending requests" description="Incoming visits waiting for your decision."
      next={<Link className="text-button panel-link" to={queuePath}>View queue <ArrowRight size={16} aria-hidden="true" /></Link>}>
      <VisitTable visits={pending.slice(0, 8)} admin emptyTitle="No pending requests" emptyText="New visitor requests appear here." />
    </RecordPanel>
    {!loading && !error && !fromCache && approved.length > 0 && <section className="approved-lane" aria-label="Approved arrivals">
      <header><div><p className="eyebrow">THE NEXT WELCOME</p><h2>Approved visits <span>{approved.length}</span></h2></div><Link className="text-button" to={base + (demo ? '/visits' : '/approved')}>View approved<ArrowRight size={16} /></Link></header>
      <div>{approved.slice(0, 3).map(visit => <motion.article key={visit.id} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .24 }}>
        <CheckCircle2 size={20} aria-hidden /><div><strong>{visit.visitorName}</strong><p>{visit.host} · {formatStamp(visit.scheduledAt)} IST</p></div>
      </motion.article>)}</div>
    </section>}
    <p><Link className="text-button" to={base + '/insights'}>Operations insights <ArrowRight size={16} aria-hidden="true" /></Link></p>
    <div className="dashboard-secondary"><RecordPanel title="Visitor traffic" description="Arrivals and departures over the last seven days, including today (IST).">
      <TrafficChart now={now} />
    </RecordPanel>
    <RecordPanel title="Recent activity" description="The latest requests, decisions, arrivals and departures.">
      {loading ? <p className="activity-message" role="status">Loading activity…</p> : error ? <p className="activity-message">Activity is unavailable until records reconnect.</p> : activity.length ? <ol className="activity-list">
        {activity.map(event => <li key={event.id}><div><strong>{event.kind}</strong><p>{event.visitorName} · {event.host}</p></div><time dateTime={asDate(event.time).toISOString()}>{formatStamp(event.time)}</time></li>)}
      </ol> : <p className="activity-message">No activity yet. Submit a visit request to get started.</p>}
    </RecordPanel></div>
  </>;
}

const terminalStatuses = ['checked_out', 'rejected', 'cancelled', 'expired'];
const queues = {
  pending: { title: 'Pending visit requests', description: 'Accept or decline incoming visit requests.', empty: 'No pending requests' },
  approved: { title: 'Approved visits', description: 'Check visitors in when they arrive.', empty: 'No visitors awaiting check-in' },
  checked_in: { title: 'Visitors currently inside', description: 'Check visitors out when they leave.', empty: 'No visitors currently inside' },
  history: { title: 'Visit history', description: 'Find completed visits and other closed requests.', empty: 'No past visits' },
  all: { title: 'Visitor management', description: 'Search the complete visit record.', empty: 'No visit requests yet' },
};

export function ManageVisits({ queue = 'all' }) {
  const { base } = useOutletContext();
  const { visits, loading, error, fromCache } = useContext(VisitsContext);
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');
  const [textSearch, setTextSearch] = useState('');
  const search = params.get('reference') ?? textSearch;
  function setSearch(value) {
    setTextSearch(value);
    if (params.has('reference')) setParams({}, { replace: true });
  }
  const active = status || date || search.trim();
  const records = useMemo(() => queue === 'all' ? visits : visits.filter(visit =>
    queue === 'history' ? terminalStatuses.includes(visit.status) : visit.status === queue), [visits, queue]);
  const filtered = useMemo(() => filterVisits(records, status, date, search), [records, status, date, search]);
  const view = queues[queue];
  const showStatusFilter = queue === 'all' || queue === 'history';
  function clear() {
    setStatus('');
    setDate('');
    setSearch('');
  }
  return <>
    <PageHeader eyebrow="VISITOR MANAGER" title={view.title} description={view.description} action={<div className="action-buttons">
      {(queue === 'all' || queue === 'history') && <Link className="button secondary" to={base + '/archive'}>Browse archive</Link>}
      {queue === 'approved' && <Link className="button secondary" to={base + '/passes'}>Validate pass</Link>}
      <button type="button" className="button secondary" disabled={loading || Boolean(error) || fromCache || filtered.length === 0} onClick={() => downloadVisitsCsv(filtered.filter(visit => !visit.syncing), `accessflow-visits-${dayKey(new Date())}.csv`)}><Download size={17} aria-hidden />Export CSV</button>
    </div>} />
    <section className="record-panel" aria-label={view.title}>
      <div className={`filter-bar${showStatusFilter ? '' : ' queue-filters'}`}>
        <label className="search-field">Search visits
          <div className="input-with-icon"><Search size={18} aria-hidden="true" /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, host, purpose or pass reference" /></div>
        </label>
        {showStatusFilter && <label>Status<select value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {(queue === 'history' ? terminalStatuses : Object.keys(statusLabels)).map(value => <option value={value} key={value}>{statusLabels[value]}</option>)}
        </select></label>}
        <label>Scheduled date (IST)<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <button type="button" className="button secondary" onClick={clear} disabled={!active}>Clear filters</button>
      </div>
      {!loading && !error && <p className="record-count" role="status">{filtered.length} {filtered.length === 1 ? 'visit' : 'visits'}{active ? ` of ${records.length}` : ''}</p>}
      <VisitTable visits={filtered} admin allowActions={queue !== 'history'} emptyTitle={active ? 'No matching visits' : view.empty}
        emptyText={active ? 'Try a different search, status, or date.' : ''}
        emptyAction={active ? <button type="button" className="button secondary" onClick={clear}>Clear filters</button> : null} />
    </section>
  </>;
}
