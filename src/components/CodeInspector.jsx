import { Icon } from './Icon';

// Older history records have full proposals but no idea cards; show those proposals as cards.
function ideaCards(plan) {
  return plan.ideas ?? plan.proposals.map(({ title }) => ({ title, summary: '', thumbnail: '' }));
}

function IdeaThumbnail({ svg }) {
  if (!svg) return <span className="idea-thumb idea-thumb-empty"><Icon name="spark" size={18} /></span>;
  return <img className="idea-thumb" alt="" src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} />;
}

export function CodeInspector({ plan, proposalIndex, buildingIndex, onSelect, active, comparing, pending, onPreview, onCommit, onDiscard, handles,
  buildError, applyError, onCancel }) {
  const proposal = plan?.proposals[proposalIndex];
  const intro = plan?.analysis ?? (active ? 'Preview your edit before applying it.' : 'Describe a change to explore ideas for this sketch.');
  return <aside className="inspector" aria-label="Logic inspector">
    <div className="inspector-head">
      <div className="section-kicker"><Icon name="layers" size={16} /> LOGIC INSPECTOR</div>
      <h2>Sketch logic</h2>
      <p>{intro}</p>
    </div>
    {plan && <div className="idea-list" aria-label="Ideas to explore">
      {ideaCards(plan).map((card, index) => {
        const built = !!plan.proposals[index];
        const building = buildingIndex === index;
        const open = active && built && proposalIndex === index;
        const state = building ? 'Building…' : open ? 'Open' : built ? 'Ready' : null;
        return <div key={index} className={'idea-item' + (open ? ' active' : '')}>
          <button type="button" className={'idea-card' + (open ? ' active' : '') + (building ? ' building' : '')}
            aria-pressed={open} disabled={!!pending} onClick={() => onSelect(index)}>
            <IdeaThumbnail svg={card.thumbnail} />
            <span className="tool-text">
              <span className="tool-name">{card.title}</span>
              {card.summary && <span className="tool-summary">{card.summary}</span>}
            </span>
            {state && <span className="idea-state">{state}</span>}
          </button>
          {(card.inspect || card.tools?.length > 0) && <details className="idea-tools">
            <summary>{[card.inspect && 'Inspect', card.tools?.length && (card.tools.length === 1 ? '1 tool' : card.tools.length + ' tools')]
              .filter(Boolean).join(' + ')}</summary>
            <ol>
              {card.inspect && <li className="idea-inspect">
                <span className="idea-tool-name">{card.inspect.name} <span className="idea-tool-tag">Inspect</span></span>
                <span><b>Shows</b> {card.inspect.shows}</span>
              </li>}
              {card.tools?.map((tool, toolIndex) => <li key={toolIndex}>
                <span className="idea-tool-name">{tool.name}</span>
                <span><b>Gesture</b> {tool.gesture}</span>
                <span><b>Changes</b> {tool.effect}</span>
              </li>)}
            </ol>
          </details>}
        </div>;
      })}
    </div>}
    {plan && !proposal && buildingIndex == null && <p className="small-note">Pick an idea to build its tools on the sketch.</p>}
    {buildingIndex != null && <button type="button" className="text-button" onClick={onCancel}>Cancel build</button>}
    {buildError && <p className="small-note" role="alert">{buildError}</p>}
    {(proposal || active) && <section className="tool-detail code-proposal">
      <div className="tool-detail-heading">
        <span className="detail-style">{proposal ? 'AI suggestion' : 'Direct edit'}</span>
        <span className="detail-state">{comparing ? 'Original' : active ? 'Preview' : 'Candidate'}</span>
      </div>
      {proposal && <p>{proposal.explanation}</p>}
      {handles > 0 && <p className="gesture-tip"><Icon name="logo" size={16} /> Drag a handle directly on the sketch.</p>}
      <div className="inspector-actions">
        {active ? <>
          <button className="button button-lime full-width" disabled={!!pending} onClick={onCommit}>
            <Icon name="check" size={17} /> {pending === 'bake' ? 'Applying…' : 'Apply change'}</button>
          {pending === 'bake' ? <button className="text-button" onClick={onCancel}>Cancel apply</button>
            : <button className="text-button" disabled={!!pending} onClick={onDiscard}>Discard preview</button>}
        </> : <button className="button button-outline full-width" disabled={!!pending} onClick={onPreview}><Icon name="spark" size={16} /> Preview suggestion</button>}
      </div>
      {pending === 'bake' && <p className="small-note" role="status">Writing your tool edits into the sketch code.</p>}
      {applyError && <p className="small-note" role="alert">{applyError}</p>}
    </section>}
  </aside>;
}
