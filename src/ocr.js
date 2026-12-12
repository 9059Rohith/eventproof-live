import { createWorker } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import language from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
export async function readPoster(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5e6)
    throw Error('Use a PNG, JPEG or WebP under 5 MB.');
  const bitmap = await createImageBitmap(file);
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > 16000000) throw Error('Use a poster under 16 megapixels.');
  const response = await fetch(language);
  if (!response.ok) throw new Error('The poster model could not be downloaded. Retry the upload.');
  const data = await response.arrayBuffer();
  const worker = await createWorker([{ code: 'eng', data: new Uint8Array(data) }], 1, {
    workerPath: new URL(workerPath, location.origin).href,
    corePath: new URL(corePath, location.origin).href,
  });
  try {
    return (await worker.recognize(file)).data.text.trim().slice(0, 12000);
  } finally {
    await worker.terminate();
  }
}
