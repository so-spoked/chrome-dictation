// Setup page: grants the microphone to the extension (the offscreen recorder can't
// ask by itself), picks the model, and shows how the last dictation went.

const $ = (id) => document.getElementById(id)

async function micState() {
  try {
    const p = await navigator.permissions.query({ name: 'microphone' })
    return p.state
  } catch {
    return 'prompt'
  }
}

async function showMic() {
  const s = await micState()
  $('micStatus').innerHTML =
    s === 'granted' ? '<span class="ok">✓ Microphone allowed.</span>'
    : s === 'denied' ? '<span class="bad">Microphone blocked. Click the lock icon in the address bar, allow the microphone, then reload this page.</span>'
    : 'Click the button and choose <b>Allow</b> so dictation can hear you.'
  $('micBtn').style.display = s === 'granted' ? 'none' : ''
}

$('micBtn').onclick = async () => {
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true })
    st.getTracks().forEach((t) => t.stop())
  } catch {}
  showMic()
}

$('shortcuts').onclick = (e) => {
  e.preventDefault()
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })
}

chrome.commands.getAll().then((cmds) => {
  const c = cmds.find((c) => c.name === 'toggle-dictation')
  $('key').textContent = c?.shortcut || 'your shortcut (not set)'
})

async function showModel() {
  const { model = 'base' } = await chrome.storage.sync.get('model')
  document.querySelector(`input[value="${model}"]`).checked = true
  const { ready, error } = await chrome.storage.local.get(['ready', 'error'])
  $('modelStatus').textContent = error
    ? `Problem loading the model: ${error}`
    : ready
    ? `Loaded: ${ready.model === 'small' ? 'Accurate' : 'Standard'} on ${ready.device === 'webgpu' ? 'the graphics chip (WebGPU)' : 'the processor (WebAssembly)'}.`
    : 'Downloading the model (one time)…'
}

for (const r of document.querySelectorAll('input[name=model]')) {
  r.onchange = async () => {
    await chrome.storage.sync.set({ model: r.value })
    await chrome.storage.local.remove('ready')
    showModel()
    chrome.runtime.sendMessage({ to: 'offscreen', type: 'reload' }).catch(() => {})
  }
}

async function showLast() {
  const { last } = await chrome.storage.local.get('last')
  if (!last) return
  $('last').textContent = `Last: ${(last.audioMs / 1000).toFixed(1)} s of speech written in ${(last.ms / 1000).toFixed(1)} s (${last.model}, ${last.device}).`
}

chrome.storage.onChanged.addListener(() => { showModel(); showLast() })
showMic(); showModel(); showLast()
if (location.search.includes('mic=1')) $('micStatus').scrollIntoView()
