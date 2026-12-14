# Chrome Dictation

The **Whisper Dictation** Chrome extension.

Press a shortcut, talk, press it again: your words are typed into whatever text box
has the cursor, on any website. Speech-to-text runs on the computer itself with
OpenAI's open-source Whisper model (via transformers.js), so no audio leaves the
machine and there is no account, key or cost.

## Install on a station computer

1. Download `whisper-dictation.zip` from the
   [latest release](https://github.com/so-spoked/chrome-dictation/releases/latest) and unzip
   it into a folder that will stay put (for example `C:\Tools\whisper-dictation`). Chrome
   loads it from there.
2. Open `chrome://extensions`, turn on **Developer mode** (top right), click
   **Load unpacked** and pick that folder.
3. A setup tab opens. Click **Allow microphone** and choose Allow.
4. Wait for "Loaded" under *Accuracy vs. speed*. The first time it downloads the model
   (75 MB for Standard, 250 MB for Accurate) from Hugging Face; after that it works
   from the cache.

Chrome shows a "developer mode extensions" notice at startup. That's normal for an
extension installed this way. To roll it out to every computer without that, publish
it as an unlisted Chrome Web Store item, or force-install it with Chrome policy.

## Use

- **Alt+Shift+D** starts and stops (change it at `chrome://extensions/shortcuts`).
  Clicking the toolbar icon does the same.
- High beep = listening, low beep = stopped. The icon shows **REC**, then **…** while
  it writes.
- If no text box had focus, the text goes to the clipboard and the icon shows **COPY**.
- Long dictations are fine; it handles them in 30-second pieces.

## Chrome Web Store

`store/LISTING.md` has every field for the Developer Dashboard (summary, description,
permission justifications, privacy answers), and `store/` has the icon, screenshots
and promo tile. Upload `whisper-dictation.zip` from `npm run build`. Privacy policy:
`PRIVACY.md`.

## Updating

Replace the folder's files with the new build, then click the reload arrow on the
extension's card at `chrome://extensions`. Chrome keeps running the old copy until you do.

## Build

```
npm install
npm run build      # -> dist/ (unpacked) and whisper-dictation.zip
```

## How it works

- `background.js`: shortcut and toolbar button, types the text into the focused field
  (all frames, shadow DOM, inputs, textareas and rich editors; keeps the page's undo).
- `offscreen.js`: records the mic and runs Whisper. Uses the graphics chip (WebGPU) when
  available, otherwise the processor (WebAssembly, multi-threaded).
- `setup.html`: microphone permission, model choice, last-dictation timing.
