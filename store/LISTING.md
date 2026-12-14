# Chrome Web Store listing: copy and paste into the Developer Dashboard

Upload file: `whisper-dictation.zip` (run `npm run build` first).
Images: `store/` (icon 128x128, screenshots 1280x800, small promo tile 440x280).

## Store listing tab

**Name** (from the manifest): Whisper Dictation

**Summary** (132 chars max):
Private voice typing for any text box. Press Alt+Shift+D and talk. Whisper runs on your computer, so your voice never leaves it.

**Category:** Tools (or Workflow & Planning)
**Language:** English

**Description:**

Dictate into any text box on any website with OpenAI's Whisper speech recognition,
running entirely on your own computer.

HOW IT WORKS
• Click into a text box, press Alt+Shift+D, and talk.
• Press Alt+Shift+D again. A moment later your words appear at the cursor, with
  punctuation and numbers written out ("Engine 2 arrived at 1430").
• A high beep means it's listening, a low beep means it stopped. The toolbar icon
  shows REC while recording.

PRIVATE BY DESIGN
• Speech-to-text runs on your computer. No audio or text is ever sent anywhere.
• No account, no subscription, no API key, no tracking.
• The speech model downloads once (75 MB) and then works from Chrome's cache.

BUILT FOR REAL WORK
• Works in plain text boxes and rich-text editors, including forms inside frames.
• Keeps the page's undo (Ctrl+Z), and works with modern web apps.
• Handles long dictations.
• Never loses a dictation: if no text box has focus, the text goes to your clipboard.
• Two models: Standard (fast) and Accurate (better with names and jargon).
• Change the shortcut at chrome://extensions/shortcuts.

## Privacy practices tab

**Single purpose:**
Turn the user's speech into text and type it into the text box they are using. Recording
only happens between two presses of the user's shortcut.

**Permission justifications:**
- `offscreen`: Recording the microphone and running the speech model need a page; the
  extension's background service worker can't use the microphone.
- `scripting`: Inserts the dictated text at the cursor in the page the user is typing in.
- `storage`: Saves the model choice and the last dictation's timing, locally only.
- `activeTab`: Gives access to the current tab when the user presses the shortcut or
  clicks the toolbar button.
- Host permission `<all_urls>`: Many forms (report systems, webmail, CRMs) put their text
  box inside a frame from a different domain. Inserting into those frames needs host
  access. The extension reads nothing from pages; it only types the user's own dictated
  text at their cursor.
- Remote code: **No.** All code, including the speech engine, is bundled in the package.
  Only the model's weight files (data, not code) download from huggingface.co.

**Data usage:** check **none** of the data-collection boxes. Audio is processed on the
device and never collected or transmitted. Then certify:
- I do not sell or transfer user data to third parties: yes
- I do not use or transfer user data for purposes unrelated to the single purpose: yes
- I do not use or transfer user data to determine creditworthiness: yes

**Privacy policy URL:** https://github.com/so-spoked/chrome-dictation/blob/main/PRIVACY.md

## Distribution tab

**Visibility:** Unlisted. Only people with the link can install it. Send the link to
the station computers, or force-install it by ID with Chrome policy.
