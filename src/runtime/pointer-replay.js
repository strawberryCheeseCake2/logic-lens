// This function runs inside the preview iframe and has no outer dependencies.
export function installPointerReplay(getCanvas, bridge, send, redraw) {
  let mode = 'idle';
  let strokes = [];
  let pointerId = null;
  let recording;
  let lastRelease;
  let replaying = false;
  let lastReplayPoint;
  let frame;
  let strokeIndex = 0;
  let pointIndex = 0;
  let nextStrokeAt;

  function sample(event) {
    const bounds = getCanvas()?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return null;
    const clamp = (value) => Math.max(0, Math.min(1, value));
    return {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height),
    };
  }

  function dispatch(kind, point) {
    const canvas = getCanvas();
    const bounds = canvas?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    if (typeof bridge.input?.replay === 'function') {
      bridge.input.replay(kind, point);
    } else {
      const eventKind = kind === 'hover' ? 'move' : kind;
      const options = {
        bubbles: true, cancelable: true, composed: true, view: window,
        button: eventKind === 'move' ? -1 : 0, buttons: kind === 'up' || kind === 'hover' ? 0 : 1,
        clientX: bounds.left + point.x * bounds.width,
        clientY: bounds.top + point.y * bounds.height,
      };
      if (kind === 'click') {
        canvas.dispatchEvent(new MouseEvent('click', { ...options, buttons: 0, detail: 1 }));
      } else {
        canvas.dispatchEvent(new PointerEvent('pointer' + eventKind, {
          ...options, pointerId: 1000, pointerType: 'mouse', isPrimary: true,
        }));
        canvas.dispatchEvent(new MouseEvent('mouse' + eventKind, options));
      }
    }
    redraw();
  }

  function releaseReplay() {
    if (!replaying) return;
    dispatch('up', lastReplayPoint);
    replaying = false;
  }

  function restart() {
    releaseReplay();
    strokeIndex = 0;
    pointIndex = 0;
    nextStrokeAt = undefined;
  }

  function tick(now) {
    frame = undefined;
    if (mode !== 'loop' || !strokes.length) return;
    frame = requestAnimationFrame(tick);
    if (pointerId !== null && !bridge.input?.replay) return;
    const stroke = strokes[strokeIndex];
    nextStrokeAt ??= now;
    if (now < nextStrokeAt) return;

    const elapsed = now - nextStrokeAt;
    while (pointIndex < stroke.points.length && stroke.points[pointIndex].time <= elapsed) {
      const point = stroke.points[pointIndex++];
      lastReplayPoint = point;
      dispatch(point.kind, point);
      replaying = point.kind === 'down' || point.kind === 'move';
    }

    if (pointIndex === stroke.points.length) {
      const nextIndex = (strokeIndex + 1) % strokes.length;
      const gap = nextIndex ? strokes[nextIndex].gap : 350;
      nextStrokeAt += stroke.points.at(-1).time + gap;
      strokeIndex = nextIndex;
      pointIndex = 0;
    }
  }

  function update({ mode: nextMode, strokes: nextStrokes } = {}) {
    if (mode === 'record' && nextMode !== 'record') finish();
    if (mode === nextMode && mode !== 'loop') return;
    if (nextMode === 'record' && mode !== 'record') lastRelease = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    restart();
    mode = nextMode;
    strokes = nextStrokes ?? [];
    frame = mode === 'loop' && strokes.length ? requestAnimationFrame(tick) : undefined;
  }

  function addPoint(kind, point) {
    const now = performance.now();
    recording ??= { started: now, gap: lastRelease === undefined ? 0 : now - lastRelease, points: [] };
    recording.points.push({ ...point, kind, time: now - recording.started });
  }

  function finish(point, allowClick = false) {
    pointerId = null;
    if (!recording) return;
    if (recording.points[0].kind === 'down') {
      const last = point ?? recording.points.at(-1);
      const start = recording.points[0];
      const click = allowClick && [...recording.points, last].every((sample) => Math.hypot(sample.x - start.x, sample.y - start.y) < .008);
      addPoint('up', { x: last.x, y: last.y });
      if (click) addPoint('click', { x: last.x, y: last.y });
    }
    send('input-stroke', { points: recording.points, gap: recording.gap });
    lastRelease = performance.now();
    recording = undefined;
  }

  window.addEventListener('pointerdown', (event) => {
    if (!event.isTrusted || event.button !== 0 || pointerId !== null) return;
    finish();
    pointerId = event.pointerId;
    if (replaying && !bridge.input?.replay) restart();
    if (mode !== 'record' || !getCanvas()?.contains(event.target)) return;
    const point = sample(event);
    if (!point || bridge.input?.accepts?.(point, 'down') === false) return;
    addPoint('down', point);
  }, true);

  window.addEventListener('pointermove', (event) => {
    if (!event.isTrusted || mode !== 'record') return;
    const point = sample(event);
    if (!point) return;
    if (pointerId !== null) {
      if (recording && event.pointerId === pointerId) addPoint('move', point);
      return;
    }
    if (event.pointerType === 'mouse' && getCanvas()?.contains(event.target)
        && bridge.input?.accepts?.(point, 'hover') !== false) addPoint('hover', point);
    else if (recording) finish();
  }, true);

  for (const event of ['pointerup', 'pointercancel', 'pointerout']) {
    window.addEventListener(event, (event) => {
      if (!event.isTrusted || (pointerId !== null && event.pointerId !== pointerId)) return;
      if (event.type !== 'pointerout' || !event.relatedTarget) finish(sample(event), event.type === 'pointerup');
    }, true);
  }
  window.addEventListener('blur', () => finish());
  return update;
}
