// A photo keeps its UUID from selection until acknowledgement. An uncertain
// request must be checked before we offer to edit its contents or destinations.
export async function sendPhotos({ request, uid, photos, recipientIds, confirmed, verify, signal, onConfirmed, onSending }) {
  async function post(path, body) {
    const controller = new AbortController();
    const stop = () => controller.abort();
    const timer = setTimeout(stop, 90000);
    signal.addEventListener('abort', stop);
    try {
      if (signal.aborted) throw new Error('upload_cancelled');
      return await request(path, { method: 'POST', body, expectedUid: uid, signal: controller.signal });
    } finally {
      signal.removeEventListener('abort', stop);
      clearTimeout(timer);
    }
  }
  let checking = verify;
  try {
    for (let i = confirmed; i < photos.length; i++) {
      const photo = photos[i];
      const uploadId = photo.id;
      let stored = false;
      if (checking) {
        const status = await post('/uploads/status', { uploadId });
        if (typeof status?.stored !== 'boolean') throw new Error('upload_unavailable');
        stored = status.stored;
        checking = false;
        onSending();
      }
      if (!stored) {
        const result = await post('/uploads', { uploadId, recipientIds, image: photo.data, fit: photo.crop.mode });
        if (!result?.id) throw new Error('upload_unavailable');
      }
      onConfirmed(i + 1);
    }
    return { phase: 'done' };
  } catch (error) {
    const permanent = ['photo_not_found', 'upload_conflict', 'not_found'].includes(error.message);
    const rejected = [400, 401, 403, 409, 410, 413, 429].includes(error.status);
    const phase = permanent ? 'failed' : checking ? 'unverified' : rejected ? 'failed' : 'uncertain';
    return { phase, error };
  }
}
