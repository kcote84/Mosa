import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTACT_MINUTES, summarizeHomes } from '../web/src/adminStatus.js';

const now = 2_000_000_000_000;
const home = { id: 'home-1', active: true };
const person = { householdId: home.id, active: true };
const frame = { householdId: home.id, active: true, lastSeen: now, lastSync: now };
const summarize = (frames, members = [person], households = [home]) =>
  summarizeHomes({ households, members, frames }, now);

test('un foyer conserve tous ses cadres et ses membres, mais seuls les accès actifs comptent', () => {
  const paused = { id: 'home-2', active: false };
  const result = summarize([frame, { ...frame, active: false }, { ...frame, householdId: paused.id }],
    [person, { ...person, active: false }, { ...person, householdId: paused.id }], [home, paused]);
  assert.deepEqual([result.enabledHomes, result.enabledPeople, result.enabledFrames, result.recent], [1, 1, 1, 1]);
  assert.deepEqual(result.homes.map(h => [h.devices.length, h.people.length]), [[2, 2], [1, 1]]);
  assert.equal(result.review.length, 0);
});

test('les foyers sans cadre actif ou sans membre actif sont repérables, y compris sans données', () => {
  assert.equal(summarize([]).review.length, 1);
  assert.equal(summarize([frame], []).review.length, 1);
  assert.equal(summarize([{ ...frame, active: false }]).review.length, 1);
  assert.equal(summarize([], [], []).review.length, 0);
});

test('un contact récent ne masque ni une absence de synchronisation ni une erreur signalée', () => {
  const result = summarize([frame, { ...frame, lastSync: null }, { ...frame, syncError: 'test' }]);
  assert.equal(result.recent, 3);
  assert.equal(result.review.length, 1);
  assert.deepEqual(result.homes[0].devices.map(d => d.needsReview), [false, true, true]);
});

test('aucun contact, contact ancien, récent et horloge incertaine restent distincts', () => {
  const limit = now - CONTACT_MINUTES * 60_000;
  const result = summarize([null, limit, limit + 1, now + 1].map(lastSeen => ({ ...frame, lastSeen })));
  assert.deepEqual(result.homes[0].devices.map(d => d.contact), ['never', 'old', 'recent', 'unknown']);
  assert.equal(result.recent, 1);
});

test('les demandes expirées et les interventions requises ne se confondent pas avec une installation', () => {
  const result = summarize(['queued', 'received', 'installed', 'manual_required', 'retry_required', 'error', 'checking']
    .map(state => ({ ...frame, remoteUpdate: { state, expiresAt: state === 'checking' ? now + 1 : now } })));
  assert.deepEqual(result.homes[0].devices.map(d => d.update),
    ['expired', 'expired', 'installed', 'manual_required', 'retry_required', 'error', 'checking']);
  assert.deepEqual(result.homes[0].devices.map(d => d.needsReview), [true, true, false, true, true, true, false]);
});
