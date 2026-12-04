import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon } from './components/Icon';
import { HistoryDialog } from './components/HistoryDialog';
import { Inspector } from './components/Inspector';
import { PromptPanel } from './components/PromptPanel';
import { CodeInspector } from './components/CodeInspector';
import { Stage, exportSketchCode } from './components/Stage';
import { defaults } from './logic/field';
import { createP5Source, makeCandidate, tools } from './logic/workspace';
import { bakeSketch, buildIdea, exploreIdeas, fixSketch, generateSketch } from './logic/assistant';
import { initialRequest } from './prompts/demo';
import './styles.css';

function editableSource({ code, handles = [] }) {
  return { code, handles };
}

function App() {
  const [prompt, setPrompt] = useState('');
  const [request, setRequest] = useState(initialRequest);
  const [custom, setCustom] = useState(null);
  const [codePlan, setCodePlan] = useState(null);
  const [proposalIndex, setProposalIndex] = useState(0);
  const [codeDraft, setCodeDraft] = useState(null);
  const [codeHistory, setCodeHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [title, setTitle] = useState('Violet Drift');
  const [pending, setPending] = useState(null);
  const assistantRequest = useRef(null);
  const captureRef = useRef(null);
  const [error, setError] = useState(null);
  const [committed, setCommitted] = useState(defaults);
  const [toolId, setToolId] = useState(defaults.mode);
  const [drafts, setDrafts] = useState({});
  const [history, setHistory] = useState([]);
  const [debugging, setDebugging] = useState(true);
  const [overlayOn, setOverlayOn] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [view, setView] = useState('art');
  const [playing, setPlaying] = useState(false);
  const [inputSession, setInputSession] = useState(0);
  const [time, setTime] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [buildingIndex, setBuildingIndex] = useState(null);
  const tool = tools.find(({ id }) => id === toolId);
  const draft = drafts[toolId];
  const toolRule = draft ?? makeCandidate(committed, toolId);
  const displayedRule = comparing ? committed : draft ?? committed;
  const displayedCode = comparing ? custom : codeDraft ?? custom;
  const hasChange = custom ? !!codeDraft : !!draft;

  useEffect(() => {
    if (!playing || custom) return;
    let previous = performance.now();
    const clock = window.setInterval(() => {
      const current = performance.now();
      const elapsed = Math.min(100, current - previous);
      previous = current;
      setTime((value) => value + elapsed * .001);
    }, 65);
    return () => window.clearInterval(clock);
  }, [playing, custom]);

  function selectTool(id) {
    setToolId(id);
    setOverlayOn(true);
    setComparing(false);
    setView('art');
  }

  function resetExploration() {
    setDrafts({});
    setComparing(false);
  }

  async function runAssistant(action, load, useResult) {
    if (assistantRequest.current) return;
    const controller = new AbortController();
    assistantRequest.current = controller;
    setPending(action);
    setError(null);
    setAnnouncement({
      generate: 'Generating sketch.', ideas: 'Finding ideas to explore.', revise: 'Building the selected idea.',
      fix: 'Fixing the preview error.', bake: 'Applying your change to the sketch.',
    }[action]);
    try {
      const result = await load(controller.signal);
      if (!controller.signal.aborted) useResult(result);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError({ action, message: cause.message });
        setAnnouncement('');
      }
    } finally {
      assistantRequest.current = null;
      setPending(null);
    }
  }

  function cancelAssistant() {
    assistantRequest.current?.abort();
    setAnnouncement('AI request canceled.');
  }

  function generate(strokes, image) {
    return runAssistant('generate', (signal) => generateSketch(prompt, strokes, image, signal), (result) => {
      setTitle(result.title);
      setInputSession((session) => session + 1);
      setCustom(editableSource(result));
      setCodePlan(null);
      setCodeDraft(null);
      setCodeHistory([]);
      setHistory([]);
      setRequest('');
      resetExploration();
      setDebugging(false);
      setPlaying(true);
      setTime(0);
      selectTool(committed.mode);
      setAnnouncement('AI sketch generated.');
    });
  }

  function revealArtwork() {
    setView('art');
    if (window.matchMedia('(max-width: 560px)').matches) {
      requestAnimationFrame(() => document.getElementById('artwork-stage')?.scrollIntoView());
    }
  }

  function revealProposal(proposal, index) {
    setProposalIndex(index);
    setCodeDraft(editableSource(proposal));
    setComparing(false);
    setOverlayOn(true);
    revealArtwork();
  }

  // Exploring is two steps: idea cards first, then the full program only for the card the artist picks.
  function beginDebug() {
    const baseSketch = custom ?? { code: createP5Source(committed, title), handles: [] };
    const asked = request;
    return runAssistant('ideas', (signal) => exploreIdeas(asked, exportSketchCode(baseSketch), { ...baseSketch, title }, signal), (result) => {
      setCustom(baseSketch);
      setCodePlan({ request: asked, analysis: result.analysis, ideas: result.ideas, proposals: [] });
      setProposalIndex(0);
      setCodeDraft(null);
      setComparing(false);
      setDebugging(true);
      setAnnouncement(result.ideas.length + ' ideas ready. Pick one to build its tools.');
    });
  }

  async function buildProposal(index) {
    const plan = codePlan;
    setBuildingIndex(index);
    try {
      await runAssistant('revise', (signal) => buildIdea(plan.request, exportSketchCode(custom), { ...custom, title }, plan, index, signal), ({ proposals: [built] }) => {
        setCodePlan((current) => {
          if (current !== plan) return current;
          const proposals = [...current.proposals];
          proposals[index] = built;
          return { ...current, proposals };
        });
        setDebugging(true);
        revealProposal(built, index);
        setAnnouncement(built.title + ' is ready. Its tools are on the sketch.');
      });
    } finally {
      setBuildingIndex(null);
    }
  }

  function repairCode(diagnostics) {
    if (!displayedCode) return;
    const failed = { ...displayedCode, title, debugging };
    return runAssistant('fix', (signal) => fixSketch(failed, diagnostics, signal), ({ proposals: [repair] }) => {
      if (repair.code.trim() === failed.code.trim()) throw new Error('AI returned the same code. Try Fix with AI again.');
      const proposals = [...(codePlan?.proposals ?? [])];
      const ideas = codePlan?.ideas;
      const index = codeDraft && !comparing && proposals[proposalIndex] ? proposalIndex : Math.max(proposals.length, ideas?.length ?? 0);
      proposals[index] = proposals[index] ? { ...repair, title: proposals[index].title } : repair;
      setCodePlan({
        ...codePlan, proposals,
        ...(ideas && !ideas[index] && { ideas: [...ideas, { title: repair.title, summary: repair.explanation, thumbnail: '' }] }),
      });
      revealProposal(proposals[index], index);
      setAnnouncement('AI repair ready to preview.');
    });
  }

  function selectProposal(index) {
    if (pending || !codePlan) return;
    if (index === proposalIndex && codeDraft) {
      if (comparing) {
        setComparing(false);
        setOverlayOn(true);
        revealArtwork();
      }
      return;
    }
    const proposal = codePlan.proposals[index];
    if (!proposal) {
      if (codePlan.ideas?.[index]) buildProposal(index);
      return;
    }
    revealProposal(proposal, index);
    setAnnouncement('Showing the AI suggestion.');
  }

  function previewCode() {
    selectProposal(proposalIndex);
  }

  function moveCodeHandle(id, point) {
    if (pending || comparing || !displayedCode) return;
    setCodeDraft((previous) => {
      const current = previous ?? custom;
      const handles = current.handles.map((handle) => handle.id === id ? { ...handle, ...point } : handle);
      return { ...current, handles };
    });
  }

  // Apply bakes what the artist did with the tools into a plain sketch: the frame reports its
  // tool state, and the AI rewrites the exploration program with those values as code.
  function applyCode() {
    if (!codeDraft || pending) return;
    const draft = codeDraft;
    const base = custom;
    const proposal = codePlan?.proposals[proposalIndex];
    let missed;
    return runAssistant('bake', async (signal) => {
      // While comparing, the frame runs the original sketch, so its state is not the draft's.
      const captured = comparing || !captureRef.current ? { state: null } : await captureRef.current();
      missed = !!captured.error;
      return bakeSketch(exportSketchCode(draft), captured.state ?? null,
        { title: proposal?.title, explanation: proposal?.explanation }, { ...draft, title }, signal);
    }, ({ proposals: [baked] }) => {
      setCodeHistory((previous) => [...previous, base]);
      setCustom(editableSource(baked));
      setCodePlan(null);
      setCodeDraft(null);
      setComparing(false);
      setAnnouncement(missed ? 'Change applied, but the tool state could not be read, so current values were used.' : 'Change applied to the sketch.');
    });
  }

  function discardCode() {
    setCodeDraft(null);
    setComparing(false);
    setAnnouncement('Preview discarded.');
  }

  function undoCode() {
    const previous = codeHistory.at(-1);
    if (!previous || pending) return;
    setCustom(previous);
    setCodeHistory(codeHistory.slice(0, -1));
    setCodePlan(null);
    discardCode();
    setAnnouncement('Previous sketch restored.');
  }

  function updateDraft(rule) {
    if (pending) return;
    setDrafts((previous) => ({ ...previous, [toolId]: rule }));
  }

  function commit() {
    if (!draft || pending) return;
    setHistory((previous) => [...previous, committed]);
    setCommitted(draft);
    resetExploration();
    setAnnouncement(tool.name + ' applied.');
  }

  function discard() {
    setDrafts((previous) => {
      const next = { ...previous };
      delete next[toolId];
      return next;
    });
    setComparing(false);
    setAnnouncement('Preview discarded.');
  }

  function undo() {
    const previous = history.at(-1);
    if (!previous || pending) return;
    setCommitted(previous);
    setHistory(history.slice(0, -1));
    resetExploration();
    selectTool(previous.mode);
    setAnnouncement('Previous rule restored.');
  }

  function restoreGeneration(record, candidate) {
    if (pending) return;
    if (record.action === 'bake') {
      restoreBaked(record);
      return;
    }
    const exploration = record.action !== 'generate';
    const restored = exploration ? record.sketch : record.result;
    let plan = null;
    let index = 0;
    if (record.action === 'ideas') plan = { request: record.prompt, ...record.result, proposals: [] };
    else if (record.plan) {
      // A built idea: put its program back under its card among the other (unbuilt) ideas.
      index = record.idea.index;
      const proposals = [];
      proposals[index] = record.result.proposals[0];
      plan = { request: record.prompt, ...record.plan, proposals };
    } else if (exploration) {
      // Older records (and repairs) carry every proposal's program.
      plan = record.result;
      index = candidate ?? 0;
    }
    const proposal = plan?.proposals[index];
    setTitle(restored.title);
    setInputSession((session) => session + 1);
    setCustom(editableSource(restored));
    setCodePlan(plan);
    setProposalIndex(proposal ? index : 0);
    setCodeDraft(proposal ? editableSource(proposal) : null);
    setCodeHistory([]);
    setHistory([]);
    resetExploration();
    setDebugging(record.action === 'fix' ? !!restored.debugging : exploration);
    setOverlayOn(true);
    setPlaying(true);
    setTime(0);
    revealArtwork();
    setError(null);
    if (record.action === 'revise' || record.action === 'ideas') setRequest(record.prompt);
    else if (!exploration) {
      setPrompt(record.prompt);
      setRequest('');
    }
    setHistoryOpen(false);
    setAnnouncement(record.action === 'ideas' ? 'Idea cards restored.' : exploration ? 'AI exploration and its overlay restored.' : 'AI sketch restored.');
  }

  function restoreBaked(record) {
    setTitle(record.sketch.title);
    setInputSession((session) => session + 1);
    setCustom(editableSource(record.result.proposals[0]));
    setCodePlan(null);
    setProposalIndex(0);
    setCodeDraft(null);
    setCodeHistory([editableSource(record.sketch)]);
    setHistory([]);
    resetExploration();
    setDebugging(false);
    setOverlayOn(true);
    setPlaying(true);
    setTime(0);
    revealArtwork();
    setError(null);
    setHistoryOpen(false);
    setAnnouncement('Applied sketch restored.');
  }

  return <div className="app-shell">
    <header className="app-header">
      <div className="brand"><div className="brand-icon"><Icon name="logo" size={23} /></div><span>Logic Lens<span className="brand-period">.</span></span></div>
      <div className="header-context">Generative sketch editor</div>
      <div className="header-actions">
      <a className="mobile-prompts" href="#sketch-prompts">Prompts</a>
      <button type="button" className="toolbar-button history-toggle" aria-label="AI History" title="AI History" onClick={() => setHistoryOpen(true)}><Icon name="history" size={17} /><span>AI History</span></button>
      <div className={debugging ? 'mode-badge debug' : 'mode-badge'}><span /> {debugging ? 'Debug mode' : 'Sketch mode'}</div>
      </div>
    </header>
    <div className="workspace">
      <PromptPanel prompt={prompt} setPrompt={setPrompt} request={request} setRequest={setRequest} onGenerate={generate} onDebug={beginDebug} debugging={debugging} generated={!!custom} pending={pending} error={error} onCancel={cancelAssistant} />
      <Stage key={inputSession} title={title} custom={displayedCode} captureRef={captureRef}
        repair={{ onFix: repairCode, onCancel: cancelAssistant, pending: pending === 'fix', disabled: !!pending, error: error?.action === 'fix' ? error.message : null }}
        onMove={moveCodeHandle} view={view} setView={setView} rule={displayedRule} committed={committed} toolRule={toolRule} time={time} playing={playing} onStartAnimation={() => setPlaying(true)} onPlayback={() => { setPlaying(!playing); if (!playing) setComparing(false); }} debugging={debugging} candidate={custom ? !!codeDraft : toolId !== committed.mode} hasChange={hasChange} comparing={comparing} onCompare={() => { setPlaying(false); setComparing(!comparing); }} overlayOn={overlayOn} onOverlay={() => { setOverlayOn(!overlayOn); setComparing(false); }} canUndo={!pending && (custom ? codeHistory.length : history.length) > 0} onUndo={custom ? undoCode : undo} onChange={updateDraft} />
      {custom ? <CodeInspector plan={codePlan} proposalIndex={proposalIndex} buildingIndex={buildingIndex} onSelect={selectProposal} active={!!codeDraft} comparing={comparing} pending={pending}
        onPreview={previewCode} onCommit={applyCode} onDiscard={discardCode} handles={displayedCode?.handles.length ?? 0}
        buildError={error?.action === 'revise' ? error.message : null} applyError={error?.action === 'bake' ? error.message : null} onCancel={cancelAssistant} />
        : <Inspector debugging={debugging} tool={tool} committed={committed} hasChange={!!draft} comparing={comparing} onSelect={selectTool} onCommit={commit} onDiscard={discard} pending={pending} />}
    </div>
    <HistoryDialog open={historyOpen} onClose={() => setHistoryOpen(false)} onRestore={restoreGeneration} pending={pending} />
    <div className="sr-only" aria-live="polite">{announcement}</div>
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
