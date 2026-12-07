import { readFile } from 'node:fs/promises';
import { ideas, label, schemas, validateResult } from './sketch-contract.js';
import { listGenerations, readGeneration, saveGeneration } from './sketch-history.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const maxBytes = 7_250_000;
const routes = new Map([
  ['/api/sketch/generate', 'generate'],
  ['/api/sketch/ideas', 'ideas'],
  ['/api/sketch/revise', 'revise'],
  ['/api/sketch/fix', 'fix'],
  ['/api/sketch/bake', 'bake'],
]);
// Exploration steps share the design guide, then add their own output contract.
const prompts = {
  generate: ['generate.md'], fix: ['fix-code.md'], bake: ['bake.md'],
  ideas: ['modify.md', 'ideas.md'], revise: ['modify.md', 'revise-code.md'],
};
const maxStateLength = 300_000;
const historyPath = '/api/sketch/history';
const imagePattern = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req, hosted) {
  const length = Number(req.headers['content-length']);
  if (length > maxBytes) throw new RequestError(413, 'The reference image is too large.');
  // Vercel's Node.js request helper can consume the stream before the handler runs.
  if (hosted && 'body' in req) {
    try {
      return req.body;
    } catch {
      throw new RequestError(400, 'The sketch request is invalid.');
    }
  }
  const body = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new RequestError(413, 'The reference image is too large.');
    body.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(body).toString('utf8'));
  } catch {
    throw new RequestError(400, 'The sketch request is invalid.');
  }
}

function validSketch(sketch) {
  return typeof sketch?.title === 'string' && typeof sketch.code === 'string' && !!sketch.code.trim() && Array.isArray(sketch.handles);
}

function prepareInput(action, body) {
  if (action === 'bake') {
    const { code, sketch, state = null, change } = body ?? {};
    if (typeof code !== 'string' || !code.trim() || !validSketch(sketch) || (state !== null && typeof state !== 'string')) {
      throw new RequestError(400, 'Include the explored p5.js source and its captured state.');
    }
    if (state?.length > maxStateLength) throw new RequestError(413, 'The tool state is too large to apply. Simplify your edits and try again.');
    let snapshot = null;
    try {
      if (state !== null) snapshot = JSON.parse(state);
    } catch {
      throw new RequestError(400, 'The captured sketch state is invalid.');
    }
    const text = (value, length) => typeof value === 'string' ? value.trim().slice(0, length) : '';
    body.change = { title: text(change?.title, 72) || 'Applied change', explanation: text(change?.explanation, 450) };
    body.sketch = { title: sketch.title, code: sketch.code, handles: sketch.handles };
    return [{ type: 'input_text', text: JSON.stringify({ change: body.change, state: snapshot, code }) }];
  }
  if (action === 'fix') {
    const { sketch, error } = body ?? {};
    if (typeof sketch?.title !== 'string' || typeof sketch.code !== 'string' || !sketch.code.trim()
        || !Array.isArray(sketch.handles) || typeof error?.message !== 'string' || !error.message.trim()) {
      throw new RequestError(400, 'Include the sketch source and the preview error.');
    }
    const diagnostics = {
      message: error.message.slice(0, 800),
      stack: typeof error.stack === 'string' ? error.stack.slice(0, 3500) : undefined,
      line: Number.isInteger(error.line) ? error.line : undefined,
      column: Number.isInteger(error.column) ? error.column : undefined,
    };
    return [{ type: 'input_text', text: JSON.stringify({ sketch, error: diagnostics }) }];
  }
  if (!body || typeof body.prompt !== 'string' || body.prompt.length > 6000) {
    throw new RequestError(400, 'Enter a prompt of 6,000 characters or fewer.');
  }
  const prompt = body.prompt.trim();
  if (action === 'ideas' || action === 'revise') {
    if (!prompt || typeof body.code !== 'string' || !body.code.trim() || !validSketch(body.sketch)) {
      throw new RequestError(400, 'Include a revision request and the current p5.js source.');
    }
    body.sketch = { title: body.sketch.title, code: body.sketch.code, handles: body.sketch.handles };
    if (action === 'ideas') return [{ type: 'input_text', text: JSON.stringify({ request: prompt, code: body.code }) }];
    const cards = ideas(body.ideas);
    const index = body.idea;
    if (!Number.isInteger(index) || !cards[index]) throw new RequestError(400, 'Choose one of the explored ideas.');
    const analysis = typeof body.analysis === 'string' ? body.analysis.trim().slice(0, 600) : '';
    body.plan = { analysis: analysis || label(prompt, 600), ideas: cards };
    body.idea = { index, ...cards[index] };
    const { title, summary, inspect, tools } = cards[index];
    return [{ type: 'input_text', text: JSON.stringify({
      request: prompt, analysis, idea: { title, summary, inspect, tools },
      otherIdeas: cards.filter((_, other) => other !== index).map((card) => card.title),
      code: body.code,
    }) }];
  }
  const { image, strokes = [] } = body;
  const validPoint = (point) => point && ['x', 'y'].every((key) => Number.isFinite(point[key]) && point[key] >= 0 && point[key] <= 1);
  if (!Array.isArray(strokes) || strokes.length > 48 || strokes.some((stroke) => !Array.isArray(stroke) || stroke.length > 80 || !stroke.every(validPoint))) {
    throw new RequestError(400, 'The reference sketch is invalid.');
  }
  if (image && (typeof image !== 'string' || image.length > 7_000_000 || !imagePattern.test(image))) {
    throw new RequestError(400, 'Attach a PNG, JPEG, or WebP image up to 5 MB.');
  }
  if (!prompt && !strokes.length && !image) throw new RequestError(400, 'Include a prompt or reference.');
  const input = [{ type: 'input_text', text: JSON.stringify({ prompt, normalizedStrokes: strokes }) }];
  if (image) input.push({ type: 'input_image', image_url: image, detail: 'low' });
  return input;
}

function upstreamError(status) {
  if (status === 401 || status === 403) return new RequestError(502, 'OpenAI rejected the API key or project access.');
  if (status === 429) return new RequestError(429, 'OpenAI rate limit or quota reached. Check your API plan or try again.');
  if (status === 404) return new RequestError(502, 'The configured OpenAI model is unavailable to this project.');
  if (status === 400) return new RequestError(502, 'OpenAI rejected this request. Check that the configured model supports structured output and images.');
  return new RequestError(502, 'OpenAI could not complete this request. Try again.');
}

async function readOpenAIStream(body, onActivity) {
  if (!body) throw new RequestError(502, 'OpenAI did not return a sketch.');
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    if (chunk.length) onActivity();
    buffer += decoder.decode(chunk, { stream: true });
    let separator = buffer.match(/\r?\n\r?\n/);
    while (separator) {
      const block = buffer.slice(0, separator.index);
      buffer = buffer.slice(separator.index + separator[0].length);
      const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
      if (data && data !== '[DONE]') {
        const event = JSON.parse(data);
        if (event.type === 'response.completed' || event.type === 'response.incomplete') return event.response;
        if (event.type === 'response.failed' || event.type === 'error') {
          throw new RequestError(502, 'OpenAI could not complete this sketch. Try again.');
        }
      }
      separator = buffer.match(/\r?\n\r?\n/);
    }
  }
  throw new RequestError(502, 'The connection ended before OpenAI finished the sketch.');
}

async function askOpenAI(action, content, { key, model, idleTimeoutMs }, disconnected, body) {
  const instructions = (await Promise.all(prompts[action].map((name) => read('src/prompts/' + name)))).join('\n\n');

  let result;
  let started;
  const controller = new AbortController();
  const timeoutMs = idleTimeoutMs ?? (action === 'revise' ? 180_000 : 120_000);
  let timeout;
  let stalled = false;
  const cancel = () => controller.abort();
  function noteActivity() {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      stalled = true;
      cancel();
    }, timeoutMs);
  }

  try {
    disconnected.throwIfAborted();
    disconnected.addEventListener('abort', cancel, { once: true });
    noteActivity();
    started = performance.now();
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        store: false,
        stream: true,
        instructions,
        input: [{ role: 'user', content }],
        max_output_tokens: action === 'revise' ? 26000 : 16000,
        text: { format: { type: 'json_schema', name: 'sketch_' + action, strict: true, schema: schemas[action] } },
      }),
    });
    noteActivity();
    if (!response.ok) {
      await response.body?.cancel();
      throw upstreamError(response.status);
    }
    result = await readOpenAIStream(response.body, noteActivity);
  } catch (error) {
    if (disconnected.aborted) throw error;
    if (stalled) {
      console.warn('Logic Lens OpenAI stream idle:', action, timeoutMs + ' ms');
      throw new RequestError(504, 'OpenAI stopped sending updates for ' + timeoutMs / 1000 + ' seconds. Retry the same request.');
    }
    if (error instanceof RequestError) throw error;
    console.warn('Logic Lens OpenAI connection failed:', action, error.cause?.code ?? error.name);
    throw new RequestError(502, 'The connection to OpenAI was interrupted. Retry the same request.');
  } finally {
    clearTimeout(timeout);
    disconnected.removeEventListener('abort', cancel);
  }
  const { usage } = result;
  console.info('Logic Lens OpenAI', action, Math.round((performance.now() - started) / 1000) + ' s',
    'output', usage?.output_tokens ?? '?', 'reasoning', usage?.output_tokens_details?.reasoning_tokens ?? '?');
  const parts = result.output?.flatMap((item) => item.type === 'message' ? item.content : []) ?? [];
  if (parts.some((part) => part.type === 'refusal')) throw new RequestError(422, 'OpenAI could not generate a sketch plan for that request.');
  if (result.status !== 'completed') {
    const reason = result.incomplete_details?.reason;
    console.warn('Logic Lens OpenAI response incomplete:', action, reason ?? 'unknown');
    if (reason === 'max_output_tokens') {
      throw new RequestError(422, 'OpenAI reached its output token limit before finishing the sketch code. Narrow the request and try again.');
    }
    if (reason === 'content_filter') {
      throw new RequestError(422, 'OpenAI stopped this response because of its content filter.');
    }
    throw new RequestError(502, 'OpenAI returned an incomplete sketch. Retry the same request.');
  }

  try {
    return validateResult(action, JSON.parse(parts.filter((part) => part.type === 'output_text').map((part) => part.text).join('')), body);
  } catch {
    throw new RequestError(502, 'OpenAI returned an invalid sketch plan. Try again.');
  }
}

export function createSketchHandler(settings, { hosted = false } = {}) {
  return async function handleSketch(req, res, next) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let { pathname } = url;
    // The Vercel router may pass the function's rewritten URL and route parameter.
    if (hosted && /^\/api\/sketch\/(?:\[action\]|%5Baction%5D)(?:\.js)?$/i.test(pathname)) {
      pathname = '/api/sketch/' + url.searchParams.get('action');
    }
    if (hosted && /^\/api\/sketch\/history\/(?:\[id\]|%5Bid%5D)(?:\.js)?$/i.test(pathname)) {
      pathname = historyPath + '/' + url.searchParams.get('id');
    }
    const action = routes.get(pathname);
    const history = pathname === historyPath || pathname.startsWith(historyPath + '/');
    if (!action && !history && next) return next();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    try {
      if (!action && !history) throw new RequestError(404, 'Unknown sketch API route.');
      if (hosted) {
        const protocol = process.env.VERCEL_ENV === 'development' ? 'http://' : 'https://';
        if (req.headers.origin && req.headers.origin !== protocol + req.headers.host) {
          throw new RequestError(403, 'Send sketch requests from this app.');
        }
      } else if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
          || (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)) {
        throw new RequestError(403, 'The sketch API is available from this local app.');
      }
      const method = history ? 'GET' : 'POST';
      if (req.method !== method) {
        res.setHeader('Allow', method);
        throw new RequestError(405, 'Use ' + method + ' for this request.');
      }
      if (history) {
        if (pathname === historyPath) {
          const page = await listGenerations(url.searchParams.get('before'));
          res.end(JSON.stringify(hosted ? { ...page, readOnly: true } : page));
          return;
        }
        const result = await readGeneration(pathname.slice(historyPath.length + 1));
        if (!result) throw new RequestError(404, 'This generation is no longer in the log.');
        res.end(JSON.stringify(result));
        return;
      }
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
        throw new RequestError(415, 'Send sketch requests as JSON.');
      }
      const body = await readJson(req, hosted);
      const content = prepareInput(action, body);
      if (!settings.key || !settings.model) {
        const message = hosted
          ? 'Set OPENAI_API_KEY and OPENAI_MODEL in the Vercel project, then redeploy Logic Lens.'
          : 'Set OPENAI_API_KEY and OPENAI_MODEL in .env, then restart Logic Lens.';
        throw new RequestError(503, message);
      }
      const disconnected = new AbortController();
      const onClose = () => disconnected.abort();
      if (res.destroyed) return;
      res.once('close', onClose);
      let result;
      try {
        result = await askOpenAI(action, content, settings, disconnected.signal, body);
      } finally {
        res.removeListener('close', onClose);
      }
      if (hosted) {
        res.end(JSON.stringify(result));
        return;
      }
      let id;
      try {
        id = await saveGeneration({
          action, model: settings.model, result,
          prompt: action === 'fix' ? body.error.message.trim().slice(0, 800) : action === 'bake' ? body.change.title : body.prompt.trim(),
          ...(action === 'revise' && { idea: body.idea, plan: body.plan }),
          sketch: action === 'generate' ? undefined : body.sketch ?? { title: 'Untitled sketch', code: body.code, handles: [] },
          reference: action === 'generate'
            ? { strokeCount: body.strokes?.length ?? 0, imageAttached: !!body.image }
            : undefined,
        });
      } catch (error) {
        console.warn('Logic Lens could not save AI history:', error.code ?? error.name);
        throw new RequestError(500, 'The AI result could not be saved in the local history folder.');
      }
      res.end(JSON.stringify({ ...result, id }));
    } catch (error) {
      if (res.destroyed) return;
      res.statusCode = error.status ?? (history ? 500 : 502);
      res.end(JSON.stringify({
        error: error instanceof RequestError ? error.message : history ? 'Could not read AI history.' : 'The AI request failed. Try again.',
      }));
    }
  };
}

export function sketchApi(settings) {
  const middleware = createSketchHandler(settings);
  const configure = (server) => { server.middlewares.use(middleware); };
  return { name: 'logic-lens-sketch-api', configureServer: configure, configurePreviewServer: configure };
}
