# VoklFlow

**Voice dictation for macOS and Windows** · A product by [Sochworks Studios](https://sochworks.site/)

Hold your talk key, speak, and release to paste the transcript at your cursor. Use Groq for cloud transcription or run Whisper locally with your own model.

![VoklFlow in dark mode with the talk button, writing styles and recent dictations](docs/home-dark.png)

[Light mode](docs/home-light.png) · [Sidebar hidden](docs/home-collapsed.png) · [Run from source](#run-from-source) · [First dictation](#first-dictation)

## What you can do

- **Dictate hands-free.** Double-tap the talk key to keep recording. Tap once more to stop.
- **Edit by voice.** With Groq configured, select text in another app and say “Hey VoklFlow, make this more formal.”
- **Choose a writing style.** Switch between Clean, Email, Chat, AI prompt, Notes, Custom and Raw.
- **Personalize the transcript.** Add spellings to Dictionary, expand phrases with Snippets, or say “new line” and “new paragraph.”
- **Review your work.** Copy or delete past dictations in History. Check recording time and estimated Groq usage in Settings.

## Run from source

This repository contains source code. If you already have a packaged copy, skip to [Install a packaged build](#install-a-packaged-build).

| Platform | Requirements |
| --- | --- |
| macOS on Apple silicon | Git, Node.js 22 with npm and Node headers, Xcode Command Line Tools |
| Windows x64 | Git, Node.js 22 with npm, Windows PowerShell and curl |

On Mac, run `xcode-select --install` if the command line tools are missing. Use an arm64 Node installation. If the compiler cannot find `node_api.h`, set `NODE_INCLUDE_DIR` to its containing directory. If you use nvm, run `nvm install` from the repository directory before installing dependencies.

```sh
git clone https://github.com/SrishantKumar/VoklFlow.git
cd VoklFlow
npm ci
npm start
```

The first install downloads Electron. On macOS, the start script also compiles the native talk-key helper. Open the app through `npm start` so the desktop features are available.

## Install a packaged build

- **Mac** — Open `VoklFlow-macOS.dmg`, drag VoklFlow into Applications, then launch it there. The build is ad hoc signed and has no Apple notarization.
- **Windows** — Extract the entire `VoklFlow-Windows.zip` and run `VoklFlow.exe` from the extracted folder. Keep its supporting files together. The Windows build is unsigned.

When upgrading from the earlier spelling, quit the previous app first. On first launch, VoklFlow copies the previous settings and history if no new profile exists. The original stays in place. You may need to grant macOS permissions again.

## First dictation

1. Open **Settings** and select your microphone. On Mac, click **Grant access**. Allow Microphone for recording and Accessibility for global shortcuts and automatic paste. Check both under **System Settings → Privacy & Security** if prompted. On Windows, allow desktop apps to use the microphone.
2. Choose a speech engine below. For your first test, leave **Paste into the original app** enabled.
3. Place the cursor in a blank note. Hold the default talk key, say “Meeting notes, new line, review the draft” and release. The transcript should appear in the note and in History.

| Action | macOS | Windows |
| --- | --- | --- |
| Hold to dictate | Left Control + Left Option | Left Ctrl + Left Alt |
| Show or hide sidebar | ⌘B | Ctrl+B |
| Quit after closing the window | Menu bar icon → Quit | System tray icon → Quit |

To change the shortcut, click **Settings → Talk key** and press your preferred key or combination. A bound key may stop typing normally while the app is running. The sidebar button in the upper left remembers your preference on desktop.

### Dictate in another app

1. Keep VoklFlow running. You can close its main window.
2. Click in an editable field, such as a WhatsApp draft, a note, an email body, or a chat composer.
3. Hold the talk key, speak, then release. Keep the text field focused until transcription finishes. Review the draft before sending.

Choose **Floating mic** on Home or **Floating microphone** in the tray menu. On macOS, click in your text field, hold **Space** until you see **Listening**, speak, then release to insert the transcript. A quick tap still types a space. Close the floating mic with × to turn off this extra shortcut. Leave your regular talk key set to its default if you want to keep typing spaces normally.

Drag the six-dot handle to move the floating mic. VoklFlow remembers its position when you reopen it. For mouse control, click the floating microphone to start and click again to stop.

On macOS, clicking the floating mic returns focus to your editor automatically. Starting from Home returns you to the last active app and shows the floating stop button. VoklFlow checks the destination before requesting paste. If it detects a focus change or cannot target the app, use **⌘V** or **Ctrl+V** to paste the copy. Some apps expose one shared editor for multiple conversations or block synthetic input. Keep the same conversation open. Avoid password fields. A paste request cannot guarantee the receiving app accepted it.

Voice-triggered Enter is off by default. The optional **Allow “press Enter”** setting may send a message when your dictation ends in “press enter” or “hit enter.”

### Groq

Create a key at [Groq Console](https://console.groq.com/keys). Choose **Cloud Whisper via Groq**, paste the key into **Groq API key**, and click outside the field to save. This mode needs internet access. Usage limits depend on your Groq account.

### Local Whisper

Install [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and download a compatible model. Choose **Local Whisper** and enter a command that prints the transcript to standard output. VoklFlow substitutes the recorded 16 kHz WAV path for `{file}`. Keep the quotes around the placeholder and adjust the paths for your machine.

**macOS example**

```sh
/opt/homebrew/bin/whisper-cli -m "$HOME/whisper/ggml-base.en.bin" -f "{file}" -nt -np
```

**Windows example**

```bat
"C:\whisper\whisper-cli.exe" -m "%USERPROFILE%\whisper\ggml-base.en.bin" -f "{file}" -nt -np
```

Only use commands you trust. Local transcription works without a Groq key. AI rewriting and Command Mode require Groq.

## Build packages

Run these after `npm ci`. Outputs go into the ignored `dist/` directory.

| Command | Output |
| --- | --- |
| `npm run dist:mac` on Apple silicon | `VoklFlow-macOS.dmg` |
| `npm run dist:win` | `VoklFlow-Windows.zip` for Windows x64 |
| `npm run dist:installer` on Windows | Windows NSIS installer |

## Data and privacy

Settings, history, the API key and working files can remain on disk in plaintext. Use **Settings → Open VoklFlow folder** to inspect them. The default folder is `~/.voklflow` on Mac or `%USERPROFILE%\.voklflow` on Windows. Keep it private.

Groq transcription sends audio and dictionary hints to Groq. AI editing may also send transcripts, dictionary entries and selected text. For offline transcription, choose a local command that runs entirely on your device. Automatic paste replaces the clipboard contents.

## Troubleshooting

- **The talk key does nothing.** Check the shortcut and engine in Settings. On Mac, confirm Accessibility access for the copy you launched and reopen it. In development, the permission may appear under Electron.
- **Text appears in History but not in another app.** Check automatic paste, click **Test paste in 3s**, and focus a blank note before the timer ends.
- **The microphone is missing.** Select **Refresh microphones**, check system permissions, then try the system default.
- **Electron fails to install.** Check `node --version`, switch to Node.js 22, and rerun `npm ci` with install scripts enabled.


## Cross-app test on macOS

Run `npm run test:cross-app` in a desktop session with Accessibility access for Electron. Keep the temporary draft focused during the test. The test uses synthetic audio and a local transcript stub. It clicks the floating mic with macOS mouse events, checks insertion from both the floating and Home microphones in a separate AppKit editor, and verifies clipboard fallback when focus changes. It temporarily replaces the clipboard and restores plain text only.
