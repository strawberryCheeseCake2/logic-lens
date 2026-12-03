import fieldSource from './field.js?raw';

export const tools = [
  { id: 'flow', name: 'Flow field', icon: 'wind', summary: 'Adjust the pull of the existing field.', detail: 'Nearby particles curl around the center. Farther away, the field follows its prevailing direction.', gesture: 'Drag the center, stretch its ring, or turn the direction arrow.', scope: 'The shared flow rule for all particles.' },
  { id: 'orbit', name: 'Orbit', icon: 'orbit', summary: 'Give particles a ring to settle into.', detail: 'Particles steer toward a shared ring and travel along its tangent once they reach it.', gesture: 'Move the center or stretch the dashed ring.', scope: 'Replaces the shared steering rule with a target orbit.' },
  { id: 'guide', name: 'Draw a path', icon: 'path', summary: 'Let a drawn curve steer the field.', detail: 'Each particle finds the nearest segment of your stroke and follows its direction while moving toward it.', gesture: 'Draw a new route on the artwork, or drag any point on the dashed path.', scope: 'Replaces the shared steering rule with path following.' },
  { id: 'boundary', name: 'Boundary', icon: 'boundary', summary: 'Push particles away from a region.', detail: 'The original field still steers particles. A repelling force grows as they approach the boundary from either side.', gesture: 'Move the center or stretch the dashed boundary.', scope: 'Adds a local repelling force to the original field.' },
];

export function makeCandidate(rule, mode) {
  return { ...rule, mode };
}

export function createP5Source(rule, title) {
  return [
    '// Logic Lens · ' + title,
    fieldSource.replace(/^export /gm, '').replace(/const defaults = \{[\s\S]*?^\};\n/m, '').trim(),
    'const rule = ' + JSON.stringify(rule, null, 2) + ';',
    'function setup() { createCanvas(WIDTH, HEIGHT); pixelDensity(1); frameRate(15); }',
    'function draw() { drawField(window, rule, (frameCount - 1) / 15); }',
  ].join('\n\n');
}
