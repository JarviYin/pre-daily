"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { DailyIssue } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { formatMove, formatPct, formatVolume } from "@/lib/format";
import { FOCUS_TOPICS } from "@/lib/focus/catalog";
import { focusResponseSchema, type FocusResponse, type FocusTopicId } from "@/lib/focus/types";

const PREFERENCES_KEY = "predaily.focus.topics.v1";
const FEEDBACK_KEY = "predaily.focus.feedback.v1";
const STORAGE_EVENT = "predaily-focus-storage";
const emptySnapshot = () => "";
const readStored = (key: string) => {
  try { return window.localStorage.getItem(key) ?? ""; } catch { return ""; }
};
const readTopics = () => readStored(PREFERENCES_KEY);
const readFeedback = () => readStored(FEEDBACK_KEY);
function subscribeStorage(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(STORAGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(STORAGE_EVENT, listener);
  };
}
function writeStored(key: string, value: unknown): boolean {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event(STORAGE_EVENT));
    return true;
  } catch { return false; }
}
function parseTopics(raw: string): FocusTopicId[] {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return FOCUS_TOPICS.filter((topic) => value.includes(topic.id)).map((topic) => topic.id).slice(0, 3);
  } catch { return []; }
}
type Feedback = Record<string, "useful" | "irrelevant">;
function parseFeedback(raw: string): Feedback {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v === "useful" || v === "irrelevant").slice(-100)) as Feedback;
  } catch { return {}; }
}
function snapshotTime(iso: string): string {
  const value = new Date(iso);
  if (!Number.isFinite(value.getTime())) return "时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(value);
}

export function FocusReader({ issue, preview }: { issue: DailyIssue; preview: boolean }) {
  const storedTopics = useSyncExternalStore(subscribeStorage, readTopics, emptySnapshot);
  const storedFeedback = useSyncExternalStore(subscribeStorage, readFeedback, emptySnapshot);
  const savedTopics = useMemo(() => parseTopics(storedTopics), [storedTopics]);
  const savedFeedback = useMemo(() => parseFeedback(storedFeedback), [storedFeedback]);
  const [draftTopics, setDraftTopics] = useState<FocusTopicId[] | null>(null);
  const [localFeedback, setLocalFeedback] = useState<Feedback | null>(null);
  const topics = draftTopics ?? savedTopics;
  const feedback = localFeedback ?? savedFeedback;
  const [result, setResult] = useState<FocusResponse | null>(null);
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [storageNote, setStorageNote] = useState("");
  const controller = useRef<AbortController | null>(null);
  const requestId = useRef(0);
  const resultsRef = useRef<HTMLElement>(null);
  const editionHref = preview ? "/preview/focus/edition" : `/daily/${issue.date}`;

  useEffect(() => () => controller.current?.abort(), []);

  function changeTopics(next: FocusTopicId[]) {
    controller.current?.abort();
    requestId.current += 1;
    setBusy(false);
    setResult(null);
    setError("");
    setDraftTopics(next);
  }

  async function findFocus(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!topics.length || busy) return;
    const selected = [...topics];
    setStorageNote(writeStored(PREFERENCES_KEY, selected) ? "已记住你的主题，下次打开可直接使用。" : "浏览器未能保存偏好，本次仍可使用。");
    controller.current?.abort();
    const pending = new AbortController();
    controller.current = pending;
    const currentId = ++requestId.current;
    const timeout = setTimeout(() => pending.abort(), 15_000);
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/focus", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: issue.date, topics: selected }), signal: pending.signal,
      });
      if (!response.ok) throw new Error(response.status === 404 || response.status === 409 ? "edition" : "request");
      const parsed = focusResponseSchema.parse(await response.json());
      const ids = new Set(issue.markets.map((market) => market.marketId));
      if (parsed.date !== issue.date || parsed.generatedAt !== issue.generatedAt ||
        parsed.items.length > 3 || new Set(parsed.items.map((item) => item.marketId)).size !== parsed.items.length ||
        parsed.items.some((item) => !ids.has(item.marketId) || !item.matchedTopics.length || item.matchedTopics.some((topic) => !selected.includes(topic)))) {
        throw new Error("edition");
      }
      if (currentId !== requestId.current) return;
      setResult(parsed);
      setEditing(false);
      requestAnimationFrame(() => resultsRef.current?.focus({ preventScroll: true }));
    } catch (cause) {
      if (currentId !== requestId.current) return;
      setError(cause instanceof Error && cause.message === "edition"
        ? "本期内容可能已更新，请刷新页面后重新筛选。"
        : "这次筛选未完成，请重试，或先阅读完整早报。");
    } finally {
      clearTimeout(timeout);
      if (currentId === requestId.current) setBusy(false);
    }
  }

  function markFeedback(marketId: string, value: "useful" | "irrelevant") {
    const key = `${issue.date}:${marketId}`;
    const next = { ...feedback };
    if (next[key] === value) delete next[key];
    else next[key] = value;
    const bounded = Object.fromEntries(Object.entries(next).slice(-100));
    setLocalFeedback(bounded);
    if (!writeStored(FEEDBACK_KEY, bounded)) setStorageNote("浏览器未能保存反馈，本次仍可标记。");
  }

  return (
    <main>
      {preview && <aside className="focus-preview" role="note">本地体验预览 · 所有事件、数值与解读均为虚构示例，不调用真实模型。</aside>}
      <section className="focus-intro" aria-labelledby="focus-title">
        <p className="focus-eyebrow">我的三条 <span>FOR YOU</span></p>
        <h1 id="focus-title">先读你关心的三条</h1>
        <p className="focus-lead">世界每天有很多变化。给自己三分钟，先读与你有关的。</p>
        <div className="focus-edition-meta"><span>{issue.date.replaceAll("-", ".")} 早报</span><span>{snapshotTime(issue.generatedAt)} 更新 · 刊发时快照，非实时</span></div>
      </section>

      {!editing && result && <div className="focus-following">
        <div><span>当前关注</span><p>{topics.map((id) => FOCUS_TOPICS.find((topic) => topic.id === id)!.label).join(" · ")}</p></div>
        <button type="button" className="focus-text-button" onClick={() => {
          setEditing(true);
          requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[name="topics"]:checked')?.focus());
        }}>调整主题</button>
      </div>}
      <form className="focus-preferences" onSubmit={findFocus} hidden={!editing}>
        <fieldset>
          <legend>你想关注什么？<span>选择 1–3 个主题</span></legend>
          <div className="focus-topics">
            {FOCUS_TOPICS.map((topic) => {
              const checked = topics.includes(topic.id);
              return <label key={topic.id} className={`focus-topic${checked ? " is-selected" : ""}`}>
                <input type="checkbox" name="topics" value={topic.id} checked={checked} disabled={!checked && topics.length >= 3}
                  onChange={() => changeTopics(checked ? topics.filter((id) => id !== topic.id) : [...topics, topic.id])} />
                <span><strong>{topic.label}</strong><small>{topic.description}</small></span>
                <span className="focus-check" aria-hidden="true">{checked ? "✓" : "+"}</span>
              </label>;
            })}
          </div>
        </fieldset>
        <div className="focus-form-actions">
          <button className="focus-primary" type="submit" disabled={!topics.length || busy}>{busy ? "正在整理与你有关的内容…" : "查看我的三条 →"}</button>
          <span className="focus-selected-count">已选 {topics.length} / 3</span>
          {topics.length > 0 && <button className="focus-text-button" type="button" onClick={() => {
            changeTopics([]);
            setStorageNote(writeStored(PREFERENCES_KEY, null) ? "已清除本机主题偏好。" : "浏览器未能清除已保存偏好。");
          }}>清除偏好</button>}
        </div>
        <p className="focus-privacy">不用注册。偏好和反馈仅在本机保存；筛选请求会发送当次所选主题。</p>
        <p className="focus-storage-note" role="status">{storageNote}</p>
      </form>

      {error && <div className="focus-error" role="alert"><p>{error}</p><button type="button" className="focus-text-button" onClick={() => window.location.reload()}>刷新页面</button><Link href={editionHref}>阅读完整早报 →</Link></div>}
      <section className="focus-results" ref={resultsRef} tabIndex={-1} aria-label="筛选结果" aria-busy={busy}>
        {busy && <div className="focus-wait" role="status"><span className="focus-loading-dot" />正在从本期早报中筛选。原始市场与解读保持不变。</div>}
        {!busy && !result && !error && <div className="focus-before"><span>01 — 03</span><p>选好主题，你的阅读清单就从这里开始。</p><Link href={editionHref}>也可以先看完整早报 →</Link></div>}
        {result && <>
          <div className="focus-results-heading"><h2>{result.items.length ? `本期先读这 ${result.items.length} 条` : "这期没有直接相关的内容"}</h2><Link href={editionHref}>完整早报 ↗</Link></div>
          <p className="focus-method">{result.mode === "jev" ? "按你关注的主题匹配，保留原始来源与解读。" : result.reason === "unavailable" || result.reason === "rate_limited" ? "语义筛选暂不可用，已按主题对应的栏目筛选。" : "当前按主题对应的栏目筛选，顺序沿用本期早报。"}{result.items.length > 0 && result.items.length < 3 ? " 相关内容不足三条，保留实际匹配数量。" : ""}</p>
          {!result.items.length && <div className="focus-no-results"><p>换一个主题试试，或阅读本期完整早报。我们不会用无关内容凑满三条。</p><button type="button" className="focus-text-button" onClick={() => {
            setEditing(true);
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[name="topics"]:checked')?.focus());
          }}>调整关注主题 ↑</button></div>}
          <ol className="focus-list">
            {result.items.map((item, index) => {
              const market = issue.markets.find((candidate) => candidate.marketId === item.marketId)!;
              const news = issue.news?.items.find((entry) => entry.slug === market.slug);
              const leading = market.outcomes[0];
              const vote = feedback[`${issue.date}:${market.marketId}`];
              const matchedLabels = item.matchedTopics.map((id) => FOCUS_TOPICS.find((topic) => topic.id === id)!.label);
              return <li key={market.marketId}>
                <article className="focus-item">
                  <div className="focus-item-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</div>
                  <div className="focus-item-content">
                    <p className="focus-match">{CATEGORY_META[market.category].label} <span>·</span> {result.mode === "jev" ? "与你关注的主题相关" : "来自所选主题栏目"}：{matchedLabels.join("、")}</p>
                    <h3>{preview ? "示例｜" : ""}{news?.title ?? market.title}</h3>
                    {news && news.title !== market.title && <p className="focus-original-title">原始市场：{market.title}</p>}
                    <p className="focus-insight">{market.analysis?.insight}</p>
                    <div className="focus-market-facts">
                      {leading && <span>{leading.option} <strong className="tnum">{formatPct(leading.probability)}</strong></span>}
                      {market.leadingChange !== null && <span>该选项 24h <strong className="tnum">{formatMove(market.leadingChange).text}</strong></span>}
                      <span>24h 成交 <strong className="tnum">{formatVolume(market.volume24hr)}</strong></span>
                    </div>
                    {market.analysis?.risk && <p className="focus-risk">阅读提醒 · {market.analysis.risk}</p>}
                    <div className="focus-item-actions">
                      <a href={market.sourceUrl} target="_blank" rel="noopener noreferrer">{preview ? "访问 Polymarket（示例无对应市场）↗" : "核对原始市场 ↗"}</a>
                      <div className="focus-feedback" aria-label={`第 ${index + 1} 条阅读反馈`}>
                        <button type="button" aria-pressed={vote === "useful"} onClick={() => markFeedback(market.marketId, "useful")}>{vote === "useful" ? "✓ 有帮助" : "有帮助"}</button>
                        <button type="button" aria-pressed={vote === "irrelevant"} onClick={() => markFeedback(market.marketId, "irrelevant")}>{vote === "irrelevant" ? "✓ 不相关" : "不相关"}</button>
                      </div>
                    </div>
                    {vote && <p className="focus-feedback-note" role="status">{vote === "useful" ? "已记下这条反馈。" : "已记下。你可以调整主题后重新筛选。"}反馈只保存在本机。</p>}
                  </div>
                </article>
              </li>;
            })}
          </ol>
          <div className="focus-end"><p>三条之外，也值得留意全局。</p><Link href={editionHref}>继续阅读本期完整早报 →</Link></div>
        </>}
      </section>
    </main>
  );
}
