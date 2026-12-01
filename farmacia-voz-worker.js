/* FarmácIA Voice Worker — Whisper Small multilíngue, inferência local no navegador.
 * O áudio nunca é enviado a um servidor. Os pesos são baixados do Hugging Face na primeira utilização
 * e armazenados no cache do navegador pelo Transformers.js.
 */
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

env.allowRemoteModels = true;
env.allowLocalModels = false;
env.useBrowserCache = true;
try {
  // Limita concorrência para reduzir pressão de memória e CPU em celulares modestos.
  env.backends.onnx.wasm.numThreads = 1;
} catch (_) {}

let transcriberPromise = null;
let busy = false;

function loadModel() {
  if (!transcriberPromise) {
    transcriberPromise = pipeline(
      'automatic-speech-recognition',
      'Xenova/whisper-small',
      { dtype: 'q8', device: 'wasm', progress_callback: (p) => {
        self.postMessage({ type: 'progress', progress: p });
      }}
    ).then((pipe) => {
      self.postMessage({ type: 'ready' });
      return pipe;
    }).catch((error) => {
      transcriberPromise = null;
      throw error;
    });
  }
  return transcriberPromise;
}

self.onmessage = async (event) => {
  const data = event.data || {};
  if (data.type === 'cancel') {
    self.postMessage({ type: 'cancelled' });
    return;
  }
  if (data.type === 'load') {
    try { await loadModel(); } catch (error) {
      self.postMessage({ type: 'error', message: String(error && error.message || error) });
    }
    return;
  }
  if (data.type !== 'transcribe' || busy) return;
  busy = true;
  try {
    const pipe = await loadModel();
    const audio = data.audio instanceof Float32Array
      ? data.audio
      : new Float32Array(data.audio);
    const result = await pipe(audio, {
      sampling_rate: 16000,
      language: 'portuguese',
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5
    });
    self.postMessage({ type: 'result', text: String(result && result.text || '').trim() });
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error && error.message || error) });
  } finally {
    busy = false;
  }
};
