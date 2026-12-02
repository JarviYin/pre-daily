"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AudioSegment } from "@/lib/bilingual";

const RATES = [1, 1.25, 1.5] as const;

function subscribeNoop(): () => void {
  return () => {};
}

function getSpeechSupport(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

function getServerSpeechSupport(): boolean {
  return false;
}

export function AudioBriefing({ segments }: { segments: AudioSegment[] }) {
  const supported = useSyncExternalStore(
    subscribeNoop,
    getSpeechSupport,
    getServerSpeechSupport
  );
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1.25);

  const activeRunRef = useRef(0);
  const rateRef = useRef<(typeof RATES)[number]>(1.25);

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, []);

  if (!supported || segments.length === 0) return null;

  function pickZhVoice(): SpeechSynthesisVoice | undefined {
    try {
      const voices = window.speechSynthesis.getVoices();
      return (
        voices.find((v) => v.lang === "zh-CN") ||
        voices.find((v) => v.lang.toLowerCase().startsWith("zh"))
      );
    } catch {
      return undefined;
    }
  }

  function speakFrom(index: number, runId: number) {
    if (index >= segments.length) {
      setStatus("idle");
      setCurrentIdx(0);
      return;
    }
    setCurrentIdx(index);
    const seg = segments[index];
    const utter = new SpeechSynthesisUtterance(seg.text);
    utter.lang = "zh-CN";
    utter.rate = rateRef.current;
    const voice = pickZhVoice();
    if (voice) utter.voice = voice;

    utter.onend = () => {
      if (activeRunRef.current !== runId) return;
      speakFrom(index + 1, runId);
    };
    utter.onerror = () => {
      if (activeRunRef.current !== runId) return;
      setStatus("idle");
    };

    window.speechSynthesis.speak(utter);
  }

  function handleTogglePlay() {
    try {
      if (status === "idle") {
        window.speechSynthesis.cancel();
        const runId = ++activeRunRef.current;
        setStatus("playing");
        speakFrom(currentIdx, runId);
      } else if (status === "playing") {
        window.speechSynthesis.pause();
        setStatus("paused");
      } else if (status === "paused") {
        window.speechSynthesis.resume();
        setStatus("playing");
      }
    } catch {
      setStatus("idle");
    }
  }

  function handleStop() {
    activeRunRef.current++;
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    setStatus("idle");
    setCurrentIdx(0);
  }

  function cycleRate() {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    rateRef.current = next;
    if (status === "playing") {
      window.speechSynthesis.cancel();
      const runId = ++activeRunRef.current;
      speakFrom(currentIdx, runId);
    }
  }

  const activeSeg = segments[currentIdx] ?? segments[0];

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={handleTogglePlay}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-fg transition-colors hover:border-bull/40 hover:text-bull"
      >
        <span aria-hidden>
          {status === "playing" ? "⏸" : "🎧"}
        </span>
        <span>
          {status === "idle"
            ? "3分钟听早报"
            : status === "playing"
              ? `播报中 ${currentIdx + 1}/${segments.length}`
              : "继续收听"}
        </span>
      </button>

      {status !== "idle" && (
        <>
          <button
            type="button"
            onClick={cycleRate}
            className="tnum cursor-pointer rounded-md border border-line bg-surface-2 px-2 py-1 text-[11px] text-muted transition-colors hover:text-fg"
            title="切换播报倍速"
          >
            {rate}x
          </button>
          <button
            type="button"
            onClick={handleStop}
            className="cursor-pointer rounded-md border border-line bg-surface-2 px-2 py-1 text-[11px] text-muted transition-colors hover:text-bear"
            title="停止播报"
          >
            停止
          </button>
          <span className="hidden text-[11px] text-faint sm:inline">
            · {activeSeg.label}
          </span>
        </>
      )}
    </div>
  );
}
