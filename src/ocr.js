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
  const worker = await createWorker('eng', 1, {
    langPath: new URL('.', new URL(language, location.origin)).href,
    workerPath: new URL(workerPath, location.origin).href,
    corePath: new URL(corePath, location.origin).href,
  });
  try {
    const { data } = await worker.recognize(file, {}, { text: true, blocks: true });
    const originalText = data.text.trim();
    if (!originalText)
      throw Error('No English text was recognized. Try a clearer crop or paste the announcement.');
    if (originalText.length > 12000)
      throw Error(
        'Crop the poster to its arrival instructions and try again (12,000 characters maximum).',
      );
    const lines = (data.blocks || []).flatMap((block) => block.paragraphs.flatMap((p) => p.lines));
    const lowConfidence = lines
      .map((item, i) => ({
        line: i + 1,
        text: item.text.trim().slice(0, 200),
        confidence: Math.round(item.confidence),
      }))
      .filter((item) => Number.isFinite(item.confidence) && item.confidence < 80)
      .slice(0, 20);
    const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const sha256 = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    );
    return {
      name: file.name.slice(0, 180),
      sha256,
      method: 'Tesseract English OCR',
      originalText,
      lowConfidence,
    };
  } finally {
    await worker.terminate();
  }
}
