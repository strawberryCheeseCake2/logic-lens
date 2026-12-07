import { createSketchHandler } from '../../server/sketch-api.js';

export default createSketchHandler({
  key: process.env.OPENAI_API_KEY?.trim(),
  model: process.env.OPENAI_MODEL?.trim(),
}, { hosted: true });
