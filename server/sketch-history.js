import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';

const directory = new URL('../ai-logs/', import.meta.url);
const idPattern = /^\d{17}-[\da-f-]{36}$/;
const pageSize = 30;

const filePath = (id) => new URL(id + '.json', directory);

export async function saveGeneration({ action, prompt, sketch, result, model, reference, idea, plan }) {
  const createdAt = new Date().toISOString();
  const id = createdAt.replace(/\D/g, '') + '-' + randomUUID();
  const temporary = new URL(id + '.tmp', directory);
  const record = { id, createdAt, action, prompt, model, ...(reference && { reference }), ...(idea && { idea }), ...(plan && { plan }), ...(sketch && { sketch }), result };

  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    await writeFile(temporary, JSON.stringify(record) + '\n', { mode: 0o600, flag: 'wx' });
    await rename(temporary, filePath(id));
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
  return id;
}

export async function readGeneration(id) {
  if (typeof id !== 'string' || !idPattern.test(id)) return null;
  try {
    return JSON.parse(await readFile(filePath(id), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function listGenerations(before) {
  let names;
  try {
    names = await readdir(directory);
  } catch (error) {
    if (error.code === 'ENOENT') return { entries: [], before: null };
    throw error;
  }
  const ids = names.filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -5))
    .filter((id) => idPattern.test(id) && (!before || id < before))
    .sort().reverse();
  const page = ids.slice(0, pageSize);
  const records = await Promise.all(page.map(readGeneration));
  const entries = records.filter(Boolean).map(({ id, createdAt, action, prompt, result, sketch }) => ({
    id, createdAt, action, prompt,
    title: action === 'generate' ? result.title : sketch.title,
    candidates: result.proposals?.length > 1 ? result.proposals.map((proposal) => proposal.title) : [],
  }));
  return { entries, before: ids.length > page.length ? page.at(-1) : null };
}
