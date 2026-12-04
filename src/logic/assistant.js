function sample(values, limit) {
  if (values.length <= limit) return values;
  return Array.from({ length: limit }, (_, index) => values[Math.round(index * (values.length - 1) / (limit - 1))]);
}

function imageData(file) {
  if (!file) return null;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the reference image.'));
    reader.readAsDataURL(file);
  });
}

async function requestSketch(action, body, signal) {
  const response = await fetch('/api/sketch/' + action, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  signal?.throwIfAborted();
  if (!response.ok || !result) {
    throw new Error(result?.error ?? 'The local sketch API is unavailable.');
  }
  return result;
}

export async function generateSketch(prompt, strokes, image, signal) {
  return requestSketch('generate', {
    prompt,
    strokes: sample(strokes, 48).map((stroke) => sample(stroke, 80).map(({ x, y }) => ({
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
    }))),
    image: await imageData(image),
  }, signal);
}

export function exploreIdeas(prompt, code, sketch, signal) {
  return requestSketch('ideas', { prompt, code, sketch }, signal);
}

export function buildIdea(prompt, code, sketch, plan, idea, signal) {
  return requestSketch('revise', { prompt, code, sketch, analysis: plan.analysis, ideas: plan.ideas, idea }, signal);
}

export function fixSketch(sketch, error, signal) {
  return requestSketch('fix', { sketch, error }, signal);
}


export function bakeSketch(code, state, change, sketch, signal) {
  return requestSketch('bake', { code, state, change, sketch }, signal);
}
