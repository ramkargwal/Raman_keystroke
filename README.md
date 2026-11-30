# Keystroke Speed Test

A fast, distraction-free typing speed test built with React, TypeScript, and Vite. Practice with random words, choose from a built-in library of curated paragraphs, or add your own custom paragraphs in single or bulk formats.

---

## Features

### 1. Flexible Practice Modes & Paragraph Library
- **Paragraph Selector Dropdown**: Switch effortlessly between **Random words**, 10+ built-in themed paragraphs, or your own custom paragraphs directly from the top navigation bar.
- **Name + Paragraph Adder**: Open the **Add paragraph** modal (`+` icon) to save named paragraphs to your browser library and immediately practice them.
- **Bulk Format Paragraph Importer**: Add multiple paragraphs at once using a simple markdown-style format:
  ```text
  # Paragraph Name 1
  Your first paragraph text goes here...

  # Paragraph Name 2
  Your second paragraph text goes here...
  ```
  *(Also supports `Paragraph Name :: Paragraph text` format or manual additions in `src/paragraphs.ts`.)*
- **Quick Custom Text**: Paste one-off practice passages without saving them to the permanent list.

### 2. Configurable Test Durations
- Select test lengths from a compact dropdown menu: **15s**, **30s**, **60s**, **2m**, **5m**, **10m**, or **15m**.

### 3. Instant Top-Bar Controls & Customization
Quick-access icon buttons in the header (also synced with the full **Settings** modal):
- **Restart Test**: Instantly reset and refocus the test even in the middle of a run (or press `Esc`).
- **Theme Toggle**: Switch between **Dark**, **Light**, and **System** themes.
- **Error Highlight Toggle**: Turn red error highlighting on or off while typing continues smoothly without blocking.
- **Backspace Mode**: Toggle Backspace support (**On / Anywhere**, **Current word**, or **Off**).
- **Key Sounds**: Enable or disable synthesized mechanical key clicks and error tones powered by the Web Audio API.
- **Text Size**: Cycle through **Small (`S`)**, **Medium (`M`)**, and **Large (`L`)** font sizes.
- **Cursor Style**: Cycle between **Underline** (default), **Line**, and **Block** carets.
- **Reset to Defaults**: Restore all settings to defaults and switch back to **Random words** with one click.
- **Full Screen Mode**: Toggle distraction-free full-screen typing.

### 4. Additional Typing Modifiers
- **Block on Error**: Optional setting requiring the correct key before advancing the cursor.
- **Space Skips Word**: Jump to the next word by pressing `Space` mid-word.
- **Random Word Decorators**: Mix in **Punctuation**, **Numbers**, and **Capital letters** when practicing in Random words mode.
- **Distraction-Free Live Mode**: Optionally hide live WPM, Accuracy, and Error counters while typing so only the countdown timer remains visible.

### 5. Detailed Post-Test Analytics
- **Headline Metrics**:
  - **Net WPM** with personal best tracking per duration.
  - **Accuracy (%)** with automatic performance remarks (*Excellent*, *Very good*, *Good*, *Fair — keep practicing*, *Needs improvement*, *Focus on accuracy*).
  - **Total Errors** (including corrected errors) alongside the count of errors **left uncorrected**.
- **Breakdown Panel**: Displays **Gross speed (WPM)**, **Mistakes per minute**, **Net WPM**, **Total strokes**, **Total words**, and **Test length**.
- **Performance Chart**: Interactive SVG area/line chart plotting Net WPM second-by-second across the entire test duration.

---

## Local Development

```bash
# Install dependencies
npm install --legacy-peer-deps

# Start development server on port 3000
npm run dev

# Build for production
npm run build
```

---

## GitHub Pages Deployment

This project is pre-configured for automated deployment to **GitHub Pages**:
1. `vite.config.ts` uses `base: './'` so all asset paths resolve relatively without blank-screen issues.
2. Push your code to the `main` or `master` branch on GitHub.
3. In your GitHub repository, go to **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
4. The workflow in `.github/workflows/deploy.yml` will automatically install dependencies with `npm install --legacy-peer-deps`, build the production bundle, and deploy `./dist` to GitHub Pages.
