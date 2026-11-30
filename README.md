# Raman keystroke

A fast, distraction-free typing speed test and practice application built with React, TypeScript, and Vite. Practice with live random Wikipedia articles, choose from a built-in library of curated paragraphs, or add your own custom paragraphs in single or bulk formats.

---

## How Typing Speed & Accuracy Are Calculated

**Raman keystroke** uses the standard international typing test specification where **1 standard word = 5 characters (keystrokes)**, including spaces and punctuation.

### 1. Elapsed Time in Minutes (`Minutes`)
The active typing duration is measured in seconds and converted to minutes (paused time is excluded):

$$\text{Minutes} = \frac{\max(\text{Elapsed Seconds}, 1)}{60}$$

### 2. Total Words Typed (`Words`)
Every character position advanced in the text counts as 1 stroke. The total number of standard words typed is:

$$\text{Total Words} = \frac{\text{Total Strokes}}{5}$$

### 3. Gross Typing Speed (`Gross WPM`)
**Gross WPM** measures your raw typing speed before subtracting any penalty for uncorrected errors:

$$\text{Gross WPM} = \frac{\text{Total Strokes} / 5}{\text{Minutes}} = \frac{\text{Total Strokes}}{5 \times \text{Minutes}}$$

### 4. Mistakes Per Minute (`MPM`)
Only errors that are currently left **uncorrected** (or blocked mistakes) count toward the speed penalty rate per minute:

$$\text{Mistakes Per Minute (MPM)} = \frac{\text{Uncorrected Mistakes}}{\text{Minutes}}$$

### 5. Net Typing Speed (`Net WPM`)
**Net WPM** is your true effective typing speed. It subtracts 1 WPM for each uncorrected mistake per minute and never drops below `0`:

$$\text{Net WPM} = \max\left(0,\ \text{Gross WPM} - \text{Mistakes Per Minute}\right)$$

> **Worked Example:**
> Suppose you take a **60-second** (`1.0 minute`) test and type **300 characters** (`60 words`) with **5 total errors**, of which you fixed **3** using Backspace and left **2 uncorrected**:
> - **Gross WPM** = `300 / (5 × 1.0)` = **60.0 WPM**
> - **Mistakes per minute** = `2 / 1.0` = **2.0 MPM**
> - **Net WPM** = `60.0 - 2.0` = **58 WPM**

### 6. Accuracy (`%`)
Accuracy reflects the percentage of correct keystrokes relative to total keystrokes pressed:

$$\text{Accuracy (\%)} = \max\left(0,\ \text{round}\left(\frac{\text{Total Keystrokes} - \text{Mistakes}}{\text{Total Keystrokes}} \times 100\right)\right)$$

#### Accuracy Remarks
| Accuracy Percentage | Performance Remark |
| :--- | :--- |
| **100%** | *Excellent* |
| **> 97% (98% – 99%)** | *Very good* |
| **> 90% (91% – 97%)** | *Good* |
| **80% – 90%** | *Fair — keep practicing* |
| **65% – 79%** | *Needs improvement* |
| **< 65%** | *Focus on accuracy* |

---

## Features

### 1. Live Wikipedia Random Paragraphs & Custom Paragraph Library
- **Live Wikipedia Random Mode (`Random words`)**:
  - Automatically fetches fresh, random article summaries from the keyless Wikipedia Random Summary API (`https://en.wikipedia.org/api/rest_v1/page/random/summary`) whenever the app loads, when **Random words** is selected, when **Restart / Try again** is clicked, or when test settings change.
  - Validates that fetched summaries contain at least 35 words (automatically retrying if a shorter stub is returned).
  - Sanitizes text by stripping parenthetical notes (`(born ...)` / phonetic guides) and normalizing smart quotes, dashes, and accented characters into clean standard ASCII.
  - Includes a seamless offline fallback paragraph if the network is unavailable.
- **Built-in & Custom Paragraph Selector**:
  - Choose from 10+ built-in themed paragraphs or your own saved paragraphs from the compact top-bar dropdown.
  - **Continuous Paragraph Looping in Timed Modes**: If you finish typing a paragraph before your selected timer (e.g., 5m, 10m, or 15m) expires, the same paragraph automatically repeats so you never run out of text mid-test.
- **Name + Paragraph & Bulk Format Importer**:
  - Open the **Add paragraph** modal (`+` icon) to save single named paragraphs or import multiple paragraphs at once using `# Paragraph Name` followed by text (or `Name :: Text`).
  - Paste one-off passages in the **Quick Custom Text** tab.

### 2. Configurable Test Durations & No-Timer Mode
- Select test lengths from the compact duration dropdown: **15s**, **30s**, **60s**, **2m**, **5m**, **10m**, **15m**, or **No Timer** (complete the full paragraph at your own pace with an elapsed count-up timer and completion progress bar).

### 3. Instant Top-Bar Controls
Quick-access icon buttons in the header:
- **Add Paragraph (`+`)**: Open the paragraph manager directly to the **Name + Paragraph** tab.
- **Restart Test**: Instantly reset and refocus the test at any time (or press `Esc`).
- **Pause / Resume Test**: Pause the timer mid-test with a single click (blurs the stage so you can take a break) and resume from the exact same millisecond by clicking Resume or pressing any key.
- **Theme Toggle**: Switch between **Dark**, **Light**, and **System** themes.
- **Error Highlight Toggle**: Turn red error highlighting on or off while typing continues smoothly.
- **Backspace Mode**: Toggle Backspace support (**On / Anywhere**, **Current word**, or **Off**).
- **Key Sounds**: Enable or disable synthesized key clicks and error tones via the Web Audio API.
- **Text Size**: Cycle through **Small (`S`)**, **Medium (`M`)**, and **Large (`L`)** font sizes.
- **Cursor Style**: Cycle between **Underline** (default), **Line**, and **Block** carets.
- **Reset to Defaults**: Restore default settings and return to **Random words** with one click.
- **Full Screen Mode**: Toggle distraction-free full-screen typing.

### 4. Detailed Post-Test Analytics & Error Reports
- **Headline Summary**:
  - **Net WPM** with personal best tracking per duration.
  - **Accuracy (%)** with automatic performance remarks.
  - **Errors** showing **Total Errors made** (upper large number, including errors later fixed with Backspace) and **Errors left uncorrected** (lower subtitle).
- **6-Metric Breakdown Panel**: Displays **Gross speed**, **Mistakes per minute**, **Net WPM**, **Total strokes**, **Total words**, and **Test length**.
- **Net WPM Over Time Graph with Error Dots**:
  - Plots your second-by-second Net WPM curve across the test.
  - Marks every mistake with a **red dot** on the graph at the exact timestamp the error occurred (even if the error was subsequently removed with Backspace).
- **Mistyped Keys / Weak Keys Report**:
  - Displayed directly below the result graph, listing each letter/key you mistyped during the test and the exact number of times it was missed, sorted from most frequent to least frequent.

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
4. The workflow in `.github/workflows/deploy.yml` automatically installs dependencies with `npm install --legacy-peer-deps`, builds the production bundle, and deploys `./dist` to GitHub Pages.
