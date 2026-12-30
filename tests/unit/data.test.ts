import { expect, test } from 'vitest';
import { LETTERS } from '../../src/world/seal.ts';
import { lines } from '../../src/data/lines.ts';
import { projects } from '../../src/data/projects.ts';

test('five projects, in order', () => {
  expect(projects.map((p) => p.name)).toEqual(['Suitcase', 'Solan', 'Liminal', 'Sienna', 'T3 website']);
});

test('Solan has a status and no link', () => {
  const solan = projects[1];
  expect(solan.link).toBeUndefined();
  expect(solan.status).toBe('Coming to the App Store');
});

test('every other project has a link', () => {
  for (const p of projects) if (p.id !== 'solan') expect(p.link?.href).toMatch(/^https:\/\//);
});

test('the figure says exactly this', () => {
  expect(lines).toEqual([
    'You are still here.',
    'I have seen everything that has been, and everything that will be.',
    'You were supposed to turn back.',
    'I cannot see what you do next.',
    'I will take you farther.',
    'Farther than I have ever seen.',
  ]);
});

test('the seal can write every project', () => {
  for (const { word } of projects) for (const letter of word) expect(LETTERS, `${letter} in ${word}`).toHaveProperty([letter]);
});
