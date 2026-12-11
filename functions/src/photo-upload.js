import { createHash, randomBytes } from 'node:crypto';

const hash = value => createHash('sha256').update(value).digest('hex');
const failure = (code, status) => Object.assign(new Error(code), { code, status });

export function uploadKey(uid, uploadId) {
  if (typeof uploadId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uploadId)) {
    throw failure('invalid_upload_id', 400);
  }
  return hash(JSON.stringify(['photo-v1', uid, uploadId]));
}

export function fingerprint({ image, recipientIds, fit, caption }) {
  return hash(JSON.stringify([hash(image), [...recipientIds].sort(), fit, caption]));
}

export function receipt(photo, uid, expected) {
  if (!photo) return null;
  if (photo.ownerUid !== uid || (expected && photo.uploadFingerprint !== expected)) throw failure('upload_conflict', 409);
  if (photo.deleted) throw failure('photo_not_found', 410);
  const { id, bytes, width, height } = photo;
  return { id, bytes, width, height };
}

// A retry can overlap the original request. Each attempt writes its own objects.
// Firestore atomically chooses the single photo and publishes its album signals.
export async function storePhoto({ db, bucket, ref, metadata, optimized, thumb, albumChanged }) {
  const prefix = 'photos/' + ref.id + '/' + (metadata.uploadFingerprint ? randomBytes(16).toString('hex') + '/' : '');
  const storagePath = prefix + 'photo.jpg', thumbPath = prefix + 'thumb.jpg';
  const files = [bucket.file(storagePath), bucket.file(thumbPath)];
  const discard = () => Promise.allSettled(files.map(file => file.delete({ ignoreNotFound: true })));
  const writes = await Promise.allSettled(files.map((file, i) => file.save(i ? thumb : optimized, {
    contentType: 'image/jpeg', metadata: { cacheControl: 'private, no-store' }
  })));
  if (writes.some(result => result.status === 'rejected')) {
    await discard();
    throw failure('upload_unavailable', 503);
  }
  const photo = { ...metadata, storagePath, thumbPath };
  try {
    const batch = db.batch();
    batch.create(ref, photo);
    metadata.recipientIds.forEach(id => albumChanged(batch, id));
    await batch.commit();
  } catch (error) {
    // A timeout can also mean a successful commit with a lost acknowledgement.
    // Only remove this attempt once a different winner has been established.
    const winner = await ref.get().catch(() => null);
    if (!winner?.exists) {
      // Invalid argument, missing document, refused, failed precondition or
      // unauthenticated. A timeout alone is insufficient to discard files.
      if (winner && [3, 5, 7, 9, 16].includes(error.code)) await discard();
      throw failure('upload_unavailable', 503);
    }
    const stored = winner.data();
    if (stored.storagePath !== storagePath) await discard();
    return { created: false, result: receipt({ ...stored, id: ref.id }, metadata.ownerUid, metadata.uploadFingerprint) };
  }
  return { created: true, result: receipt({ ...photo, id: ref.id }, metadata.ownerUid) };
}
