const number = { type: 'number' };
const string = { type: 'string' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const array = (items) => ({ type: 'array', items });
const handle = object({ id: string, label: string, x: number, y: number });
export const schemas = {
  generate: object({ title: string, code: string }),
  fix: object({ explanation: string, code: string }),
  revise: object({
    analysis: string,
    proposals: array(object({ title: string, explanation: string, code: string, handles: array(handle) })),
  }),
};

function invalid() {
  throw new Error('The model returned an invalid sketch. Try again.');
}

function label(value, length) {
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

export function validateResult(action, result, sketch) {
  if (action === 'generate') return { title: label(result?.title, 60), code: source(result?.code) };
  if (action === 'fix') {
    return { proposals: [{
      title: 'AI repair',
      explanation: label(result?.explanation, 450),
      code: source(result?.code),
      handles: handles(sketch.handles),
    }] };
  }
  if (!Array.isArray(result?.proposals) || !result.proposals.length) invalid();
  return {
    analysis: label(result.analysis, 600),
    proposals: result.proposals.map((proposal) => ({
      title: label(proposal.title, 72),
      explanation: label(proposal.explanation, 450),
      code: source(proposal.code),
      handles: handles(proposal.handles),
    })),
  };
}
