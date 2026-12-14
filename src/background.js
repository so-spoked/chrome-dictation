// Service worker: the keyboard shortcut and toolbar button start/stop dictation.
// Recording and Whisper run in an offscreen document (a service worker can't use the
// microphone); the finished text is typed into the focused box of the tab you started in.

const OFFSCREEN = 'offscreen.html'
// The service worker can be shut down mid-dictation, so the target tab lives in session storage.
const setTarget = (id) => chrome.storage.session.set({ targetTabId: id })
const getTarget = async () => (await chrome.storage.session.get('targetTabId')).targetTabId ?? null

async function ensureOffscreen() {
  const have = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })
  if (have.length) return
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN,
      reasons: ['USER_MEDIA', 'CLIPBOARD'],
      justification: 'Record the microphone and run Whisper speech-to-text on this computer.',
    })
  } catch (e) {
    // Two callers racing: the other one created it.
    if (!String(e).includes('single offscreen')) throw e
  }
}

function badge(text, color) {
  chrome.action.setBadgeText({ text })
  if (color) chrome.action.setBadgeBackgroundColor({ color })
}

async function toggle() {
  await ensureOffscreen()
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  const reply = await chrome.runtime.sendMessage({ to: 'offscreen', type: 'toggle' })
  if (reply?.state === 'recording') await setTarget(tab?.id ?? null)
  return reply
}
// Exposed for testing from DevTools / automation.
self.toggle = toggle

chrome.commands.onCommand.addListener(cmd => {
  if (cmd === 'toggle-dictation') void toggle()
})
chrome.action.onClicked.addListener(() => void toggle())

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: 'setup.html?first=1' })
  await ensureOffscreen() // starts loading the model right away
})
chrome.runtime.onStartup.addListener(() => void ensureOffscreen())

// Runs inside every frame of the page; only the frame that has focus and an editable
// element types the text. Returns true when it inserted.
function insertText(text) {
  if (!document.hasFocus()) return false
  let el = document.activeElement
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
  if (!el || el.tagName === 'IFRAME' || el.tagName === 'FRAME') return false
  const textInput =
    el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' && /^(text|search|email|url|tel|)$/i.test(el.getAttribute('type') || ''))
  if (!textInput && !el.isContentEditable) return false
  if (el.readOnly || el.disabled) return false

  // Add a space if we're continuing right after a word.
  let before = ''
  if (textInput) before = el.value.slice(0, el.selectionStart ?? el.value.length)
  else {
    // Text from the start of the editor up to the caret, wherever the caret sits.
    const sel = getSelection()
    if (sel.rangeCount) {
      const r = sel.getRangeAt(0).cloneRange()
      r.collapse(true)
      r.setStart(el, 0)
      before = r.toString()
    }
  }
  const t = (before && !/\s$/.test(before) ? ' ' : '') + text

  // insertText keeps the page's undo history and works with React/Angular forms.
  if (document.execCommand('insertText', false, t)) return true
  if (textInput) {
    const s = el.selectionStart ?? el.value.length
    el.setRangeText(t, s, el.selectionEnd ?? s, 'end')
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: t }))
    return true
  }
  return false
}

async function deliver(text) {
  let inserted = false
  const targetTabId = await getTarget()
  if (targetTabId != null && text) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: targetTabId, allFrames: true },
        func: insertText,
        args: [text],
      })
      inserted = results.some(r => r.result === true)
    } catch (e) {
      console.warn('insert failed', e) // e.g. chrome:// pages, Web Store
    }
  }
  if (!inserted && text) {
    // Never lose a dictation: put it on the clipboard instead.
    await chrome.runtime.sendMessage({ to: 'offscreen', type: 'copy', text })
    badge('COPY', '#555')
    setTimeout(() => badge(''), 4000)
  } else badge('')
  return inserted
}

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (msg.to !== 'background') return
  if (msg.type === 'settings') {
    chrome.storage.sync.get(['model', 'device']).then(send)
    return true
  }
  if (msg.type === 'ready') {
    chrome.storage.local.set({ ready: { model: msg.model, device: msg.device, at: Date.now() } })
    chrome.storage.local.remove('error')
    return
  }
  if (msg.type === 'status') {
    if (msg.state === 'error') chrome.storage.local.set({ error: msg.error || 'unknown error' })
    if (msg.state === 'recording') badge('REC', '#d00')
    else if (msg.state === 'transcribing') badge('...', '#d80')
    else if (msg.state === 'loading') badge('LOAD', '#06c')
    else if (msg.state === 'error') badge('ERR', '#000')
    else badge('')
    if (msg.state === 'needs-mic') chrome.tabs.create({ url: 'setup.html?mic=1' })
  } else if (msg.type === 'result') {
    deliver(msg.text).then(inserted => {
      chrome.storage.local.set({ last: { text: msg.text, ms: msg.ms, audioMs: msg.audioMs, device: msg.device, model: msg.model, inserted, at: Date.now() } })
      send({ inserted })
    })
    return true
  }
})
