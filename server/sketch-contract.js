const number = { type: 'number' };
const string = { type: 'string' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const array = (items) => ({ type: 'array', items });
const handle = object({ id: string, label: string, x: number, y: number });
const plannedTool = object({ name: string, gesture: string, effect: string });
const inspection = object({ name: string, shows: string });
const idea = object({ title: string, summary: string, thumbnail: string, inspect: inspection, tools: array(plannedTool) });
export const schemas = {
  generate: object({ title: string, code: string }),
  fix: object({ explanation: string, code: string }),
  bake: object({ explanation: string, code: string }),
  // Exploring is two steps: cheap idea cards first, then the full program for the one the artist picks.
  ideas: object({ analysis: string, ideas: array(idea) }),
  revise: object({ explanation: string, code: string, handles: array(handle) }),
};
const maxIdeas = 6;
const maxTools = 5;
const maxThumbnailLength = 6000;

function invalid() {
  throw new Error('The model returned an invalid sketch. Try again.');
}

export function label(value, length) {
  if (typeof value !== 'string' || !value.trim()) invalid();
  return value.trim().replace(/\s+/g, ' ').slice(0, length);
}

function source(value) {
  if (typeof value !== 'string' || !value.trim()) invalid();
  return value.trim();
}

function coordinate(value) {
  if (!Number.isFinite(value)) invalid();
  return Math.min(1, Math.max(0, value));
}

function handles(values) {
  if (!Array.isArray(values)) invalid();
  const seen = new Set();
  return values.flatMap((value) => {
    const { id } = value;
    if (typeof id !== 'string' || !id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, label: label(value.label, 80), x: coordinate(value.x), y: coordinate(value.y) }];
  });
}

// Thumbnails are shown through <img>, where SVG cannot run scripts; still keep only plain, self-contained markup.
function thumbnail(value) {
  if (typeof value !== 'string') return '';
  const svg = value.trim();
  if (!/^<svg[\s>]/i.test(svg) || !/<\/svg>$/i.test(svg) || svg.length > maxThumbnailLength
      || /<script|<foreignObject|\son\w+\s*=|(?:href|src)\s*=\s*(?!["']?#)/i.test(svg)) return '';
  return /\sxmlns=/.test(svg.slice(0, svg.indexOf('>'))) ? svg : svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
}

// Planned tools are a preview of what building the idea will add; drop malformed ones quietly.
function plannedTools(values) {
  if (!Array.isArray(values)) return [];
  return values.slice(0, maxTools).flatMap((value) => {
    try {
      return [{ name: label(value?.name, 60), gesture: label(value?.gesture, 160), effect: label(value?.effect, 200) }];
    } catch {
      return [];
    }
  });
}

function plannedInspection(value) {
  try {
    return { name: label(value?.name, 60), shows: label(value?.shows, 240) };
  } catch {
    return null;
  }
}

export function ideas(values) {
  if (!Array.isArray(values)) return [];
  return values.slice(0, maxIdeas).flatMap((value) => {
    try {
      return [{ title: label(value?.title, 72), summary: label(value?.summary, 240), thumbnail: thumbnail(value?.thumbnail), inspect: plannedInspection(value?.inspect), tools: plannedTools(value?.tools) }];
    } catch {
      return [];
    }
  });
}

export function validateResult(action, result, body) {
  if (action === 'generate') return { title: label(result?.title, 60), code: source(result?.code) };
  if (action === 'ideas') {
    const cards = ideas(result?.ideas);
    if (!cards.length) invalid();
    return { analysis: label(result?.analysis, 600), ideas: cards };
  }
  if (action === 'revise') {
    return { proposals: [{
      title: body.idea.title,
      explanation: label(result?.explanation, 450),
      code: source(result?.code),
      handles: handles(result?.handles),
    }] };
  }
  return { proposals: [{
    title: action === 'bake' ? 'Applied change' : 'AI repair',
    explanation: label(result?.explanation, 450),
    code: source(result?.code),
    handles: action === 'bake' ? [] : handles(body.sketch.handles),
  }] };
}
