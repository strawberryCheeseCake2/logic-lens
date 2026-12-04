import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

const clamp = (value) => Math.min(1, Math.max(0, value));
const fullCanvas = { x: 0, y: 0, width: 1, height: 1 };

function HandleOverlay({ bounds, handles, onMove }) {
  function move(event, handle) {
    const rectangle = event.currentTarget.parentElement.getBoundingClientRect();
    onMove(handle.id, {
      x: clamp((event.clientX - rectangle.left) / rectangle.width),
      y: clamp((event.clientY - rectangle.top) / rectangle.height),
    });
  }

  return <div className="code-handle-overlay" style={{
    left: bounds.x * 100 + '%', top: bounds.y * 100 + '%',
    width: bounds.width * 100 + '%', height: bounds.height * 100 + '%',
  }}>
    {handles.map((handle) => <button key={handle.id} className="code-handle" type="button" aria-label={handle.label} title={handle.label}
      style={{ left: handle.x * 100 + '%', top: handle.y * 100 + '%' }}
      onPointerDown={(event) => {
        if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event, handle);
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? .05 : .01;
        const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
        if (!delta) return;
        event.preventDefault();
        onMove(handle.id, { x: clamp(handle.x + delta[0]), y: clamp(handle.y + delta[1]) });
      }}>
      <span />
    </button>)}
  </div>;
}

export function handlePoints(handles = []) {
  return Object.fromEntries(handles.map(({ id, x, y }) => [id, { x, y }]));
}

export function GeneratedArtwork({ code, title, handles, playing, onMove, showHandles, inputReplay, onInputStroke, repair, captureRef }) {
  const frame = useRef(null);
  const capture = useRef(null);
  const values = useRef({ handles, playing, showHandles });
  const replay = useRef({ inputReplay, onInputStroke });
  const [document, setDocument] = useState('');
  const [error, setError] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [bounds, setBounds] = useState(fullCanvas);

  function send(type, value) {
    frame.current?.contentWindow?.postMessage({ role: 'logic-lens-editor', type, value }, '*');
  }

  useEffect(() => {
    function receive(event) {
      if (event.source !== frame.current?.contentWindow || event.data?.role !== 'logic-lens-frame') return;
      const { type, data } = event.data;
      if (type === 'error' && typeof data?.message === 'string') {
        const detail = {
          message: data.message.slice(0, 800),
          stack: typeof data.stack === 'string' ? data.stack.slice(0, 3500) : undefined,
          line: Number.isInteger(data.line) ? data.line : undefined,
          column: Number.isInteger(data.column) ? data.column : undefined,
        };
        setError((previous) => previous?.message === detail.message && previous?.line === detail.line ? previous : detail);
      }
      if (type === 'state' && data?.id === capture.current?.id) {
        capture.current.finish(typeof data.error === 'string'
          ? { error: data.error.slice(0, 300) } : { state: typeof data.state === 'string' ? data.state : null });
      }
      if (type === 'canvas' && data && ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(data[key]))) setBounds(data);
      if (type === 'input-stroke' && replay.current.inputReplay.mode === 'record' && data?.points?.length > 0) {
        replay.current.onInputStroke(data);
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);

  useEffect(() => {
    values.current = { handles, playing, showHandles };
    send('points', handlePoints(handles));
    send('playing', playing);
    send('overlay', showHandles);
  }, [handles, playing, showHandles]);

  // Asks the running sketch for what the artist set through its tools (see logicLens.capture in revise-code.md).
  useEffect(() => {
    if (!captureRef) return;
    captureRef.current = () => new Promise((resolve) => {
      capture.current?.finish({ error: 'A newer capture replaced this one.' });
      const id = Math.random().toString(36).slice(2);
      const timer = setTimeout(() => finish({ error: 'The sketch did not respond.' }), 1500);
      function finish(result) {
        clearTimeout(timer);
        if (capture.current?.id === id) capture.current = null;
        resolve(result);
      }
      capture.current = { id, finish };
      send('capture', id);
    });
    return () => {
      captureRef.current = null;
      capture.current?.finish({ error: 'The preview closed.' });
    };
  }, [captureRef]);

  useEffect(() => {
    replay.current = { inputReplay, onInputStroke };
  }, [inputReplay, onInputStroke]);

  useEffect(() => {
    send('input-replay', inputReplay);
  }, [inputReplay]);

  useEffect(() => {
    let stale = false;
    setError(null);
    setLoadError('');
    setBounds(fullCanvas);
    setDocument('');
    import('../runtime/sketch-frame.js').then(({ createSketchFrame }) => {
      if (!stale) setDocument(createSketchFrame(code, handlePoints(values.current.handles), values.current.playing, values.current.showHandles));
    }).catch(() => {
      if (!stale) setLoadError('Could not load the p5.js preview.');
    });
    return () => { stale = true; };
  }, [code]);

  return <>
    {document && <iframe className="generated-sketch" ref={frame} title={title + ' p5.js preview'}
      sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={document}
      onLoad={() => {
        send('points', handlePoints(values.current.handles));
        send('playing', values.current.playing);
        send('overlay', values.current.showHandles);
        send('input-replay', replay.current.inputReplay);
      }} />}
    {!document && !loadError && <p role="status" className="preview-message">Loading p5.js preview…</p>}
    {showHandles && handles?.length > 0 && <HandleOverlay bounds={bounds} handles={handles} onMove={onMove} />}
    {loadError && <p role="alert" className="preview-message preview-error">{loadError}</p>}
    {error && <div className="preview-message preview-error repair-panel">
      <p role="alert">{error.message}</p>
      <div className="repair-actions">
        <button type="button" className="canvas-icon copy-button" disabled={repair.disabled} onClick={() => repair.onFix(error)}>
          <Icon name="spark" size={15} /> {repair.pending ? 'Fixing…' : 'Fix with AI'}
        </button>
        {repair.pending && <button type="button" className="canvas-icon copy-button" onClick={repair.onCancel}>Cancel</button>}
      </div>
      {repair.error && <p role="alert">{repair.error}</p>}
    </div>}
  </>;
}
