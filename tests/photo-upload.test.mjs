import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { uploadKey, fingerprint, receipt, storePhoto } from '../functions/src/photo-upload.js';
import { sendPhotos } from '../web/src/sendPhotos.js';

const ownerUid = 'demo-sender';
const recipientIds = ['demo-b', 'demo-a'];
const image = Buffer.from('fictitious');
const payload = { image, recipientIds, fit: 'contain', caption: '' };
const metadata = { ownerUid, recipientIds, bytes: image.length, width: 10, height: 20, uploadFingerprint: fingerprint(payload) };

function fixture({ lostAck, brokenImage, unknownCommit, rejected } = {}) {
  let record;
  const files = new Set(), signals = [];
  const ref = { id: uploadKey(ownerUid, randomUUID()), get: async () => ({ exists: !!record, data: () => record }) };
  const db = { batch() {
    const updates = [];
    let candidate;
    return {
      create(doc, data) { assert.equal(doc, ref); candidate = data; }, updates,
      async commit() {
        if (rejected) throw Object.assign(new Error('missing household'), { code: 5 });
        if (record || unknownCommit) throw new Error('not committed');
        record = candidate;
        signals.push(...updates);
        if (lostAck) throw new Error('acknowledgement lost');
      }
    };
  }};
  const bucket = { file(path) { return {
    async save() {
      if (brokenImage && path.endsWith('photo.jpg')) throw new Error('storage offline');
      await new Promise(resolve => setImmediate(resolve));
      files.add(path);
    },
    async delete() { files.delete(path); }
  }; }};
  return { files, signals, ref, upload: (data = metadata) => storePhoto({ db, bucket, ref, metadata: data,
    optimized: image, thumb: image, albumChanged: (batch, id) => batch.updates.push(id) }) };
}

test('La clé est liée au compte, aux octets, à la présentation et aux foyers, quel que soit leur ordre', () => {
  const uploadId = randomUUID();
  assert.notEqual(uploadKey(ownerUid, uploadId), uploadKey('demo-other', uploadId));
  assert.throws(() => uploadKey(ownerUid, ''), { code: 'invalid_upload_id' });
  assert.equal(fingerprint(payload), fingerprint({ ...payload, recipientIds: [...recipientIds].reverse() }));
  for (const changed of [{ fit: 'cover' }, { recipientIds: ['demo-c'] }, { image: Buffer.from('other') }]) {
    assert.throws(() => receipt(metadata, ownerUid, fingerprint({ ...payload, ...changed })), { code: 'upload_conflict' });
  }
  assert.throws(() => receipt(metadata, 'demo-other'), { code: 'upload_conflict' });
  assert.throws(() => receipt({ ...metadata, deleted: true }, ownerUid), { code: 'photo_not_found' });
});

test('Deux tentatives en parallèle produisent une photo, une miniature et un seul signal par foyer', async () => {
  const f = fixture();
  const results = await Promise.all([f.upload(), f.upload()]);
  assert.equal(results.filter(r => r.created).length, 1);
  assert.deepEqual(results[0].result, results[1].result);
  assert.deepEqual(f.signals, recipientIds);
  const stored = (await f.ref.get()).data();
  assert.deepEqual(f.files, new Set([stored.storagePath, stored.thumbPath]));
  await assert.rejects(f.upload({ ...metadata, uploadFingerprint: 'different' }), { code: 'upload_conflict' });
  assert.deepEqual(f.files, new Set([stored.storagePath, stored.thumbPath]));
});

test('Une réponse Firestore perdue ne supprime pas les fichiers reçus', async () => {
  const f = fixture({ lostAck: true });
  const result = await f.upload();
  assert.equal(result.result.id, f.ref.id);
  assert.equal(f.files.size, 2);
  assert.deepEqual(f.signals, recipientIds);
});
test('Échec partiel du stockage, y compris une miniature arrivée en retard', async () => {
  const f = fixture({ brokenImage: true });
  await assert.rejects(f.upload(), { code: 'upload_unavailable' });
  assert.equal(f.files.size, 0);
  assert.equal(f.signals.length, 0);
});
test('Une écriture explicitement refusée ne laisse pas de fichiers temporaires', async () => {
  const f = fixture({ rejected: true });
  await assert.rejects(f.upload(), { code: 'upload_unavailable' });
  assert.equal(f.files.size, 0);
  assert.equal(f.signals.length, 0);
});
test('La vérification reste prudente lorsque le résultat de la transaction est inconnu', async () => {
  const f = fixture({ unknownCommit: true });
  await assert.rejects(f.upload(), { code: 'upload_unavailable' });
  assert.equal(f.files.size, 2);
  assert.equal(f.signals.length, 0);
});

const photos = [1, 2, 3].map(n => ({ id: randomUUID(), data: 'synthetic-' + n, crop: { mode: 'contain' } }));
function mobile(request) {
  let confirmed = 0;
  return { run: verify => sendPhotos({ request, uid: ownerUid, photos, recipientIds, confirmed, verify,
    signal: new AbortController().signal, onSending() {}, onConfirmed(n) { confirmed = n; } }), count: () => confirmed };
}
for (const stored of [true, false]) test('Panne à la 2e photo et reprise, déjà enregistrée = ' + stored, async () => {
  const calls = [];
  const app = mobile(async (path, { body, expectedUid }) => {
    assert.equal(expectedUid, ownerUid);
    assert.equal('caption' in body, false);
    calls.push([path, body.uploadId]);
    if (calls.length === 2) throw new TypeError('offline');
    if (path === '/uploads/status') return { stored };
    assert.deepEqual(body.recipientIds, recipientIds);
    return { id: 'demo' };
  });
  assert.equal((await app.run(false)).phase, 'uncertain');
  assert.equal(app.count(), 1);
  assert.equal((await app.run(true)).phase, 'done');
  assert.equal(app.count(), 3);
  assert.deepEqual(calls, [['/uploads', photos[0].id], ['/uploads', photos[1].id],
    ['/uploads/status', photos[1].id], ...stored ? [] : [['/uploads', photos[1].id]], ['/uploads', photos[2].id]]);
});
test('Aucun nouvel envoi si la vérification est impossible ou sa réponse est incomplète', async () => {
  const app = mobile(async path => {
    assert.equal(path, '/uploads/status');
    return {};
  });
  assert.equal((await app.run(true)).phase, 'unverified');
  assert.equal(app.count(), 0);
});
test('Refus explicite du serveur, aucune photo suivante ne part', async () => {
  let calls = 0;
  const app = mobile(async () => { calls++; throw Object.assign(new Error('invalid_recipients'), { status: 403 }); });
  assert.equal((await app.run(false)).phase, 'failed');
  assert.equal(calls, 1);
  assert.equal(app.count(), 0);
});
