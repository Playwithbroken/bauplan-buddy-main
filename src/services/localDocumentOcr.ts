export async function createLocalDocumentOcr() {
  const tesseract = await import('tesseract.js');
  const assetBaseUrl = new URL('ocr/', document.baseURI).toString();
  let rejectStartup: ((reason: unknown) => void) | undefined;
  const startupError = new Promise<never>((_, reject) => { rejectStartup = reject; });
  const starting = tesseract.createWorker('deu', tesseract.OEM.LSTM_ONLY, {
    workerPath: `${assetBaseUrl}worker.min.js`, corePath: assetBaseUrl, langPath: assetBaseUrl,
    workerBlobURL: false, gzip: true,
    // Language initialization errors can arrive here before createWorker returns a worker.
    errorHandler: reason => rejectStartup?.(reason),
  });
  const worker = await Promise.race([starting, startupError]).finally(() => { rejectStartup = undefined; });
  try {
    await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
    return worker;
  } catch (error) {
    await worker.terminate();
    throw error;
  }
}
