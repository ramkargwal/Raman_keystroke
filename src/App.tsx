import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  DEFAULT_PARAGRAPHS,
  ParagraphItem,
  normalizeTypingText,
  parseFormattedParagraphs,
} from "./paragraphs";

const WIKI_RANDOM_SUMMARY_URL = "https://en.wikipedia.org/api/rest_v1/page/random/summary";

const OFFLINE_FALLBACK_PARAGRAPH =
  "The printing press revolutionized the spread of knowledge across human civilization by allowing books and scientific ideas to be shared rapidly and accurately. Over the centuries, mechanical typewriters and modern digital keyboards continued that transformation, turning everyday writing into an instant connection between thought and text.";

function cleanWikipediaExtract(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[()[\]]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033\u00AB\u00BB]/g, '"')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+([,.;:?!])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchRandomWikipediaText(signal?: AbortSignal): Promise<string> {
  const maxAttempts = 8;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(WIKI_RANDOM_SUMMARY_URL, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { extract?: string };
      if (typeof data.extract === "string" && data.extract.trim()) {
        const cleaned = cleanWikipediaExtract(data.extract);
        const wordCount = cleaned.split(" ").filter(Boolean).length;
        if (wordCount >= 35) {
          return cleaned;
        }
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      return OFFLINE_FALLBACK_PARAGRAPH;
    }
  }
  return OFFLINE_FALLBACK_PARAGRAPH;
}

interface Settings {
  backspace: "off" | "word" | "any";
  errorHighlight: boolean;
  stopOnError: boolean;
  spaceSkip: boolean;
  punctuation: boolean;
  numbers: boolean;
  caps: boolean;
  caret: "line" | "block" | "under";
  fontSize: "s" | "m" | "l";
  hideLive: boolean;
  sound: boolean;
  theme: "system" | "dark" | "light";
}

const DEFAULTS: Settings = {
  backspace: "any",
  errorHighlight: true,
  stopOnError: false,
  spaceSkip: false,
  punctuation: false,
  numbers: false,
  caps: false,
  caret: "under",
  fontSize: "m",
  hideLive: false,
  sound: false,
  theme: "system",
};

const SIZES: Record<Settings["fontSize"], string> = {
  s: "clamp(1.1rem, 0.5rem + 1.5vw, 1.7rem)",
  m: "clamp(1.35rem, 0.6rem + 1.9vw, 2.15rem)",
  l: "clamp(1.6rem, 0.7rem + 2.4vw, 2.7rem)",
};

const DURATIONS = [
  { d: 15, label: "15s" },
  { d: 30, label: "30s" },
  { d: 60, label: "60s" },
  { d: 120, label: "2m" },
  { d: 300, label: "5m" },
  { d: 600, label: "10m" },
  { d: 900, label: "15m" },
  { d: 0, label: "No Timer" },
];

function fmtPlain(s: number): string {
  s = Math.round(s);
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60),
    r = s % 60;
  return m + "m" + (r ? " " + r + "s" : "");
}

export default function App() {
  // Paragraphs state (default paragraphs from src/paragraphs.ts + user-saved paragraphs in localStorage)
  const [userParagraphs, setUserParagraphs] = useState<ParagraphItem[]>(() => {
    try {
      const saved = localStorage.getItem("ks-user-paragraphs");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const allParagraphs = useMemo<ParagraphItem[]>(
    () => [...DEFAULT_PARAGRAPHS, ...userParagraphs],
    [userParagraphs]
  );

  // Mode: "random" | paragraph.id | "custom"
  const [selectedSource, setSelectedSource] = useState<string>(() => {
    try {
      const savedSource = localStorage.getItem("ks-selected-source");
      if (savedSource) return savedSource;
      if (localStorage.getItem("ks-use-custom") === "1" && localStorage.getItem("ks-custom")) {
        return "custom";
      }
    } catch {}
    return "random";
  });

  const [customText, setCustomText] = useState<string>(() => {
    try {
      return localStorage.getItem("ks-custom") || "";
    } catch {
      return "";
    }
  });

  const [duration, setDuration] = useState<number>(() => {
    try {
      const raw = localStorage.getItem("ks-duration");
      if (raw !== null) {
        const saved = parseInt(raw, 10);
        if ([15, 30, 60, 120, 300, 600, 900, 0].includes(saved)) return saved;
      }
    } catch {}
    return 60;
  });

  const [settings, setSettings] = useState<Settings>(() => {
    const initial = { ...DEFAULTS };
    try {
      const rawS = JSON.parse(localStorage.getItem("ks-settings") || "{}");
      for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
        if (k in rawS && typeof rawS[k] === typeof DEFAULTS[k]) {
          (initial as Record<string, unknown>)[k] = rawS[k];
        }
      }
    } catch {}
    return initial;
  });

  // Modals
  const [paragraphModalOpen, setParagraphModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"single" | "format" | "custom">("single");

  // Format input state for adding named paragraphs
  const [formatInput, setFormatInput] = useState("");
  const [singleNameInput, setSingleNameInput] = useState("");
  const [singleTextInput, setSingleTextInput] = useState("");
  const [customDraft, setCustomDraft] = useState("");
  const [modalError, setModalError] = useState("");
  const [modalSuccess, setModalSuccess] = useState("");

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsUnavailable, setFsUnavailable] = useState(false);

  // Typing engine refs & state
  const innerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLSpanElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const fetchIdRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const isLoadingRef = useRef<boolean>(false);

  const [testState, setTestState] = useState<"idle" | "running" | "paused" | "done">("idle");
  const [unfocused, setUnfocused] = useState(false);

  const [displayTime, setDisplayTime] = useState<number>(duration);
  const [liveWpm, setLiveWpm] = useState<number>(0);
  const [liveAcc, setLiveAcc] = useState<number>(100);
  const [liveErr, setLiveErr] = useState<number>(0);

  // Results state
  const [resultsData, setResultsData] = useState<{
    wpm: number;
    acc: number;
    totalErrors: number;
    unc: number;
    gross: string;
    mpm: string;
    net: string;
    words: string;
    strokes: number;
    timeStr: string;
    bestHtml: string;
    samples: number[];
    errorTimes: number[];
    weakKeys: Array<{
      expected: string;
      count: number;
    }>;
    activeTitle: string;
  } | null>(null);

  // Mutable typing state inside ref to avoid re-render lag on every keystroke
  const engineRef = useRef<{
    state: "idle" | "running" | "paused" | "done";
    baseWords: string[];
    text: string;
    chars: HTMLSpanElement[];
    st: number[];
    pos: number;
    startT: number;
    pauseT: number;
    timer: number | null;
    ks: number;
    totalErrors: number;
    mistakes: number;
    samples: number[];
    errorTimes: number[];
    mistakeLog: Array<{ expected: string; typed: string }>;
    lastSample: number;
  }>({
    state: "idle",
    baseWords: [],
    text: "",
    chars: [],
    st: [],
    pos: 0,
    startT: 0,
    pauseT: 0,
    timer: null,
    ks: 0,
    totalErrors: 0,
    mistakes: 0,
    samples: [],
    errorTimes: [],
    mistakeLog: [],
    lastSample: 0,
  });

  // Resolve current active paragraph or mode
  const activeParagraph = useMemo(
    () => allParagraphs.find((p) => p.id === selectedSource) || null,
    [allParagraphs, selectedSource]
  );
  const activeModeLabel =
    selectedSource === "random"
      ? "Random Words"
      : selectedSource === "custom"
      ? "Custom Text"
      : activeParagraph
      ? activeParagraph.name
      : "Random Words";

  // Clean up running timer, fetch & audio context on unmount
  useEffect(() => {
    const eng = engineRef.current;
    return () => {
      if (eng.timer) {
        clearInterval(eng.timer);
        eng.timer = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Apply CSS variables & theme when settings change
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--fs", SIZES[settings.fontSize] || SIZES.m);
    if (settings.theme === "dark" || settings.theme === "light") {
      root.setAttribute("data-theme", settings.theme);
    } else {
      root.removeAttribute("data-theme");
    }
  }, [settings.fontSize, settings.theme]);

  const placeCaret = useCallback(() => {
    const eng = engineRef.current;
    const inner = innerRef.current;
    const caret = caretRef.current;
    if (!inner || !caret || eng.chars.length === 0) return;

    const el = eng.chars[Math.min(eng.pos, eng.chars.length - 1)];
    if (!el) return;

    let x = el.offsetLeft;
    let y = el.offsetTop;
    let h = el.offsetHeight;
    let w = 2;
    if (eng.pos >= eng.chars.length) x += el.offsetWidth;

    caret.className =
      "caret" +
      (settings.caret === "block"
        ? " block"
        : settings.caret === "under"
        ? " under"
        : "");

    if (settings.caret === "block") {
      w = el.offsetWidth;
    } else if (settings.caret === "under") {
      w = el.offsetWidth;
      y += h - 3;
      h = 3;
    }

    caret.style.width = w + "px";
    caret.style.height = h + "px";
    caret.style.transform = `translate(${x}px,${y}px)`;

    const cs = getComputedStyle(inner);
    let lh = parseFloat(cs.lineHeight);
    if (!isFinite(lh)) lh = parseFloat(cs.fontSize) * 1.9;

    const parentTop = el.parentElement ? el.parentElement.offsetTop : el.offsetTop;
    const line = Math.round(parentTop / lh);
    inner.style.transform = `translateY(${-Math.max(0, line - 1) * lh}px)`;
  }, [settings.caret]);

  const beep = useCallback(
    (bad: boolean) => {
      if (!settings.sound) return;
      try {
        const AudioContextClass =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioContextClass();
        const actx = audioCtxRef.current;
        if (actx.state === "suspended") actx.resume();
        const o = actx.createOscillator();
        const g = actx.createGain();
        const t = actx.currentTime;
        o.type = bad ? "square" : "triangle";
        o.frequency.value = bad ? 140 : 520 + Math.random() * 60;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(bad ? 0.05 : 0.03, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        o.connect(g);
        g.connect(actx.destination);
        o.start(t);
        o.stop(t + 0.07);
      } catch {}
    },
    [settings.sound]
  );

  const calcStats = useCallback((sec: number) => {
    const eng = engineRef.current;
    const min = Math.max(sec, 1) / 60;
    const gross = eng.pos / (5 * min);
    const mpm = eng.mistakes / min;
    const net = Math.max(0, gross - mpm);
    return {
      strokes: eng.pos,
      words: eng.pos / 5,
      gross,
      mpm,
      net,
    };
  }, []);

  const accNow = useCallback(() => {
    const eng = engineRef.current;
    return eng.ks ? Math.max(0, Math.round(((eng.ks - eng.mistakes) / eng.ks) * 100)) : 100;
  }, []);

  const updateLiveStats = useCallback(() => {
    const eng = engineRef.current;
    const sec =
      eng.state === "running"
        ? (performance.now() - eng.startT) / 1000
        : eng.state === "paused"
        ? (eng.pauseT - eng.startT) / 1000
        : 0;
    const netWpm = eng.state === "idle" ? 0 : Math.round(calcStats(sec).net);
    setLiveWpm(netWpm);
    setLiveAcc(accNow());
    setLiveErr(eng.mistakes);
    if (duration === 0 && barRef.current) {
      const progress = eng.text.length > 0 ? eng.pos / eng.text.length : 0;
      barRef.current.style.transform = `scaleX(${progress})`;
    }
  }, [calcStats, accNow, duration]);

  const finishTest = useCallback(
    (secOverride?: number) => {
      const eng = engineRef.current;
      if (eng.state === "done") return;
      const rawElapsed =
        eng.state === "paused"
          ? (eng.pauseT - eng.startT) / 1000
          : (performance.now() - eng.startT) / 1000;
      const elapsedSec = Math.max(0.1, rawElapsed);
      const sec =
        duration === 0
          ? secOverride === undefined
            ? elapsedSec
            : secOverride
          : Math.min(secOverride === undefined ? elapsedSec : secOverride, duration);
      if (eng.timer) {
        clearInterval(eng.timer);
        eng.timer = null;
      }
      eng.state = "done";
      setTestState("done");

      const c = calcStats(sec);
      const wpm = Math.round(c.net);
      const unc = eng.st.filter((v) => v === 2).length;
      if (eng.samples.length === 0 || eng.lastSample < Math.floor(sec)) {
        eng.samples.push(wpm);
      }

      const bestKey = `ks-best-${duration}`;
      let prev = 0;
      let msg = "";
      const dl = duration === 0 ? "Complete Paragraph" : fmtPlain(duration);

      if (selectedSource !== "random") {
        msg = `Paragraph: ${activeModeLabel}`;
      } else {
        try {
          prev = parseInt(localStorage.getItem(bestKey) || "0", 10) || 0;
        } catch {}
        if (wpm > prev && wpm > 0) {
          msg = prev
            ? `New personal best at ${dl} (+${wpm - prev})`
            : `First result at ${dl}`;
          try {
            localStorage.setItem(bestKey, String(wpm));
          } catch {}
        } else {
          msg = `Personal best at ${dl}: ${prev} WPM`;
        }
      }

      const grouped = new Map<string, number>();
      for (const item of eng.mistakeLog) {
        const exp = item.expected;
        if (!exp) continue;
        grouped.set(exp, (grouped.get(exp) || 0) + 1);
      }
      const fmtKey = (ch: string) => (ch === " " ? "Space" : ch);
      const weakKeys = Array.from(grouped.entries())
        .map(([expected, count]) => ({
          expected: fmtKey(expected),
          count,
        }))
        .sort((a, b) => b.count - a.count);

      setResultsData({
        wpm,
        acc: accNow(),
        totalErrors: eng.totalErrors,
        unc,
        gross: c.gross.toFixed(1) + " WPM",
        mpm: c.mpm.toFixed(1),
        net: c.net.toFixed(1) + " WPM",
        words: c.words.toFixed(1),
        strokes: c.strokes,
        timeStr: fmtPlain(sec),
        bestHtml: msg,
        samples: [...eng.samples],
        errorTimes: [...eng.errorTimes],
        weakKeys,
        activeTitle: activeModeLabel,
      });

      inputRef.current?.blur();
    },
    [duration, selectedSource, activeModeLabel, calcStats, accNow]
  );

  const appendParagraphCopy = useCallback(() => {
    const eng = engineRef.current;
    const inner = innerRef.current;
    const caret = caretRef.current;
    if (!inner || !caret || eng.baseWords.length === 0) return;

    const lastCharEl = eng.chars[eng.chars.length - 1];
    const lastWordEl = lastCharEl?.parentElement;
    if (lastWordEl) {
      const sp = document.createElement("span");
      sp.className = "ch";
      sp.textContent = " ";
      lastWordEl.appendChild(sp);
      eng.chars.push(sp);
      eng.st.push(0);
      eng.text += " ";
    }

    const frag = document.createDocumentFragment();
    eng.baseWords.forEach((word, wi) => {
      const ws = document.createElement("span");
      ws.className = "word";
      for (let k = 0; k < word.length; k++) {
        const s = document.createElement("span");
        s.className = "ch";
        s.textContent = word[k];
        ws.appendChild(s);
        eng.chars.push(s);
        eng.st.push(0);
      }
      if (wi < eng.baseWords.length - 1) {
        const sp = document.createElement("span");
        sp.className = "ch";
        sp.textContent = " ";
        ws.appendChild(sp);
        eng.chars.push(sp);
        eng.st.push(0);
      }
      frag.appendChild(ws);
    });

    inner.insertBefore(frag, caret);
    eng.text += eng.baseWords.join(" ");
  }, []);

  const renderWordsToDom = useCallback(
    (words: string[]) => {
      const inner = innerRef.current;
      if (!inner) return;

      const fullText = words.join(" ");
      inner.innerHTML = "";
      const chars: HTMLSpanElement[] = [];
      const st: number[] = [];
      const frag = document.createDocumentFragment();

      words.forEach((word, wi) => {
        const ws = document.createElement("span");
        ws.className = "word";
        for (let k = 0; k < word.length; k++) {
          const s = document.createElement("span");
          s.className = "ch";
          s.textContent = word[k];
          ws.appendChild(s);
          chars.push(s);
          st.push(0);
        }
        if (wi < words.length - 1) {
          const sp = document.createElement("span");
          sp.className = "ch";
          sp.textContent = " ";
          ws.appendChild(sp);
          chars.push(sp);
          st.push(0);
        }
        frag.appendChild(ws);
      });

      const caret = document.createElement("span");
      caret.className = "caret";
      caretRef.current = caret;

      inner.appendChild(frag);
      inner.appendChild(caret);
      inner.style.transform = "translateY(0)";

      const eng = engineRef.current;
      eng.state = "idle";
      eng.baseWords = [...words];
      eng.text = fullText;
      eng.chars = chars;
      eng.st = st;
      eng.pos = 0;
      eng.startT = 0;
      eng.pauseT = 0;
      eng.ks = 0;
      eng.totalErrors = 0;
      eng.mistakes = 0;
      eng.samples = [];
      eng.errorTimes = [];
      eng.mistakeLog = [];
      eng.lastSample = 0;

      if (duration > 0 && eng.baseWords.length > 0) {
        while (eng.text.length < 450) {
          appendParagraphCopy();
        }
      }

      setTestState("idle");
      setResultsData(null);
      setDisplayTime(duration === 0 ? 0 : duration);
      setLiveWpm(0);
      setLiveAcc(100);
      setLiveErr(0);

      if (barRef.current) {
        barRef.current.style.transform = duration === 0 ? "scaleX(0)" : "scaleX(1)";
      }

      placeCaret();
      if (inputRef.current && !document.querySelector(".modal")) {
        inputRef.current.value = "";
        inputRef.current.focus();
      }
    },
    [duration, placeCaret, appendParagraphCopy]
  );

  const restart = useCallback(() => {
    const eng = engineRef.current;
    if (eng.timer) {
      clearInterval(eng.timer);
      eng.timer = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    const currentFetchId = ++fetchIdRef.current;

    eng.state = "idle";
    eng.baseWords = [];
    eng.pos = 0;
    eng.startT = 0;
    eng.pauseT = 0;
    eng.ks = 0;
    eng.totalErrors = 0;
    eng.mistakes = 0;
    eng.samples = [];
    eng.errorTimes = [];
    eng.mistakeLog = [];
    eng.lastSample = 0;
    eng.text = "";
    eng.chars = [];
    eng.st = [];

    setTestState("idle");
    setResultsData(null);
    setDisplayTime(duration === 0 ? 0 : duration);
    setLiveWpm(0);
    setLiveAcc(100);
    setLiveErr(0);

    if (barRef.current) {
      barRef.current.style.transform = duration === 0 ? "scaleX(0)" : "scaleX(1)";
    }

    setTimeout(() => {
      if (currentFetchId !== fetchIdRef.current) return;

      if (selectedSource === "custom" && customText.trim()) {
        isLoadingRef.current = false;
        renderWordsToDom(customText.trim().split(" ").filter(Boolean));
        return;
      }

      if (selectedSource !== "random" && activeParagraph) {
        isLoadingRef.current = false;
        renderWordsToDom(activeParagraph.text.split(" ").filter(Boolean));
        return;
      }

      isLoadingRef.current = true;
      caretRef.current = null;
      if (innerRef.current) {
        innerRef.current.style.transform = "translateY(0)";
        innerRef.current.innerHTML =
          '<span class="loading-msg">Loading random text...</span>';
      }
      if (inputRef.current && !document.querySelector(".modal")) {
        inputRef.current.value = "";
        inputRef.current.focus();
      }

      const controller = new AbortController();
      abortRef.current = controller;

      fetchRandomWikipediaText(controller.signal)
        .then((cleanedText) => {
          if (currentFetchId !== fetchIdRef.current) return;
          isLoadingRef.current = false;
          renderWordsToDom(cleanedText.split(" ").filter(Boolean));
        })
        .catch(() => {
          if (currentFetchId !== fetchIdRef.current) return;
          isLoadingRef.current = false;
          renderWordsToDom(OFFLINE_FALLBACK_PARAGRAPH.split(" ").filter(Boolean));
        });
    }, 0);
  }, [
    duration,
    selectedSource,
    customText,
    activeParagraph,
    settings.punctuation,
    settings.numbers,
    settings.caps,
    renderWordsToDom,
  ]);

  useEffect(() => {
    restart();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => placeCaret());
    }
  }, [restart, placeCaret]);

  useEffect(() => {
    const onResize = () => placeCaret();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [placeCaret]);

  const runTimerInterval = useCallback(() => {
    const eng = engineRef.current;
    if (eng.timer) {
      clearInterval(eng.timer);
      eng.timer = null;
    }
    eng.state = "running";
    setTestState("running");

    eng.timer = window.setInterval(() => {
      const sec = (performance.now() - eng.startT) / 1000;
      const whole = Math.floor(sec);
      if (duration === 0) {
        setDisplayTime(whole);
        if (whole > eng.lastSample) {
          eng.lastSample = whole;
          eng.samples.push(Math.round(calcStats(whole).net));
        }
        updateLiveStats();
      } else {
        const left = Math.max(0, duration - sec);
        setDisplayTime(Math.ceil(left));
        if (barRef.current) {
          barRef.current.style.transform = `scaleX(${left / duration})`;
        }
        if (whole > eng.lastSample && whole <= duration) {
          eng.lastSample = whole;
          eng.samples.push(Math.round(calcStats(whole).net));
        }
        updateLiveStats();
        if (left <= 0) {
          finishTest(duration);
        }
      }
    }, 100);
  }, [duration, calcStats, updateLiveStats, finishTest]);

  const startTimer = useCallback(() => {
    const eng = engineRef.current;
    eng.startT = performance.now();
    eng.pauseT = 0;
    runTimerInterval();
  }, [runTimerInterval]);

  const pauseTest = useCallback(() => {
    const eng = engineRef.current;
    if (eng.state !== "running") return;
    if (eng.timer) {
      clearInterval(eng.timer);
      eng.timer = null;
    }
    eng.pauseT = performance.now();
    eng.state = "paused";
    setTestState("paused");
  }, []);

  const resumeTest = useCallback(() => {
    const eng = engineRef.current;
    if (eng.state !== "paused") return;
    eng.startT += performance.now() - eng.pauseT;
    eng.pauseT = 0;
    runTimerInterval();
    inputRef.current?.focus();
  }, [runTimerInterval]);

  // Global key handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paragraphModalOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          setParagraphModalOpen(false);
          inputRef.current?.focus();
        }
        return;
      }
      if (settingsModalOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          setSettingsModalOpen(false);
          inputRef.current?.focus();
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        restart();
        return;
      }
      const eng = engineRef.current;
      if (eng.state === "done") {
        const tag = (e.target as HTMLElement)?.tagName;
        if (e.key === "Enter" && tag !== "BUTTON" && tag !== "SELECT") {
          e.preventDefault();
          restart();
        }
        return;
      }
      if (isLoadingRef.current || eng.chars.length === 0) return;
      if (document.activeElement !== inputRef.current) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;

      const wordStart = (p: number) => eng.text.lastIndexOf(" ", p - 1) + 1;

      if (e.key === "Backspace") {
        e.preventDefault();
        if (settings.backspace === "off" || eng.pos <= 0) return;
        if (settings.backspace === "word" && eng.pos <= wordStart(eng.pos)) return;
        if (eng.state === "paused") resumeTest();
        eng.pos--;
        if (eng.st[eng.pos] === 2) eng.mistakes--;
        eng.st[eng.pos] = 0;
        eng.chars[eng.pos].className = "ch";
        updateLiveStats();
        placeCaret();
        return;
      }

      if (e.key.length !== 1) return;
      e.preventDefault();

      if (settings.spaceSkip && e.key === " " && eng.text[eng.pos] !== " ") {
        if (eng.pos === 0 || eng.text[eng.pos - 1] === " ") return;
        const nx = eng.text.indexOf(" ", eng.pos);
        if (nx > -1) {
          if (eng.state === "idle") startTimer();
          else if (eng.state === "paused") resumeTest();
          const errSec = Math.max(0, (performance.now() - eng.startT) / 1000);
          for (let j = eng.pos; j < nx; j++) {
            eng.ks++;
            eng.totalErrors++;
            eng.mistakes++;
            eng.errorTimes.push(errSec);
            eng.mistakeLog.push({ expected: eng.text[j], typed: " " });
            eng.st[j] = 2;
            eng.chars[j].className = "ch bad";
          }
          eng.ks++;
          eng.st[nx] = 1;
          eng.chars[nx].className = "ch ok";
          eng.pos = nx + 1;
          if (duration > 0 && eng.text.length - eng.pos < 300) {
            appendParagraphCopy();
          }
          beep(false);
          updateLiveStats();
          placeCaret();
          if (duration === 0 && eng.pos >= eng.text.length) finishTest();
          return;
        }
      }

      if (eng.state === "idle") startTimer();
      else if (eng.state === "paused") resumeTest();
      const idx = eng.pos;
      const ok = e.key === eng.text[idx];
      eng.ks++;

      if (ok) {
        eng.st[idx] = 1;
        eng.chars[idx].className = "ch ok";
        beep(false);
      } else {
        eng.totalErrors++;
        eng.mistakes++;
        eng.errorTimes.push(Math.max(0, (performance.now() - eng.startT) / 1000));
        eng.mistakeLog.push({ expected: eng.text[idx], typed: e.key });
        beep(true);
        if (settings.stopOnError) {
          const el = eng.chars[idx];
          el.classList.add("bad");
          setTimeout(() => {
            if (eng.st[idx] === 0 && eng.chars[idx] === el) {
              el.classList.remove("bad");
            }
          }, 180);
          updateLiveStats();
          return;
        }
        eng.st[idx] = 2;
        eng.chars[idx].className = "ch bad";
      }

      eng.pos++;
      if (duration > 0 && eng.text.length - eng.pos < 300) {
        appendParagraphCopy();
      }
      updateLiveStats();
      placeCaret();
      if (duration === 0 && eng.pos >= eng.text.length) {
        finishTest();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [
    duration,
    paragraphModalOpen,
    settingsModalOpen,
    settings.backspace,
    settings.spaceSkip,
    settings.stopOnError,
    restart,
    startTimer,
    resumeTest,
    updateLiveStats,
    placeCaret,
    beep,
    finishTest,
    appendParagraphCopy,
  ]);

  // Fullscreen sync
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
      setTimeout(placeCaret, 60);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [placeCaret]);

  const toggleFullscreen = () => {
    try {
      const p = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      if (p && p.catch) {
        p.catch(() => {
          setFsUnavailable(true);
          setTimeout(() => setFsUnavailable(false), 1800);
        });
      }
    } catch {
      setFsUnavailable(true);
      setTimeout(() => setFsUnavailable(false), 1800);
    }
    inputRef.current?.focus();
  };

  const handleSelectSource = (val: string) => {
    const wasSame = selectedSource === val;
    setSelectedSource(val);
    try {
      localStorage.setItem("ks-selected-source", val);
      localStorage.setItem("ks-use-custom", val === "custom" ? "1" : "0");
    } catch {}
    if (wasSame && val === "random") {
      restart();
    }
  };

  const saveUserParagraphs = (list: ParagraphItem[]) => {
    setUserParagraphs(list);
    try {
      localStorage.setItem("ks-user-paragraphs", JSON.stringify(list));
    } catch {}
  };

  // Add paragraphs via specific format (# Paragraph Name \n Paragraph Text OR Name :: Text)
  const handleAddFormattedParagraphs = () => {
    setModalError("");
    setModalSuccess("");
    const parsed = parseFormattedParagraphs(formatInput);
    if (parsed.length === 0) {
      setModalError(
        'Could not parse any paragraphs. Use the format "# Paragraph Name" on one line followed by the paragraph text below it (or "Paragraph Name :: Paragraph text").'
      );
      return;
    }

    const timestamp = Date.now();
    const withUniqueIds = parsed.map((p, idx) => ({
      ...p,
      id: `user-${timestamp}-${idx}`,
    }));

    const updated = [...userParagraphs, ...withUniqueIds];
    saveUserParagraphs(updated);
    handleSelectSource(withUniqueIds[0].id);
    setFormatInput("");
    setModalSuccess(
      `Added ${withUniqueIds.length} paragraph${withUniqueIds.length > 1 ? "s" : ""} and selected "${withUniqueIds[0].name}"!`
    );
  };

  // Add single named paragraph
  const handleAddSingleParagraph = () => {
    setModalError("");
    setModalSuccess("");
    const name = singleNameInput.trim();
    const body = normalizeTypingText(singleTextInput);
    if (!name) {
      setModalError("Please enter a paragraph name.");
      return;
    }
    if (body.length < 10) {
      setModalError("Paragraph text should be at least 10 characters.");
      return;
    }
    const newItem: ParagraphItem = {
      id: `user-${Date.now()}`,
      name,
      text: body,
    };
    const updated = [...userParagraphs, newItem];
    saveUserParagraphs(updated);
    handleSelectSource(newItem.id);
    setSingleNameInput("");
    setSingleTextInput("");
    setModalSuccess(`Added and selected "${newItem.name}"!`);
  };

  const handleDeleteUserParagraph = (id: string) => {
    const updated = userParagraphs.filter((p) => p.id !== id);
    saveUserParagraphs(updated);
    if (selectedSource === id) {
      handleSelectSource(DEFAULT_PARAGRAPHS[0]?.id || "random");
    }
  };

  const handleUseCustomText = () => {
    setModalError("");
    const t = normalizeTypingText(customDraft);
    if (t.length < 10) {
      setModalError("Add a sentence or more (at least 10 characters).");
      return;
    }
    setCustomText(t);
    try {
      localStorage.setItem("ks-custom", t);
    } catch {}
    handleSelectSource("custom");
    setParagraphModalOpen(false);
  };

  const updateSetting = <K extends keyof Settings>(key: K, val: Settings[K]) => {
    const next = { ...settings, [key]: val };
    setSettings(next);
    try {
      localStorage.setItem("ks-settings", JSON.stringify(next));
    } catch {}
  };

  const renderTimeValue = (s: number) => {
    if (s >= 60) {
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${m}:${r < 10 ? "0" : ""}${r}`;
    }
    return (
      <>
        {s}
        <span className="unit">s</span>
      </>
    );
  };

  const renderChartSvg = (data: number[], errorTimes: number[]) => {
    const W = 640,
      H = 190,
      pl = 34,
      pr = 10,
      pt = 12,
      pb = 26;
    const maxV = Math.max(...data, 20);
    const maxY = Math.ceil(maxV / 20) * 20;
    const n = data.length;
    const xmax = Math.max(n, 1);
    const X = (t: number) => pl + (t / xmax) * (W - pl - pr);
    const Y = (v: number) => pt + (1 - v / maxY) * (H - pt - pb);

    const pts = data.map((v, i) => [X(i + 1), Y(v)]);
    const dPath =
      pts.length > 1
        ? pts
            .map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
            .join(" ")
        : "";
    const areaPath =
      pts.length > 1
        ? `${dPath} L${pts[pts.length - 1][0].toFixed(1)} ${Y(0)} L${pts[0][0].toFixed(1)} ${Y(0)} Z`
        : "";
    const lp = pts[pts.length - 1] || [X(1), Y(0)];

    const errPoints = errorTimes.map((t) => {
      const clamped = Math.max(0, Math.min(xmax, t));
      const mappedT = xmax > 1 ? 1 + (clamped / xmax) * (xmax - 1) : 1;
      const baseIdx = Math.max(0, Math.min(data.length - 1, Math.floor(mappedT) - 1));
      const nextIdx = Math.max(0, Math.min(data.length - 1, baseIdx + 1));
      const frac = mappedT - Math.floor(mappedT);
      const v0 = data[baseIdx] ?? 0;
      const v1 = data[nextIdx] ?? v0;
      const interpV = v0 + frac * (v1 - v0);
      return [X(mappedT), Y(interpV)] as const;
    });

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Words per minute for each second of the test"
      >
        {[0, 0.5, 1].map((f) => {
          const v = Math.round(maxY * f);
          const y = Y(v);
          return (
            <React.Fragment key={f}>
              <line className="grid" x1={pl} x2={W - pr} y1={y} y2={y} />
              <text x={pl - 6} y={y + 4} textAnchor="end">
                {v}
              </text>
            </React.Fragment>
          );
        })}
        <text x={pl} y={H - 6} textAnchor="start">
          0s
        </text>
        <text x={W - pr} y={H - 6} textAnchor="end">
          {fmtPlain(xmax)}
        </text>
        {pts.length > 1 && (
          <>
            <path className="area" d={areaPath} />
            <path className="line" d={dPath} />
          </>
        )}
        <circle className="dot" cx={lp[0].toFixed(1)} cy={lp[1].toFixed(1)} r="4" />
        {errPoints.map((ep, idx) => (
          <circle
            key={idx}
            className="err-dot"
            cx={ep[0].toFixed(1)}
            cy={ep[1].toFixed(1)}
            r="3.2"
          />
        ))}
      </svg>
    );
  };

  return (
    <div
      className={`app ${testState === "running" ? "running" : ""} ${
        testState === "done" ? "done" : ""
      } ${settings.hideLive ? "hide-live" : ""} ${
        !settings.errorHighlight ? "no-err-highlight" : ""
      }`}
      id="app"
    >
      <header className="bar">
        <div className="brand">
          <i></i>Raman keystroke
        </div>
        <div className="controls">
          {/* Time Duration Dropdown */}
          <div className="para-select-wrap">
            <select
              aria-label="Test duration"
              title="Test duration"
              className={`para-select time-select ${duration === 0 ? "no-timer" : ""}`}
              value={duration}
              onChange={(e) => {
                const d = parseInt(e.target.value, 10);
                setDuration(d);
                try {
                  localStorage.setItem("ks-duration", String(d));
                } catch {}
              }}
            >
              {DURATIONS.map((item) => (
                <option key={item.d} value={item.d}>
                  {item.label}
                </option>
              ))}
            </select>
            <svg className="para-select-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </div>

          {/* Paragraph Selector Dropdown Button */}
          <div className="para-select-wrap">
            <select
              aria-label="Select paragraph"
              title="Select paragraph"
              className={`para-select ${selectedSource !== "random" ? "active-para" : ""}`}
              value={selectedSource}
              onChange={(e) => handleSelectSource(e.target.value)}
            >
              <option value="random">Random words</option>
              <optgroup label="Available Paragraphs">
                {allParagraphs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
              {customText && (
                <optgroup label="Custom">
                  <option value="custom">Custom text</option>
                </optgroup>
              )}
            </select>
            <svg className="para-select-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </div>

          {/* Add / Manage Paragraphs Icon Button */}
          <button
            className={`ghost ${selectedSource === "custom" ? "on" : ""}`}
            type="button"
            aria-label="Add paragraph"
            title="Add paragraph"
            onClick={() => {
              setModalError("");
              setModalSuccess("");
              setCustomDraft(customText);
              setModalTab("single");
              setParagraphModalOpen(true);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>

          {/* Restart Test Icon Button */}
          <button
            className={`ghost ${testState === "running" ? "on" : ""}`}
            type="button"
            aria-label="Restart test"
            title="Restart test (Esc)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              restart();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          {/* Pause / Resume Test Icon Button */}
          <button
            className={`ghost ${testState === "paused" ? "on" : ""}`}
            type="button"
            aria-label={testState === "paused" ? "Resume test" : "Pause test"}
            title={
              testState === "paused"
                ? "Resume test"
                : testState === "running"
                ? "Pause test"
                : "Pause / Resume test (active while typing)"
            }
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (engineRef.current.state === "running") {
                pauseTest();
              } else if (engineRef.current.state === "paused") {
                resumeTest();
              } else {
                inputRef.current?.focus();
              }
            }}
          >
            {testState === "paused" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            )}
          </button>

          {/* Instant Setting: Dark / Light Theme */}
          <button
            className={`ghost ${settings.theme !== "system" ? "on" : ""}`}
            type="button"
            aria-label="Toggle dark or light theme"
            title={`Theme: ${settings.theme === "light" ? "Light" : settings.theme === "dark" ? "Dark" : "System"} (click to toggle)`}
            onClick={() => {
              const isCurrentlyLight =
                settings.theme === "light" ||
                (settings.theme === "system" &&
                  window.matchMedia &&
                  window.matchMedia("(prefers-color-scheme: light)").matches);
              updateSetting("theme", isCurrentlyLight ? "dark" : "light");
              inputRef.current?.focus();
            }}
          >
            {settings.theme === "light" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="5" />
                <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          {/* Instant Setting: Error Highlight On / Off */}
          <button
            className={`ghost ${settings.errorHighlight ? "on" : ""}`}
            type="button"
            aria-label="Toggle error highlight"
            title={`Error highlight: ${settings.errorHighlight ? "On" : "Off"}`}
            onClick={() => {
              updateSetting("errorHighlight", !settings.errorHighlight);
              inputRef.current?.focus();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4M12 16h.01" />
              {!settings.errorHighlight && <path d="M4 4l16 16" />}
            </svg>
          </button>

          {/* Instant Setting: Backspace On / Off */}
          <button
            className={`ghost ${settings.backspace !== "off" ? "on" : ""}`}
            type="button"
            aria-label="Toggle backspace on or off"
            title={`Backspace: ${settings.backspace === "off" ? "Off" : settings.backspace === "word" ? "Current word" : "On (Anywhere)"}`}
            onClick={() => {
              updateSetting("backspace", settings.backspace === "off" ? "any" : "off");
              inputRef.current?.focus();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
              {settings.backspace === "off" ? (
                <path d="M3 3l18 18" />
              ) : (
                <path d="M18 9l-6 6M12 9l6 6" />
              )}
            </svg>
          </button>

          {/* Instant Setting: Key Sound On / Off */}
          <button
            className={`ghost ${settings.sound ? "on" : ""}`}
            type="button"
            aria-label="Toggle key sounds"
            title={`Key sounds: ${settings.sound ? "On" : "Off"}`}
            onClick={() => {
              updateSetting("sound", !settings.sound);
              inputRef.current?.focus();
            }}
          >
            {settings.sound ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M23 9l-6 6M17 9l6 6" />
              </svg>
            )}
          </button>

          {/* Instant Setting: Text Size (Small / Medium / Large) */}
          <button
            className={`ghost ${settings.fontSize !== "m" ? "on" : ""}`}
            type="button"
            aria-label="Cycle text size"
            title={`Text size: ${settings.fontSize === "s" ? "Small" : settings.fontSize === "m" ? "Medium" : "Large"} (click to change)`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const nextSize =
                settings.fontSize === "m" ? "l" : settings.fontSize === "l" ? "s" : "m";
              updateSetting("fontSize", nextSize);
              setTimeout(placeCaret, 20);
              inputRef.current?.focus();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7V4h16v3M9 20h6M12 4v16" />
            </svg>
            <span style={{ fontSize: ".72rem", fontWeight: 600, textTransform: "uppercase" }}>
              {settings.fontSize}
            </span>
          </button>

          {/* Instant Setting: Cursor Style (Line / Block / Underline) */}
          <button
            className={`ghost ${settings.caret !== "under" ? "on" : ""}`}
            type="button"
            aria-label="Cycle cursor style"
            title={`Cursor style: ${
              settings.caret === "line"
                ? "Line"
                : settings.caret === "block"
                ? "Block"
                : "Underline"
            } (click to change)`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const nextCaret =
                settings.caret === "line"
                  ? "block"
                  : settings.caret === "block"
                  ? "under"
                  : "line";
              updateSetting("caret", nextCaret);
              setTimeout(placeCaret, 20);
              inputRef.current?.focus();
            }}
          >
            {settings.caret === "line" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 4h6M12 4v16M9 20h6" />
              </svg>
            ) : settings.caret === "block" ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="7" y="4" width="10" height="16" rx="2" fill="currentColor" fillOpacity="0.28" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 14V6a4 4 0 0 1 8 0v8" />
                <path d="M5 20h14" strokeWidth="2.4" />
              </svg>
            )}
          </button>

          {/* Reset to Default Settings Icon Button */}
          <button
            className={`ghost ${
              selectedSource !== "random" ||
              (Object.keys(DEFAULTS) as (keyof Settings)[]).some(
                (k) => settings[k] !== DEFAULTS[k]
              )
                ? "on"
                : ""
            }`}
            type="button"
            aria-label="Reset to default settings"
            title="Reset to default settings & random words"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSettings({ ...DEFAULTS });
              handleSelectSource("random");
              try {
                localStorage.setItem("ks-settings", JSON.stringify(DEFAULTS));
              } catch {}
              setTimeout(placeCaret, 20);
              inputRef.current?.focus();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
            </svg>
          </button>

          {/* Settings Modal Button */}
          <button
            className="ghost"
            type="button"
            aria-label="Settings"
            title="Settings"
            onClick={() => setSettingsModalOpen(true)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>

          {/* Full Screen Icon Button */}
          <button
            className={`ghost ${isFullscreen ? "on" : ""}`}
            type="button"
            aria-label="Toggle full screen"
            title={
              fsUnavailable
                ? "Full screen unavailable"
                : isFullscreen
                ? "Exit full screen"
                : "Full screen"
            }
            onClick={toggleFullscreen}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {isFullscreen ? (
                <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
              ) : (
                <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
              )}
            </svg>
          </button>
        </div>
      </header>

      <main className="main">
        {testState !== "done" ? (
          <section key="live-section" className="live" id="live">
            <div className="stats">
              <div className="stat time">
                <span className="label">
                  {duration === 0 ? "Time elapsed" : "Time left"}
                </span>
                <span className="value">{renderTimeValue(displayTime)}</span>
              </div>
              <div className="stat">
                <span className="label">WPM</span>
                <span className="value">{liveWpm}</span>
              </div>
              <div className="stat">
                <span className="label">Accuracy</span>
                <span className="value">
                  {liveAcc}
                  <span className="unit">%</span>
                </span>
              </div>
              <div className="stat">
                <span className="label">Errors</span>
                <span className="value">{liveErr}</span>
              </div>
            </div>

            <div key="progress-bar-container" className="progress" aria-hidden="true">
              <div key="progress-bar-fill" ref={barRef}></div>
            </div>

            <div style={{ height: "clamp(1.5rem, 4vh, 2.75rem)" }}></div>

            <div
              className={`stage ${unfocused || testState === "paused" ? "unfocused" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                if (engineRef.current.state === "paused") {
                  resumeTest();
                }
                inputRef.current?.focus();
              }}
            >
              <div className="window">
                <div className="inner" ref={innerRef}></div>
              </div>
              <div className="hint-focus">
                <span>
                  {testState === "paused"
                    ? "Test paused — click Resume or press any key to continue"
                    : "Click here and start typing"}
                </span>
              </div>
              <input
                ref={inputRef}
                className="sr-input"
                type="text"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Typing input"
                onChange={() => {
                  if (inputRef.current) inputRef.current.value = "";
                }}
                onFocus={() => setUnfocused(false)}
                onBlur={() => {
                  if (engineRef.current.state !== "done") setUnfocused(true);
                }}
              />
            </div>
          </section>
        ) : (
          resultsData && (
            <section key="results-section" className="results" id="results" aria-live="polite">
              <div className="headline">
                <div className="big wpm">
                  <div className="label">Net WPM</div>
                  <div className="num">{resultsData.wpm}</div>
                  <div className="sub">{resultsData.bestHtml}</div>
                </div>
                <div className="big sec">
                  <div className="label">Accuracy</div>
                  <div className="num">{resultsData.acc}%</div>
                  <div className="sub">
                    {resultsData.acc === 100
                      ? "Excellent"
                      : resultsData.acc > 97
                      ? "Very good"
                      : resultsData.acc > 90
                      ? "Good"
                      : resultsData.acc >= 80
                      ? "Fair — keep practicing"
                      : resultsData.acc >= 65
                      ? "Needs improvement"
                      : "Focus on accuracy"}
                  </div>
                </div>
                <div className="big sec">
                  <div className="label">Errors</div>
                  <div className="num">{resultsData.totalErrors}</div>
                  <div className="sub">
                    {resultsData.unc
                      ? `${resultsData.unc} left uncorrected`
                      : "None left uncorrected"}
                  </div>
                </div>
              </div>

              <div key="results-detail-panel" className="panel detail">
                <div className="detail-item" style={{ transform: "none" }}>
                  <span className="detail-k">Gross speed</span>
                  <span className="detail-v">{resultsData.gross}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-k">Mistakes per minute</span>
                  <span className="detail-v">{resultsData.mpm}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-k">Net WPM</span>
                  <span className="detail-v">{resultsData.net}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-k">Total strokes</span>
                  <span className="detail-v">{resultsData.strokes}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-k">Total words</span>
                  <span className="detail-v">{resultsData.words}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-k">Test length</span>
                  <span className="detail-v">{resultsData.timeStr}</span>
                </div>
              </div>

              <div className="panel">
                <div className="chart-title">
                  Net WPM over time — {resultsData.activeTitle}
                </div>
                <div className="chart-wrap">
                  {renderChartSvg(resultsData.samples, resultsData.errorTimes)}
                </div>
              </div>

              <div className="panel">
                <div className="chart-title">
                  Mistyped keys / Weak keys report
                </div>
                {resultsData.weakKeys.length === 0 ? (
                  <div style={{ color: "var(--muted)", fontSize: ".9rem", marginTop: ".35rem" }}>
                    Perfect accuracy — no mistyped keys in this test.
                  </div>
                ) : (
                  <div className="weak-keys-grid">
                    {resultsData.weakKeys.map((wk) => (
                      <div key={wk.expected} className="weak-key-card">
                        <span className="weak-key-box">{wk.expected}</span>
                        <span className="weak-key-count">{wk.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="actions">
                <button className="primary" type="button" onClick={restart}>
                  Try again
                </button>
                <span style={{ color: "var(--dim)", fontSize: ".85rem" }}>
                  or press <kbd>Enter</kbd>
                </span>
              </div>
            </section>
          )
        )}
      </main>

      <footer className="foot">
        <span>
          <kbd>Esc</kbd> restart
        </span>
        <span>
          <kbd>Backspace</kbd> fix a mistake
        </span>
        <span>The timer starts on your first keystroke</span>
      </footer>

      {/* Add / Manage Paragraphs Modal */}
      {paragraphModalOpen && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modalTitle"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setParagraphModalOpen(false);
              inputRef.current?.focus();
            }
          }}
        >
          <div className="sheet">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
              <h2 id="modalTitle">Paragraph Library & Format Adder</h2>
              <div className="chips" role="tablist">
                <button
                  type="button"
                  className="chip"
                  role="tab"
                  aria-checked={modalTab === "single"}
                  onClick={() => {
                    setModalError("");
                    setModalSuccess("");
                    setModalTab("single");
                  }}
                >
                  Name + Paragraph
                </button>
                <button
                  type="button"
                  className="chip"
                  role="tab"
                  aria-checked={modalTab === "format"}
                  onClick={() => {
                    setModalError("");
                    setModalSuccess("");
                    setModalTab("format");
                  }}
                >
                  Bulk Format
                </button>
                <button
                  type="button"
                  className="chip"
                  role="tab"
                  aria-checked={modalTab === "custom"}
                  onClick={() => {
                    setModalError("");
                    setModalSuccess("");
                    setModalTab("custom");
                  }}
                >
                  Quick Custom Text
                </button>
              </div>
            </div>

            {modalTab === "format" && (
              <>
                <p className="note">
                  Add one or multiple paragraphs at once using this specific format (or edit{" "}
                  <code>src/paragraphs.ts</code> manually anytime). Each paragraph name will appear in the home page dropdown and banner:
                </p>
                <div className="format-box">
                  {`# Paragraph Name 1\nWrite or paste the first paragraph text here...\n\n# Paragraph Name 2\nWrite or paste the second paragraph text here...`}
                </div>
                <textarea
                  rows={6}
                  spellCheck={false}
                  value={formatInput}
                  onChange={(e) => setFormatInput(e.target.value)}
                  placeholder={`# Solar System Wonders\nSaturn's rings are made mostly of chunks of ice and carbonaceous dust stretching hundreds of thousands of kilometers.\n\n# Ocean Depths\nThe deep sea remains one of the least explored frontiers on Earth, home to bioluminescent creatures thriving under immense pressure.`}
                />
                <div className="meta">
                  <span>
                    Supports <code># Name</code> followed by text, or <code>Name :: Text</code>
                  </span>
                  {modalError && <span className="errmsg">{modalError}</span>}
                  {modalSuccess && <span className="okmsg">{modalSuccess}</span>}
                </div>
                <div className="actions">
                  <button
                    className="primary"
                    type="button"
                    onClick={handleAddFormattedParagraphs}
                  >
                    Add to Paragraph Dropdown
                  </button>
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => {
                      setParagraphModalOpen(false);
                      inputRef.current?.focus();
                    }}
                  >
                    Close
                  </button>
                </div>
              </>
            )}

            {modalTab === "single" && (
              <>
                <p className="note">
                  Enter a paragraph name and its text. It will be saved to your dropdown list and shown on the home page.
                </p>
                <input
                  type="text"
                  placeholder="Paragraph Name (e.g. Lesson 11 - Home Row Mastery)"
                  value={singleNameInput}
                  onChange={(e) => setSingleNameInput(e.target.value)}
                />
                <textarea
                  rows={5}
                  spellCheck={false}
                  placeholder="Paste or write the paragraph text here..."
                  value={singleTextInput}
                  onChange={(e) => setSingleTextInput(e.target.value)}
                />
                <div className="meta">
                  <span>
                    {normalizeTypingText(singleTextInput)
                      ? `${normalizeTypingText(singleTextInput).split(" ").length} words · ${
                          normalizeTypingText(singleTextInput).length
                        } characters`
                      : "0 words · 0 characters"}
                  </span>
                  {modalError && <span className="errmsg">{modalError}</span>}
                  {modalSuccess && <span className="okmsg">{modalSuccess}</span>}
                </div>
                <div className="actions">
                  <button className="primary" type="button" onClick={handleAddSingleParagraph}>
                    Save & Select Paragraph
                  </button>
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => {
                      setParagraphModalOpen(false);
                      inputRef.current?.focus();
                    }}
                  >
                    Close
                  </button>
                </div>
              </>
            )}

            {modalTab === "custom" && (
              <>
                <p className="note">
                  Paste a one-off custom text without adding it to the named paragraph list.
                </p>
                <textarea
                  rows={6}
                  spellCheck={false}
                  value={customDraft}
                  onChange={(e) => {
                    setCustomDraft(e.target.value);
                    setModalError("");
                  }}
                  placeholder="Paste a paragraph, an article excerpt, a speech, anything you want to practice."
                />
                <div className="meta">
                  <span>
                    {normalizeTypingText(customDraft)
                      ? `${normalizeTypingText(customDraft).split(" ").length} words · ${
                          normalizeTypingText(customDraft).length
                        } characters`
                      : "0 words · 0 characters"}
                  </span>
                  {modalError && <span className="errmsg">{modalError}</span>}
                </div>
                <div className="actions">
                  <button className="primary" type="button" onClick={handleUseCustomText}>
                    Use this text
                  </button>
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => {
                      handleSelectSource("random");
                      setParagraphModalOpen(false);
                    }}
                  >
                    Use random words
                  </button>
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => {
                      setParagraphModalOpen(false);
                      inputRef.current?.focus();
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}

            {/* Existing Paragraphs List */}
            <h3>Available Paragraphs ({allParagraphs.length})</h3>
            <div className="para-list-box">
              {allParagraphs.map((p) => {
                const isUserAdded = p.id.startsWith("user-");
                const isSelected = selectedSource === p.id;
                return (
                  <div
                    key={p.id}
                    className={`para-list-item ${isSelected ? "selected" : ""}`}
                  >
                    <div className="para-list-info">
                      <div className="para-list-title">
                        <span>{p.name}</span>
                        {isSelected && <span className="badge">Active</span>}
                      </div>
                      <div className="para-list-preview">{p.text}</div>
                    </div>
                    <div style={{ display: "flex", gap: ".4rem", alignItems: "center" }}>
                      <button
                        type="button"
                        className="ghost"
                        style={{ padding: ".35rem .7rem", fontSize: ".8rem" }}
                        onClick={() => {
                          handleSelectSource(p.id);
                          setParagraphModalOpen(false);
                        }}
                      >
                        Select
                      </button>
                      {isUserAdded && (
                        <button
                          type="button"
                          className="ghost"
                          style={{
                            padding: ".35rem .6rem",
                            fontSize: ".8rem",
                            color: "var(--err)",
                          }}
                          onClick={() => handleDeleteUserParagraph(p.id)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsModalOpen && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settingsTitle"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setSettingsModalOpen(false);
              inputRef.current?.focus();
            }
          }}
        >
          <div className="sheet">
            <h2 id="settingsTitle">Settings</h2>
            <div>
              <h3>Typing behavior</h3>
              <div className="row">
                <div className="rl">
                  <div className="rt">Backspace</div>
                  <div className="rd">
                    Choose where backspace works. Current word locks the words you have already finished.
                  </div>
                </div>
                <div className="chips" role="radiogroup" aria-label="Backspace">
                  {(
                    [
                      ["off", "Off"],
                      ["word", "Current word"],
                      ["any", "Anywhere"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className="chip"
                      role="radio"
                      aria-checked={settings.backspace === val}
                      onClick={() => updateSetting("backspace", val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Error highlight</div>
                  <div className="rd">
                    Highlights mistyped characters in red while you continue typing.
                  </div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Error highlight"
                  aria-checked={settings.errorHighlight}
                  onClick={() => updateSetting("errorHighlight", !settings.errorHighlight)}
                />
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Block on error</div>
                  <div className="rd">
                    The cursor stays put until you press the correct key. Each wrong key counts as a mistake.
                  </div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Block on error"
                  aria-checked={settings.stopOnError}
                  onClick={() => updateSetting("stopOnError", !settings.stopOnError)}
                />
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Space skips the word</div>
                  <div className="rd">
                    Pressing space in the middle of a word jumps to the next one. Unfinished letters count as errors.
                  </div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Space skips the word"
                  aria-checked={settings.spaceSkip}
                  onClick={() => updateSetting("spaceSkip", !settings.spaceSkip)}
                />
              </div>

              <h3>Text (random words)</h3>
              <div className="row">
                <div className="rl">
                  <div className="rt">Punctuation</div>
                  <div className="rd">Adds commas, full stops and capitalised sentences.</div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Punctuation"
                  aria-checked={settings.punctuation}
                  onClick={() => updateSetting("punctuation", !settings.punctuation)}
                />
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Numbers</div>
                  <div className="rd">Mixes numbers in with the words.</div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Numbers"
                  aria-checked={settings.numbers}
                  onClick={() => updateSetting("numbers", !settings.numbers)}
                />
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Capital letters</div>
                  <div className="rd">Capitalises some words at random.</div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Capital letters"
                  aria-checked={settings.caps}
                  onClick={() => updateSetting("caps", !settings.caps)}
                />
              </div>

              <h3>Display and feedback</h3>
              <div className="row">
                <div className="rl">
                  <div className="rt">Cursor style</div>
                  <div className="rd">How the current position is marked.</div>
                </div>
                <div className="chips" role="radiogroup" aria-label="Cursor style">
                  {(
                    [
                      ["line", "Line"],
                      ["block", "Block"],
                      ["under", "Underline"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className="chip"
                      role="radio"
                      aria-checked={settings.caret === val}
                      onClick={() => updateSetting("caret", val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Text size</div>
                  <div className="rd">Size of the typing text.</div>
                </div>
                <div className="chips" role="radiogroup" aria-label="Text size">
                  {(
                    [
                      ["s", "Small"],
                      ["m", "Medium"],
                      ["l", "Large"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className="chip"
                      role="radio"
                      aria-checked={settings.fontSize === val}
                      onClick={() => updateSetting("fontSize", val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Hide live stats while typing</div>
                  <div className="rd">
                    Only the timer stays visible, so the numbers don't distract you. Results still show at the end.
                  </div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Hide live stats while typing"
                  aria-checked={settings.hideLive}
                  onClick={() => updateSetting("hideLive", !settings.hideLive)}
                />
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Key sounds</div>
                  <div className="rd">A soft click for each key and a low tone for mistakes.</div>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-label="Key sounds"
                  aria-checked={settings.sound}
                  onClick={() => updateSetting("sound", !settings.sound)}
                />
              </div>

              <div className="row">
                <div className="rl">
                  <div className="rt">Theme</div>
                  <div className="rd">System follows your device setting.</div>
                </div>
                <div className="chips" role="radiogroup" aria-label="Theme">
                  {(
                    [
                      ["system", "System"],
                      ["dark", "Dark"],
                      ["light", "Light"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className="chip"
                      role="radio"
                      aria-checked={settings.theme === val}
                      onClick={() => updateSetting("theme", val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="actions">
              <button
                className="primary"
                type="button"
                onClick={() => {
                  setSettingsModalOpen(false);
                  inputRef.current?.focus();
                }}
              >
                Done
              </button>
              <button
                className="ghost"
                type="button"
                onClick={() => {
                  setSettings({ ...DEFAULTS });
                  handleSelectSource("random");
                  try {
                    localStorage.setItem("ks-settings", JSON.stringify(DEFAULTS));
                  } catch {}
                }}
              >
                Reset to defaults
              </button>
            </div>
            <p className="note">
              Saved in this browser. Changes to the text options apply to your next test.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
