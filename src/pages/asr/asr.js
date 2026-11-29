// DrYAE 1.7.3 — sous-titres instantanés : reconnaissance de la parole sur le PC (Whisper, modèle « tiny »,
// transformers.js et ONNX Runtime). Cette page tourne dans une fenêtre cachée ; le son n'est jamais envoyé ailleurs.
import { pipeline, env } from './tf/transformers.web.min.js';
env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = new URL('./models/', location.href).href; env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = new URL('./ort/', location.href).href; env.backends.onnx.wasm.numThreads = 1; env.backends.onnx.wasm.proxy = false;
// un modèle chargé à la fois (« rapide » ou « précis »)
let cur = '', asr = null, loading = null;
async function ready(model) {
  if (asr && cur === model) return asr;
  if (!loading || cur !== model) { cur = model; asr = null; loading = pipeline('automatic-speech-recognition', model, { dtype: 'q8', device: 'wasm' }).then(p => (asr = p)); }
  return loading;
}
window.asrHost.onJob(async ({ id, audio, lang, model }) => {
  try {
    const p = await ready(model || 'Xenova/whisper-tiny');
    const o = { task: 'transcribe', return_timestamps: false };
    if (lang) o.language = lang;
    const r = await p(new Float32Array(audio), o);
    window.asrHost.done(id, { text: String((r && r.text) || '').trim() });
  } catch (e) { loading = null; window.asrHost.done(id, { error: String(e && e.message || e) }); }
});
window.asrHost.ready();
