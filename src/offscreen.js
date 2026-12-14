// Offscreen document: records the microphone and runs Whisper locally with
// transformers.js (WebGPU when the computer has it, otherwise WebAssembly).

import { pipeline, env } from '@huggingface/transformers'

// MV3 forbids remote code: load the ONNX runtime from inside the extension.
env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('ort/')
env.allowLocalModels = false // model weights download once from Hugging Face, then stay cached

export const MODELS = {
  base: 'onnx-community/whisper-base.en',
  small: 'onnx-community/whisper-small.en',
}

let transcriber = null
let loadedKey = ''
let loading = null
let device = 'wasm'
let state = 'idle'
let recorder = null
let chunks = []
let stream = null
let startedAt = 0

const tell = (m) => chrome.runtime.sendMessage({ to: 'background', ...m }).catch(() => {})
function setState(s, extra = {}) {
  state = s
  tell({ type: 'status', state: s, ...extra })
}

async function pickDevice() {
  try {
    // Some machines never answer; don't let that stall loading.
    const timeout = new Promise((r) => setTimeout(() => r(null), 5000))
    if (navigator.gpu && (await Promise.race([navigator.gpu.requestAdapter(), timeout]))) return 'webgpu'
  } catch {}
  return 'wasm'
}

// Offscreen documents only get chrome.runtime, not chrome.storage: ask the background.
async function settings() {
  const s = (await chrome.runtime.sendMessage({ to: 'background', type: 'settings' })) || {}
  return { model: MODELS[s.model] ? s.model : 'base', pref: s.device || 'auto' }
}

async function load() {
  const { model, pref } = await settings()
  const want = pref === 'auto' ? await pickDevice() : pref
  const key = `${model}/${want}`
  if (transcriber && loadedKey === key) return transcriber
  if (loading) return loading
  loading = (async () => {
    if (state === 'idle') setState('loading')
    try {
      device = want
      transcriber = await pipeline('automatic-speech-recognition', MODELS[model], {
        device,
        dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
      })
    } catch (e) {
      if (device !== 'webgpu') throw e
      console.warn('WebGPU failed, falling back to WebAssembly', e)
      device = 'wasm'
      transcriber = await pipeline('automatic-speech-recognition', MODELS[model], { device, dtype: 'q8' })
    }
    loadedKey = `${model}/${want}`
    if (state === 'loading') setState('idle')
    tell({ type: 'ready', model, device })
    return transcriber
  })().finally(() => (loading = null))
  return loading
}

// Short tones so you know it heard the shortcut without looking.
function beep(freq) {
  const ctx = new AudioContext()
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.frequency.value = freq
  g.gain.setValueAtTime(0.15, ctx.currentTime)
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15)
  o.connect(g).connect(ctx.destination)
  o.start()
  o.stop(ctx.currentTime + 0.15)
  o.onended = () => ctx.close()
}

async function start() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
  } catch (e) {
    console.warn('mic', e)
    setState('needs-mic')
    setState('idle')
    return
  }
  chunks = []
  recorder = new MediaRecorder(stream)
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  recorder.start(250)
  startedAt = performance.now()
  beep(880)
  setState('recording')
  void load() // make sure the model is warm by the time you stop
}

async function stop() {
  const stopped = new Promise((r) => (recorder.onstop = r))
  recorder.stop()
  await stopped
  stream.getTracks().forEach((t) => t.stop())
  beep(660)
  const audioMs = performance.now() - startedAt
  setState('transcribing')
  try {
    // Decode the recording straight to 16 kHz mono, what Whisper expects.
    const buf = await new Blob(chunks).arrayBuffer()
    const ctx = new AudioContext({ sampleRate: 16000 })
    const audio = (await ctx.decodeAudioData(buf)).getChannelData(0)
    ctx.close()
    const t0 = performance.now()
    const asr = await load()
    const out = await asr(audio, { chunk_length_s: 30, stride_length_s: 5 })
    const text = clean(out.text)
    const { model } = await settings()
    setState('idle')
    tell({ type: 'result', text, ms: Math.round(performance.now() - t0), audioMs: Math.round(audioMs), device, model })
  } catch (e) {
    console.error(e)
    setState('error', { error: String(e) })
  }
}

/** Whisper's filler for silence and stray spacing. */
function clean(t) {
  t = (t || '').replace(/\s+/g, ' ').trim()
  if (/^[\[(].*[\])]$/.test(t)) return '' // "[BLANK_AUDIO]", "(silence)"
  return t
}

chrome.runtime.onMessage.addListener((msg, _s, send) => {
  if (msg.to !== 'offscreen') return
  if (msg.type === 'toggle') {
    if (state === 'recording') {
      void stop()
      send({ state: 'transcribing' })
    } else if (state === 'transcribing') {
      send({ state })
    } else {
      start().then(() => send({ state }))
      return true
    }
  } else if (msg.type === 'copy') {
    const ta = document.createElement('textarea')
    ta.value = msg.text
    document.body.append(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
    send({ ok: true })
  } else if (msg.type === 'reload') {
    transcriber = null
    loadedKey = ''
    load().then(() => send({ ok: true }), (e) => send({ error: String(e) }))
    return true
  }
})

load().catch((e) => setState('error', { error: String(e) }))
