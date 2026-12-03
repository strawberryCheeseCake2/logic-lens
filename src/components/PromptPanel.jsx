import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { openRevisionExamples, revisionExamples } from '../prompts/demo';

function ReferenceSketch({ strokes, onChange }) {
  const svg = useRef(null);
  const active = useRef(null);

  function point(event) {
    const bounds = svg.current.getBoundingClientRect();
    const clamp = (value) => Math.max(0, Math.min(1, value));
    return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
  }

  return <div className="reference-sketch">
    <svg ref={svg} viewBox="0 0 260 100" preserveAspectRatio="none" aria-label="Reference sketch drawing area"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        active.current = [point(event)];
        onChange([...strokes, active.current]);
      }}
      onPointerMove={(event) => {
        if (!active.current) return;
        active.current = [...active.current, point(event)];
        onChange([...strokes.slice(0, -1), active.current]);
      }}
      onLostPointerCapture={() => { active.current = null; }}>
      {strokes.map((stroke, index) => <polyline key={index} points={[...stroke, ...stroke.slice(-1)].map(({ x, y }) => `${x * 260},${y * 100}`).join(' ')} />)}
    </svg>
    {!strokes.length && <span>Draw a reference</span>}
    {!!strokes.length && <button className="text-button" onClick={() => onChange([])}>Clear sketch</button>}
  </div>;
}

export function PromptPanel({ prompt, setPrompt, request, setRequest, onGenerate, onDebug, debugging, generated, pending, error, onCancel }) {
  const [sketchOpen, setSketchOpen] = useState(false);
  const [strokes, setStrokes] = useState([]);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState('');
  const [exampleIndex, setExampleIndex] = useState(0);
  const input = useRef(null);

  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  function attach(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setImageError('Choose a PNG, JPEG, or WebP up to 5 MB.');
      return;
    }
    setImageError('');
    setImage({ file, url: URL.createObjectURL(file) });
  }

  return <aside id="sketch-prompts" className="prompt-panel" aria-label="Sketch prompts">
    <div className="prompt-block">
      <div className="section-kicker"><Icon name="spark" size={15} /> CREATE</div>
      <h2>Generate a sketch</h2>
      <label className="sr-only" htmlFor="generation-prompt">Generation prompt</label>
      <div className="prompt-box">
        <textarea id="generation-prompt" value={prompt} maxLength={6000} onChange={(event) => setPrompt(event.target.value)} placeholder="Describe what you want to make…" />
        <div className="attachment-buttons">
          <button className={sketchOpen ? 'attachment selected' : 'attachment'} aria-pressed={sketchOpen} onClick={() => setSketchOpen(!sketchOpen)}><Icon name="pencil" size={15} /> Sketch{strokes.length > 0 && <span className="attachment-dot" />}</button>
          <button className="attachment" onClick={() => input.current.click()}><Icon name="image" size={16} /> Image</button>
          <input type="file" accept="image/png,image/jpeg,image/webp" ref={input} onChange={attach} hidden />
        </div>
      </div>
      {sketchOpen && <ReferenceSketch strokes={strokes} onChange={setStrokes} />}
      {imageError && <p className="small-note" role="alert">{imageError}</p>}
      {image && <div className="image-reference"><img src={image.url} alt="" /><span title={image.file.name}>{image.file.name}</span><button className="icon-button" onClick={() => setImage(null)} aria-label="Remove reference image"><Icon name="close" size={15} /></button></div>}
      <button className="button button-dark full-width" disabled={!!pending || (!prompt.trim() && !strokes.length && !image)} onClick={() => onGenerate(strokes, image?.file)}><Icon name="spark" size={17} /> {pending === 'generate' ? 'Generating…' : 'Generate sketch'}</button>
      {pending === 'generate' && <button type="button" className="text-button" onClick={onCancel}>Cancel request</button>}
      {error?.action === 'generate' && <p className="small-note" role="alert">{error.message}</p>}
      <p className="input-note">Generation sends your prompt and references to OpenAI.</p>
    </div>

    <div className="prompt-block revision-block">
      <div className="section-kicker"><Icon name="logo" size={15} /> REVISE</div>
      <h2>Explore a change</h2>
      <label className="sr-only" htmlFor="revision-prompt">Revision prompt</label>
      <div className="prompt-box revision-box">
        <textarea id="revision-prompt" value={request} maxLength={6000} onChange={(event) => setRequest(event.target.value)} placeholder="What should change in the sketch?" />
      </div>
      <button className="button button-lime full-width" disabled={!!pending || !request.trim()} onClick={onDebug}><Icon name="logo" size={17} /> {pending === 'revise' ? 'Exploring…' : debugging ? 'Explore logic' : 'Enter debug mode'}</button>
      {pending === 'revise' && <button type="button" className="text-button" onClick={onCancel}>Cancel request</button>}
      {error?.action === 'revise' && <p className="small-note" role="alert">{error.message}</p>}
      <button className="text-button example-button" onClick={() => {
        const examples = generated ? openRevisionExamples : revisionExamples;
        const next = (exampleIndex + 1) % examples.length;
        setExampleIndex(next);
        setRequest(examples[next]);
      }}>Try another example <Icon name="chevron" size={13} /></button>
    </div>

    <div className="panel-footer"><span className="local-indicator" /> OpenAI-powered <span className="mobile-return"><a href="#artwork-stage">Back to artwork</a></span></div>
  </aside>;
}
