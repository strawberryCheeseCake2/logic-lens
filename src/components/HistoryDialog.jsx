import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

const root = '/api/sketch/history';

async function load(path, signal) {
  const response = await fetch(root + path, { signal });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not load AI history.');
  return result;
}

function timeLabel(date) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
}

export function HistoryDialog({ open, onClose, onRestore, pending }) {
  const dialog = useRef(null);
  const active = useRef(null);
  const [entries, setEntries] = useState([]);
  const [before, setBefore] = useState(null);
  const [readOnly, setReadOnly] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);

  async function run(task) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setError('');
    setWorking(true);
    try {
      await task(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setWorking(false);
      }
    }
  }

  function list(cursor = null) {
    return run(async (signal) => {
      const page = await load(cursor ? '?before=' + encodeURIComponent(cursor) : '', signal);
      if (signal.aborted) return;
      setEntries((previous) => cursor ? [...previous, ...page.entries] : page.entries);
      setBefore(page.before);
      setReadOnly(page.readOnly === true);
    });
  }

  useEffect(() => {
    if (!open) {
      if (dialog.current?.open) dialog.current.close();
      return;
    }
    dialog.current.showModal();
    setEntries([]);
    setBefore(null);
    list();
    return () => active.current?.abort();
  }, [open]);

  function restore(id, candidate) {
    return run(async (signal) => {
      const record = await load('/' + encodeURIComponent(id), signal);
      if (!signal.aborted) onRestore(record, candidate);
    });
  }

  return <dialog ref={dialog} className="history-dialog" aria-labelledby="history-title" onClose={onClose}>
    <div className="history-head">
      <div><h2 id="history-title">AI History</h2><p>{readOnly ? 'Reopen a sketch or change included in this deployment.' : 'Reopen a sketch or any suggested change.'}</p></div>
      <button type="button" className="icon-button" onClick={onClose} aria-label="Close AI history" autoFocus><Icon name="close" size={18} /></button>
    </div>
    <div className="history-body">
      {error && <p className="small-note" role="alert">{error}</p>}
      {working && <p role="status" className="history-note">Loading history…</p>}
      {!working && !error && !entries.length && <p className="history-note">{readOnly ? 'This deployment has no saved AI generations.' : 'AI generations will appear here after your first request.'}</p>}
      {pending && <p className="history-note">The current AI request is still running.</p>}
      {entries.map((entry) => <article className="history-entry" key={entry.id}>
        <div className="history-meta"><span>{entry.action === 'generate' ? 'Sketch' : entry.action === 'fix' ? 'Repair' : entry.action === 'lens' ? 'Lens' : entry.action === 'bake' ? 'Applied' : entry.action === 'ideas' ? 'Ideas' : 'Exploration'}</span><time dateTime={entry.createdAt}>{timeLabel(entry.createdAt)}</time></div>
        <h3>{entry.title}</h3>
        {entry.prompt && <p>{entry.prompt}</p>}
        <button className="button button-outline" type="button" disabled={working || !!pending} onClick={() => restore(entry.id)}>
          {entry.action === 'generate' ? 'Restore sketch' : entry.action === 'fix' ? 'Restore repair' : entry.action === 'lens' ? 'Restore lens' : entry.action === 'bake' ? 'Restore applied sketch' : entry.action === 'ideas' ? 'Restore ideas' : 'Restore exploration'}
        </button>
        {!!entry.candidates.length && <ul className="history-candidates">
          {entry.candidates.map((title, index) => <li key={index}>
            <button type="button" className="text-button" disabled={working || !!pending} onClick={() => restore(entry.id, index)}>
              <Icon name="chevron" size={14} /> {title}
            </button>
          </li>)}
        </ul>}
      </article>)}
      {before && <button type="button" className="button button-outline full-width" disabled={working} onClick={() => list(before)}>Load older entries</button>}
      {!entries.length && error && <button type="button" className="button button-outline" onClick={() => list()}>Retry</button>}
    </div>
  </dialog>;
}
