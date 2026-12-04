import p5Source from 'p5/lib/p5.min.js?raw';
import { installPointerReplay } from './pointer-replay';

const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'media-src data: blob:',
  'font-src data:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function bootstrap(settings, code, connectReplay) {
  let instance;
  let playing = settings.playing;
  let animationIntent = true;
  let canvas;
  let started = false;
  let p5Ready = false;
  let mutationObserver;
  const resizeObserver = new ResizeObserver(fitCanvas);
  const bridge = { points: settings.points, overlay: settings.overlay };
  Object.defineProperty(window, 'logicLens', { value: bridge });

  function send(type, data) {
    parent.postMessage({ role: 'logic-lens-frame', type, data }, '*');
  }

  const updateReplay = connectReplay(
    () => instance?.canvas ?? canvas ?? document.querySelector('canvas'),
    bridge, send, () => { if (instance && !instance.isLooping()) instance.redraw(); },
  );

  function fitCanvas() {
    const activeCanvas = instance?.canvas ?? document.querySelector('canvas');
    if (!activeCanvas) return;
    if (canvas !== activeCanvas) {
      if (canvas) resizeObserver.unobserve(canvas);
      canvas = activeCanvas;
      resizeObserver.observe(canvas);
      mutationObserver?.disconnect();
      mutationObserver = new MutationObserver(fitCanvas);
      mutationObserver.observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
    }
    const pixelDensity = instance?.pixelDensity() || 1;
    const width = instance?.width || canvas.width / pixelDensity;
    const height = instance?.height || canvas.height / pixelDensity;
    if (width <= 0 || height <= 0 || !innerWidth || !innerHeight) return;
    const scale = Math.min(innerWidth / width, innerHeight / height);
    canvas.style.setProperty('width', width * scale + 'px', 'important');
    canvas.style.setProperty('height', height * scale + 'px', 'important');
    const bounds = canvas.getBoundingClientRect();
    send('canvas', { x: bounds.x / innerWidth, y: bounds.y / innerHeight, width: bounds.width / innerWidth, height: bounds.height / innerHeight });
  }

  function startSketch() {
    if (started || !innerWidth || !innerHeight) return;
    started = true;

    const script = document.createElement('script');
    script.textContent = code + '\n//# sourceURL=logic-lens-sketch.js';
    document.body.append(script);

    if (p5Ready && !window.p5.instance && (typeof window.setup === 'function' || typeof window.draw === 'function')) {
      new window.p5();
    }
  }

  window.addEventListener('p5Ready', () => { p5Ready = true; }, { once: true });
  window.addEventListener('resize', (event) => {
    if (!innerWidth || !innerHeight) {
      event.stopImmediatePropagation();
      return;
    }
    startSketch();
    fitCanvas();
  }, { capture: true });
  window.addEventListener('error', (event) => send('error', {
    message: String(event.message || 'The sketch could not run.'),
    stack: event.error?.stack,
    line: event.filename?.endsWith('logic-lens-sketch.js') ? event.lineno : undefined,
    column: event.filename?.endsWith('logic-lens-sketch.js') ? event.colno : undefined,
  }));
  window.addEventListener('unhandledrejection', (event) => send('error', {
    message: String(event.reason?.message || event.reason || 'The sketch could not run.'),
    stack: event.reason?.stack,
  }));

  window.p5.prototype.registerMethod('afterSetup', function () {
    instance = this;
    animationIntent = this.isLooping();
    if (!playing) this.noLoop();
    fitCanvas();
  });

  window.addEventListener('message', (event) => {
    if (event.source !== parent || event.data?.role !== 'logic-lens-editor') return;
    const { type, value } = event.data;
    if (type === 'input-replay') updateReplay(value);
    if (type === 'capture') {
      let reply;
      try {
        const snapshot = typeof bridge.capture === 'function' ? bridge.capture() : undefined;
        reply = { id: value, state: snapshot === undefined ? null : JSON.stringify(snapshot) ?? null };
      } catch (error) {
        reply = { id: value, error: String(error?.message || error) };
      }
      send('state', reply);
    }
    if (type === 'points') {
      bridge.points = value;
      if (instance && !instance.isLooping()) instance.redraw();
    }
    if (type === 'overlay' && bridge.overlay !== value) {
      bridge.overlay = value;
      window.dispatchEvent(new Event('logiclens:overlay'));
      if (instance && !instance.isLooping()) instance.redraw();
    }
    if (type === 'playing' && playing !== value) {
      playing = value;
      if (!instance) return;
      if (playing && animationIntent) instance.loop();
      if (!playing) {
        animationIntent = instance.isLooping();
        instance.noLoop();
      }
    }
  });

  startSketch();
}

function scriptSafe(source) {
  return source.replace(/<\/script/gi, '<\\/script');
}

export function createSketchFrame(code, points, playing, overlay) {
  const settings = JSON.stringify({ points, playing, overlay }).replace(/</g, '\\u003c');
  const encodedCode = JSON.stringify(code).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy}">
    <style>
      html,body{width:100%;height:100%;margin:0;overflow:hidden;background:#0d0c13;color:#fff}
      body,main{display:grid;place-items:center}
      canvas{display:block;touch-action:none}
    </style>
    <script>${scriptSafe(p5Source)}</script>
    </head><body>
    <script>
      (${bootstrap.toString()})(${settings}, ${encodedCode}, ${installPointerReplay.toString()});
    </script>
    </body></html>`;
}
