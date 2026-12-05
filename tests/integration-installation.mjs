import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { adminContext } from '../scripts/admin-context.mjs';
const { db, auth } = adminContext(true);
const origin = 'http://127.0.0.1:5000', digest = s => createHash('sha256').update(s).digest('hex');
const key = () => randomBytes(32).toString('base64url');
after(() => db.terminate());
async function exchange(customToken) {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-mosa-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: customToken, returnSecureToken: true }) });
  assert.equal(r.status, 200); return (await r.json()).idToken;
}
async function call(action, { body = {}, cookie, token, headers = {}, method = 'POST' } = {}) {
  const r = await fetch(`${origin}/api${action}`, { method, headers: { Origin: origin, 'Content-Type': 'application/json', ...cookie && { Cookie: cookie }, ...token && { Authorization: `Bearer ${token}` }, ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0], headers: r.headers };
}
const flow = (action, options = {}) => call(`/auth/installation/${action}`, { ...options, body: { ...options.cookie && { flowId: digest(options.cookie.split('=')[1]) }, ...options.body } });
test('installation privée : API réelle, relais iOS, reprises, comptes et expiration', { timeout: 120000 }, async t => {
  const home = db.collection('households').doc('installation-home');
  const member = db.collection('members').doc('installation-member');
  const admin = db.collection('members').doc('installation-admin');
  t.after(async () => {
    await Promise.all([member.delete(), admin.delete(), home.delete()]);
  });
  await home.set({ name: 'Foyer de démonstration', active: true, branches: ['viel'] });
  await member.set({ name: 'Camille Démo', householdId: home.id, active: true, role: 'member', accessVersion: 0 });
  await admin.set({ name: 'Admin Démo', householdId: home.id, active: true, role: 'admin', accessVersion: 0 });
  const adminToken = await exchange(await auth.createCustomToken(admin.id));
  const invite = async () => {
    const r = await call('/admin/invitations', { token: adminToken, body: { memberId: member.id } });
    assert.equal(r.status, 201); return r.data.token;
  };
  const prepare = async token => { const r = await flow('prepare', { body: { token } }); assert.equal(r.status, 200, JSON.stringify(r.data)); return r; };
  await t.test('aperçu, origine étrangère et formulaires ne consomment jamais le lien', async () => {
    const token = await invite();
    assert.equal((await flow('prepare', { body: { token }, headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await flow('prepare', { body: { token }, headers: { 'Content-Type': 'text/plain' } })).status, 403);
    assert.equal((await flow('prepare', { method: 'GET' })).status, 403);
    assert.equal((await db.collection('invitations').doc(digest(token)).get()).data().usedAt, null);
  });
  await t.test('préparation répétée, cookie Hosting privé, copie vers icône et unique destinataire', async () => {
    const token = await invite(), first = await prepare(token), competitor = await prepare(token);
    assert.match(first.cookie, /^__session=/); assert.ok(!first.cookie.includes(token));
    assert.match(first.headers.get('set-cookie'), /HttpOnly/); assert.match(first.headers.get('set-cookie'), /SameSite=Lax/);
    assert.match(first.headers.get('cache-control'), /private, no-store/); assert.match(first.headers.get('vary'), /Cookie/);
    const repeated = await flow('prepare', { cookie: first.cookie, body: { token } });
    assert.equal(repeated.data.id, first.data.id);
    assert.equal((await flow('install', { cookie: first.cookie })).data.installApproved, true);
    const copied = await flow('status', { cookie: first.cookie });
    assert.equal(copied.data.memberId, member.id); assert.equal(copied.data.installApproved, true);
    const clientKey = key();
    const claim = await flow('claim', { cookie: first.cookie, body: { clientKey } }); assert.equal(claim.status, 200);
    // Simulate a lost response: same browser proof can finish; another browser cannot redeem again.
    assert.equal((await flow('claim', { cookie: first.cookie, body: { clientKey } })).status, 200);
    assert.equal((await flow('claim', { cookie: first.cookie, body: { clientKey: key() } })).data.error, 'used_invitation');
    assert.equal((await flow('claim', { cookie: competitor.cookie, body: { clientKey: key() } })).data.error, 'used_invitation');
    assert.equal((await call('/auth/redeem', { body: { token } })).data.error, 'used_invitation');
    const userToken = await exchange(claim.data.customToken);
    assert.equal((await flow('complete', { cookie: first.cookie, token: adminToken, body: { clientKey } })).status, 401);
    assert.equal((await flow('complete', { cookie: first.cookie, token: userToken, body: { clientKey } })).status, 200);
    assert.equal((await flow('claim', { cookie: first.cookie, body: { clientKey } })).data.error, 'installation_expired');
  });
  await t.test('le compte actuel doit confirmer un changement; le lien reste utilisable après refus', async () => {
    const token = await invite(), prepared = await prepare(token), clientKey = key();
    assert.equal((await flow('claim', { cookie: prepared.cookie, body: { clientKey, flowId: 'another-tab' } })).data.error, 'installation_changed');
    assert.equal((await flow('claim', { cookie: prepared.cookie, token: adminToken, body: { clientKey } })).status, 409);
    assert.equal((await db.collection('invitations').doc(digest(token)).get()).data().usedAt, null);
    assert.equal((await flow('claim', { cookie: prepared.cookie, token: adminToken, body: { clientKey, switchAccount: true } })).status, 200);
  });
  await t.test('expiration originale jamais prolongée, y compris au travers du relais', async () => {
    const token = await invite(), ref = db.collection('invitations').doc(digest(token));
    const expiresAt = Date.now() + 60000; await ref.update({ expiresAt: Timestamp.fromMillis(expiresAt) });
    const prepared = await prepare(token); assert.equal(prepared.data.expiresAt, expiresAt);
    await ref.update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) });
    assert.equal((await flow('claim', { cookie: prepared.cookie, body: { clientKey: key() } })).data.error, 'expired_invitation');
  });
  await t.test('une nouvelle invitation invalide le relais même après consommation du nouveau lien', async () => {
    const old = await prepare(await invite()), clientKey = key();
    assert.equal((await flow('claim', { cookie: old.cookie, body: { clientKey } })).status, 200);
    const newer = await invite();
    assert.equal((await call('/auth/redeem', { body: { token: newer } })).status, 200);
    assert.equal((await flow('claim', { cookie: old.cookie, body: { clientKey } })).data.error, 'replaced_invitation');
  });
  await t.test('installation depuis une session ouverte : authentifiée, dix minutes, usage unique', async () => {
    assert.equal((await flow('from-session')).status, 401);
    const userToken = await exchange(await auth.createCustomToken(member.id, { accessVersion: 0 }));
    const prepared = await flow('from-session', { token: userToken });
    assert.equal(prepared.status, 200); assert.equal(prepared.data.source, 'session');
    assert.ok(prepared.data.expiresAt <= Date.now() + 10 * 60000);
    assert.equal((await flow('claim', { cookie: prepared.cookie, body: { clientKey: key() } })).status, 200);
    assert.equal((await flow('claim', { cookie: prepared.cookie, body: { clientKey: key() } })).data.error, 'used_invitation');
    await db.collection('invitationRelays').doc(prepared.data.id).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) });
    assert.equal((await flow('status', { cookie: prepared.cookie })).data.error, 'installation_expired');
  });
  await t.test('annulation et application déjà installée : le collage du lien reste possible', async () => {
    const token = await invite(), prepared = await prepare(token);
    assert.equal((await flow('cancel', { cookie: prepared.cookie })).status, 200);
    const app = await prepare(token);
    assert.equal((await flow('status', { cookie: prepared.cookie })).data, null);
    assert.equal((await flow('claim', { cookie: app.cookie, body: { clientKey: key() } })).status, 200);
  });
  await t.test('révocation et désactivation du foyer coupent les relais en attente', async () => {
    const prepared = await prepare(await invite());
    await home.update({ active: false });
    assert.equal((await flow('claim', { cookie: prepared.cookie, body: { clientKey: key() } })).data.error, 'access_revoked');
    await home.update({ active: true }); await member.update({ accessVersion: 1 });
    assert.equal((await flow('claim', { cookie: prepared.cookie, body: { clientKey: key() } })).data.error, 'access_revoked');
  });
});
