import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderCrop } from '../web/src/photos.js';

function graphics(t, width, height) {
  const originalImage = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const images = [], canvases = [];
  globalThis.Image = class {
    constructor() { this.naturalWidth = width; this.naturalHeight = height; images.push(this); }
    async decode() {}
  };
  globalThis.document = { createElement(type) {
    assert.equal(type, 'canvas');
    const canvas = {
      getContext(type) {
        assert.equal(type, '2d');
        return {
          fillRect(...args) { canvas.fill = { color: this.fillStyle, bounds: args }; },
          drawImage(...args) { canvas.draw = args; },
          translate(...args) { canvas.center = args; },
          rotate(angle) { canvas.angle = angle; }
        };
      },
      toDataURL(type, quality) {
        assert.equal(type, 'image/jpeg'); assert.equal(quality, 0.9);
        return `data:image/jpeg;mock,${this.width}x${this.height}`;
      }
    };
    canvases.push(canvas); return canvas;
  } };
  t.after(() => {
    if (originalImage) Object.defineProperty(globalThis, 'Image', originalImage); else delete globalThis.Image;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument); else delete globalThis.document;
  });
  return { images, canvases };
}

test('photo entière centrée à 1x : original intact, sans nouvelle conversion', async t => {
  const { images, canvases } = graphics(t, 1200, 1800);
  assert.equal(await renderCrop('original'), 'original');
  assert.equal(await renderCrop('original', { mode: 'contain', zoom: 1, x: 50, y: 50 }, 720), 'original');
  assert.equal(images.length, 0); assert.equal(canvases.length, 0);
});

test('orientation absente ou nulle : ancien rendu et photo originale conservés', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  assert.equal(await renderCrop('original', { rotation: 360 }), 'original');
  for (const mode of ['contain', 'cover']) {
    await renderCrop('original', { mode, zoom: 2, x: 25, y: 75 });
    const previous = canvases.at(-1);
    await renderCrop('original', { mode, zoom: 2, x: 25, y: 75, rotation: 0 });
    const current = canvases.at(-1);
    assert.deepEqual(current.draw.slice(1), previous.draw.slice(1));
    assert.equal(current.center, undefined);
    assert.equal(current.width, previous.width); assert.equal(current.height, previous.height);
  }
});

test('rotation normale à 1x : les quatre coins restent visibles sans déformation', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  for (const rotation of [-180, -90, -17, 17, 90, 180]) {
    for (const x of [0, 50, 100]) for (const y of [0, 50, 100]) {
      await renderCrop('original', { rotation, x, y }, 720);
      const canvas = canvases.at(-1), [, , , w, h] = canvas.draw;
      const [cx, cy] = canvas.center, c = Math.cos(canvas.angle), s = Math.sin(canvas.angle);
      assert.ok(Math.abs(w / h - 2 / 3) < 1e-10);
      for (const u of [-w / 2, w / 2]) for (const v of [-h / 2, h / 2]) {
        const px = cx + c * u - s * v, py = cy + s * u + c * v;
        assert.ok(px >= -1e-8 && px <= canvas.width + 1e-8);
        assert.ok(py >= -1e-8 && py <= canvas.height + 1e-8);
      }
      assert.equal(canvas.fill.color, '#000000');
    }
  }
});

test('portrait pivoté : le zoom agrandit toujours la photo entière dans le cadre', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  for (const rotation of [90, -90, 13]) {
    const ratios = [];
    for (const zoom of [1, 2]) {
      await renderCrop('original', { rotation, zoom }, 720);
      const canvas = canvases.at(-1), [, , , w, h] = canvas.draw;
      ratios.push((Math.abs(Math.cos(canvas.angle)) * w + Math.abs(Math.sin(canvas.angle)) * h) / canvas.width);
    }
    assert.ok(Math.abs(ratios[1] / ratios[0] - 2) < 1e-8);
  }
});

for (const [width, height] of [[1200, 1800], [1800, 1200], [1200, 1200], [1920, 480], [1600, 1000]]) {
  test(`plein cadre pivoté ${width}×${height} : aucun coin vide au zoom et aux positions extrêmes`, async t => {
    const { canvases } = graphics(t, width, height);
    for (const rotation of [-180, -179, -90, -45, -1, 1, 17, 45, 90, 179, 180]) {
      for (const zoom of [1, 1.5, 3]) for (const x of [0, 50, 100]) for (const y of [0, 50, 100]) {
        await renderCrop('original', { mode: 'cover', rotation, zoom, x, y });
        const canvas = canvases.at(-1), [, , , w, h] = canvas.draw;
        const [cx, cy] = canvas.center, c = Math.cos(canvas.angle), s = Math.sin(canvas.angle);
        assert.ok(Math.abs(w / h - width / height) < 1e-10);
        for (const px of [0, canvas.width]) for (const py of [0, canvas.height]) {
          const u = c * (px - cx) + s * (py - cy), v = -s * (px - cx) + c * (py - cy);
          assert.ok(Math.abs(u) <= w / 2 + 1e-7, `coin horizontal ${rotation}, ${zoom}, ${x}, ${y}`);
          assert.ok(Math.abs(v) <= h / 2 + 1e-7, `coin vertical ${rotation}, ${zoom}, ${x}, ${y}`);
        }
      }
    }
  });
}

test('rotation : cohérence géométrique de l’aperçu et de l’export', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  for (const mode of ['contain', 'cover']) for (const rotation of [-90, 13, 180]) {
    for (const zoom of [1, 2.5]) {
      const geometries = [];
      for (const maxWidth of [720, 1920]) {
        await renderCrop('original', { mode, rotation, zoom, x: 10, y: 85 }, maxWidth);
        const c = canvases.at(-1);
        geometries.push([c.center[0] / c.width, c.center[1] / c.height, c.draw[3] / c.width, c.draw[4] / c.height]);
      }
      geometries[0].forEach((v, i) => assert.ok(Math.abs(v - geometries[1][i]) < 0.004));
    }
  }
});

test('rotation non cumulative : changements de mode et retour à zéro repartent de la base', async t => {
  const { images, canvases } = graphics(t, 1200, 1800);
  for (const rotation of [90, 180, -90]) {
    for (const mode of ['contain', 'cover']) await renderCrop('base', { mode, rotation, zoom: 2 });
  }
  assert.equal(await renderCrop('base', { rotation: 0 }), 'base');
  assert.equal(canvases.length, 6);
  assert.ok(images.every(image => image.src === 'base'));
});

test('rotation d’une image minuscule : dimensions et calculs valides', async t => {
  const { canvases } = graphics(t, 1, 1);
  for (const mode of ['contain', 'cover']) for (const rotation of [90, 45, 180]) {
    await renderCrop('base', { mode, rotation, zoom: 3, x: 100, y: 0 });
    const canvas = canvases.at(-1);
    assert.ok(canvas.width >= 1 && canvas.height >= 1);
    assert.ok([...canvas.center, ...canvas.draw.slice(1)].every(Number.isFinite));
  }
});

test('portrait : le zoom agrandit l’image dans le cadre et réduit réellement les bandes latérales', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  const widths = [], margins = [];
  for (const zoom of [1.05, 1.5, 2, 2.4, 3]) {
    await renderCrop('original', { mode: 'contain', zoom, x: 50, y: 50 }, 720);
    const canvas = canvases.at(-1), [, dx, dy, dw, dh] = canvas.draw;
    assert.equal(canvas.width, 720); assert.equal(canvas.height, 450);
    assert.ok(Math.abs(dw - 300 * zoom) < 1e-8);
    assert.ok(Math.abs(dh - 450 * zoom) < 1e-8);
    assert.ok(Math.abs(dx - (720 - dw) / 2) < 1e-8);
    assert.ok(Math.abs(dy - (450 - dh) / 2) < 1e-8);
    assert.deepEqual(canvas.fill, { color: '#000000', bounds: [0, 0, 720, 450] });
    widths.push(Math.min(720, dw)); margins.push(Math.max(0, dx));
  }
  assert.deepEqual(widths, [315, 450, 600, 720, 720]);
  assert.deepEqual(margins, [202.5, 135, 60, 0, 0]);
});

test('portrait : déplacement dans les marges même à 1x, puis dans la photo agrandie', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  for (const zoom of [1, 2, 3]) {
    for (const x of [0, 100]) {
      await renderCrop('original', { mode: 'contain', zoom, x, y: 50 }, 720);
      const [, dx, , dw] = canvases.at(-1).draw;
      assert.equal(dw, 300 * zoom);
      assert.equal(dx, (720 - dw) * x / 100);
    }
  }
});

for (const [name, width, height] of [['portrait', 1200, 1800], ['paysage', 1800, 1200], ['carré', 1200, 1200], ['panorama', 1920, 480]]) {
  test(`zoom normal ${name} : proportions de la photo conservées dans une composition 16:10`, async t => {
    const { canvases } = graphics(t, width, height);
    for (const zoom of [1.05, 1.5, 2, 3]) {
      for (const x of [0, 50, 100]) for (const y of [0, 50, 100]) {
        await renderCrop('original', { mode: 'contain', zoom, x, y });
        const canvas = canvases.at(-1), [, dx, dy, dw, dh] = canvas.draw;
        const scale = Math.min(canvas.width / width, canvas.height / height) * zoom;
        assert.ok(Math.abs(dw - width * scale) < 1e-8);
        assert.ok(Math.abs(dh - height * scale) < 1e-8);
        assert.ok(Math.abs(dw / dh - width / height) < 1e-8);
        assert.ok(Math.abs(dx - (canvas.width - dw) * x / 100) < 1e-8);
        assert.ok(Math.abs(dy - (canvas.height - dh) * y / 100) < 1e-8);
        assert.ok(Math.abs(canvas.height - canvas.width / 1.6) <= 0.5);
        assert.ok(canvas.width <= 1920);
        assert.ok(dx <= canvas.width && dy <= canvas.height && dx + dw >= 0 && dy + dh >= 0);
        assert.deepEqual(canvas.fill, { color: '#000000', bounds: [0, 0, canvas.width, canvas.height] });
      }
    }
  });
}

test('portrait : aperçu et JPEG destiné au cadre conservent la même occupation de l’écran', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  const settings = { mode: 'contain', zoom: 2, x: 50, y: 50 };
  assert.equal(await renderCrop('original', settings, 720), 'data:image/jpeg;mock,720x450');
  assert.equal(await renderCrop('original', settings), 'data:image/jpeg;mock,1440x900');
  const normalized = canvas => canvas.draw.slice(1).map((value, i) => value / (i % 2 ? canvas.height : canvas.width));
  assert.deepEqual(normalized(canvases[0]), normalized(canvases[1]));
  // Android uses FIT_CENTER on the final JPEG. On its 1280x800 frame the
  // visible portrait must grow from 533px to 1067px, not stay at 533px.
  const saved = canvases[1], displayScale = Math.min(1280 / saved.width, 800 / saved.height);
  const displayedPhotoWidth = saved.draw[3] * displayScale;
  assert.ok(Math.abs(displayedPhotoWidth - 1066.6666666666667) < 1e-8);
  assert.ok(Math.abs(displayedPhotoWidth / (1200 * 800 / 1800) - 2) < 1e-8);
});

for (const [width, height] of [[1200, 1800], [1800, 1200], [1200, 1200], [1920, 480], [1600, 1000]]) {
  test(`plein cadre ${width}×${height} : résultats identiques à l’algorithme précédent`, async t => {
    const { canvases } = graphics(t, width, height);
    for (const zoom of [1, 1.05, 1.5, 2, 3]) {
      for (const x of [0, 50, 100]) for (const y of [0, 50, 100]) for (const maxWidth of [720, 1920]) {
        await renderCrop('original', { mode: 'cover', zoom, x, y }, maxWidth);
        const cropWidth = Math.min(width, height * 1.6) / zoom, cropHeight = cropWidth / 1.6;
        const outputWidth = Math.round(Math.min(maxWidth, cropWidth)), outputHeight = Math.round(outputWidth / 1.6);
        assert.deepEqual(canvases.at(-1).draw.slice(1), [
          (width - cropWidth) * x / 100, (height - cropHeight) * y / 100,
          cropWidth, cropHeight, 0, 0, outputWidth, outputHeight
        ]);
      }
    }
  });
}

test('changer de mode et revenir à 1x repart toujours de la photo de base', async t => {
  const { images, canvases } = graphics(t, 1200, 1800);
  const settings = { zoom: 2, x: 100, y: 0 };
  await renderCrop('original', { ...settings, mode: 'cover' });
  await renderCrop('original', { ...settings, mode: 'contain' });
  await renderCrop('original', { ...settings, mode: 'cover' });
  assert.deepEqual(canvases[0].draw.slice(1), canvases[2].draw.slice(1));
  assert.equal(canvases[0].height, 375); assert.equal(canvases[1].height, 900); assert.equal(canvases[1].width, 1440);
  assert.ok(images.every(image => image.src === 'original'));
  assert.equal(await renderCrop('original', { mode: 'contain', zoom: 1, x: 50, y: 50 }), 'original');
});

test('une image minuscule garde un canevas valide après zoom', async t => {
  const { canvases } = graphics(t, 1, 1);
  await renderCrop('original', { mode: 'contain', zoom: 3, x: 100, y: 100 });
  assert.equal(canvases[0].width, 1); assert.equal(canvases[0].height, 1);
});

test('une erreur de décodage est remontée sans résultat de recadrage trompeur', async t => {
  const { canvases } = graphics(t, 1200, 1800);
  globalThis.Image.prototype.decode = async () => { throw new Error('decode_failed'); };
  await assert.rejects(renderCrop('broken', { mode: 'contain', zoom: 2 }), /decode_failed/);
  assert.equal(canvases.length, 0);
});
