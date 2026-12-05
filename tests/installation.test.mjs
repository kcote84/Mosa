import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { installationEnvironment, rememberInvitation, pendingInvitation, installationProof, canAutomaticallyConnect } from '../web/src/installation.js';
const memory = () => { const values = new Map(); return { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) }; };
test('installation : navigateur, iPhone, iPad, Android, messagerie et icône autonome', () => {
  assert.deepEqual(installationEnvironment({ userAgent: 'iPhone Safari', standalone: true }), { ios: true, embedded: false, standalone: true });
  assert.equal(installationEnvironment({ platform: 'MacIntel', maxTouchPoints: 5 }).ios, true);
  assert.equal(installationEnvironment({ userAgent: 'Android Chrome wv' }).embedded, true);
  assert.equal(installationEnvironment({ userAgent: 'iPhone [FBAN/Messenger;FBAV/1]' }).embedded, true);
  assert.equal(installationEnvironment({ userAgent: 'Android Chrome' }, true).standalone, true);
});
test('aucun remplacement automatique d’un compte, même après approbation de l’installation', () => {
  const flow = { installApproved: true };
  assert.equal(canAutomaticallyConnect({ flow, standalone: true }), true);
  for (const userId of ['same-account', 'other-account']) assert.equal(canAutomaticallyConnect({ flow, standalone: true, userId }), false);
  assert.equal(canAutomaticallyConnect({ flow, standalone: false }), false);
  assert.equal(canAutomaticallyConnect({ flow, standalone: true, paused: true }), false);
  assert.equal(canAutomaticallyConnect({ flow: {}, standalone: true }), false);
});
test('une interruption garde la preuve sur ce téléphone; aucun stockage disponible ne consomme le lien', () => {
  const store = memory(), first = installationProof(store, 'flow', webcrypto);
  assert.equal(first.length, 64);
  assert.equal(installationProof(store, 'flow', webcrypto), first);
  installationProof(store, 'another-flow', webcrypto);
  assert.equal(installationProof(store, 'flow', webcrypto), first);
  assert.notEqual(installationProof(memory(), 'flow', webcrypto), first);
  assert.throws(() => installationProof({ getItem() { throw Error(); } }, 'flow', webcrypto), /installation_storage/);
});
test('le lien reste dans la session pour une reprise, puis est retiré à expiration ou connexion', () => {
  const store = memory(), token = 'A'.repeat(43);
  rememberInvitation(store, token, 100);
  assert.equal(pendingInvitation(store, 99), token);
  assert.equal(pendingInvitation(store, 100), null);
  rememberInvitation(store, token); rememberInvitation(store, null);
  assert.equal(pendingInvitation(store), null);
});
