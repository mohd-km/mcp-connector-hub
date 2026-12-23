import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const html = await readFile(new URL('./showcase/index.html', import.meta.url), 'utf8');

test('Connected Tools and the repository are the final standalone showcase sections', () => {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  const sections = [...main.matchAll(/<section\b[^>]*id="([^"]+)"[^>]*>/g)];
  assert.deepEqual(sections.slice(-2).map(match => match[1]), ['connected-tools', 'open-source']);
  assert.match(main, /<\/section>\s*<section id="open-source"[^>]*>[\s\S]*?<\/section>\s*$/);
  for (const id of ['connected-tools', 'open-source']) {
    assert.equal(sections.filter(match => match[1] === id).length, 1);
  }
  const nav = html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
  const targets = [...nav.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(targets.slice(-2), ['connected-tools', 'open-source']);
});

test('the six tool cards keep their public destinations and the prototype keeps its local iframe', () => {
  const cards = html.match(/<section id="connected-tools"[^>]*>([\s\S]*?)<\/section>/)[1];
  assert.equal([...cards.matchAll(/class="surface-card"/g)].length, 6);
  assert.deepEqual([...cards.matchAll(/href="https:\/\/([^.]+)\.mohammed-km\.in"/g)].map(match => match[1]),
    ['browser', 'router', 'talk', 'commerce', 'engine', 'brain']);
  assert.match(html, /<iframe src="\/app\/index.html"/);
  assert.doesNotMatch(html, /Personal Operating System|civilization\.mohammed-km\.in/i);
});
