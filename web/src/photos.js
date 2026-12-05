export async function decodePhoto(file) {
  let blob = file;
  if (/\.hei[cf]$/i.test(file.name) || /image\/hei[cf]/i.test(file.type)) {
    const { heicTo } = await import('heic-to/csp');
    blob = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 });
  }
  const url = URL.createObjectURL(blob);
  let img, canvas;
  try {
    img = new Image(); img.src = url; await img.decode();
    if (img.naturalWidth * img.naturalHeight > 80_000_000) throw new Error('image_too_large');
    const scale = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale); canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#FFF8EF'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/jpeg', 0.9), width: canvas.width, height: canvas.height };
  } finally {
    // Release large temporary image surfaces between files, especially for batches on iPhone.
    if (canvas) { canvas.width = 0; canvas.height = 0; }
    img?.removeAttribute('src'); URL.revokeObjectURL(url);
  }
}
export async function renderCrop(data, { mode = 'contain', zoom = 1, x = 50, y = 50, rotation = 0 } = {}, maxWidth = 1920) {
  const angle = Number.isFinite(rotation) ? rotation % 360 : 0;
  // The centered whole photo already renders correctly with FIT_CENTER on the frame.
  if (mode === 'contain' && zoom === 1 && x === 50 && y === 50 && angle === 0) return data;
  const img = new Image(); img.src = data; await img.decode();
  const width = img.naturalWidth, height = img.naturalHeight;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (angle !== 0) {
    // Rotate the decoded base, never a previously exported JPEG. decodePhoto has
    // already baked the browser's EXIF orientation into its metadata-free pixels.
    const radians = angle * Math.PI / 180;
    const snap = value => Math.abs(value) < 1e-10 ? 0 : value;
    const cos = snap(Math.cos(radians)), sin = snap(Math.sin(radians));
    const ac = Math.abs(cos), as = Math.abs(sin);
    const boundsWidth = width * ac + height * as, boundsHeight = width * as + height * ac;
    const naturalFrameWidth = mode === 'contain'
      ? Math.max(boundsWidth, boundsHeight * 1.6)
      : Math.min(width / (ac + as / 1.6), height / (as + ac / 1.6));
    canvas.width = Math.max(1, Math.round(Math.min(maxWidth, naturalFrameWidth / zoom)));
    canvas.height = Math.max(1, Math.round(canvas.width / 1.6));
    const scale = (mode === 'contain'
      ? Math.min(canvas.width / boundsWidth, canvas.height / boundsHeight)
      : Math.max((canvas.width * ac + canvas.height * as) / width, (canvas.width * as + canvas.height * ac) / height)) * zoom;
    let offsetX = (canvas.width - boundsWidth * scale) * (x / 100 - 0.5);
    let offsetY = (canvas.height - boundsHeight * scale) * (y / 100 - 0.5);
    if (mode !== 'contain') {
      // Clamp in the photo's axes so every frame corner stays on the image,
      // even while panning a slightly tilted photo in fill-frame mode.
      const limitX = Math.max(0, (width * scale - canvas.width * ac - canvas.height * as) / 2);
      const limitY = Math.max(0, (height * scale - canvas.width * as - canvas.height * ac) / 2);
      const u = Math.max(-limitX, Math.min(limitX, cos * offsetX + sin * offsetY));
      const v = Math.max(-limitY, Math.min(limitY, -sin * offsetX + cos * offsetY));
      offsetX = cos * u - sin * v; offsetY = sin * u + cos * v;
    }
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2 + offsetX, canvas.height / 2 + offsetY);
    ctx.rotate(radians);
    ctx.drawImage(img, -width * scale / 2, -height * scale / 2, width * scale, height * scale);
  } else if (mode === 'contain') {
    // Compose the complete frame, not a smaller portrait that FIT_CENTER would
    // shrink back into the same borders. Bake its black margins into the JPEG
    // so the preview and the Android frame use exactly the same composition.
    const naturalFrameWidth = Math.max(width, height * 1.6);
    canvas.width = Math.max(1, Math.round(Math.min(maxWidth, naturalFrameWidth / zoom)));
    canvas.height = Math.max(1, Math.round(canvas.width / 1.6));
    const scale = Math.min(canvas.width / width, canvas.height / height) * zoom;
    const drawWidth = width * scale, drawHeight = height * scale;
    const dx = (canvas.width - drawWidth) * x / 100, dy = (canvas.height - drawHeight) * y / 100;
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, dx, dy, drawWidth, drawHeight);
  } else {
    // Keep the existing fill-frame crop geometry unchanged.
    const cropWidth = Math.min(width, height * 1.6) / zoom, cropHeight = cropWidth / 1.6;
    const sx = (width - cropWidth) * x / 100, sy = (height - cropHeight) * y / 100;
    canvas.width = Math.max(1, Math.round(Math.min(maxWidth, cropWidth)));
    canvas.height = Math.max(1, Math.round(canvas.width / 1.6));
    ctx.drawImage(img, sx, sy, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
  }
  return canvas.toDataURL('image/jpeg', 0.9);
}
