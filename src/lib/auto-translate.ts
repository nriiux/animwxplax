import { useEffect } from "react";
import { translateTexts } from "./catalog.functions";

// Translates every visible text in the app (including hardcoded strings) into the chosen language.
const orig = new WeakMap<Text, string>();
// Last value this script wrote/saw on each node, so changes made by React are detected reliably.
const seen = new WeakMap<Text, string>();
const SKIP = "script,style,input,textarea,code,[data-no-translate],.splash-title,.player-title h1,.si-head-text h2,.si-char small,.si-sheet h2";
const shouldTranslate = (s: string) => /\p{L}{2}/u.test(s) && s.trim().length < 2000;

export function useAutoTranslate(lang: string) {
  useEffect(() => {
    const ck = `av-tr2-${lang}`;
    const tries = new Map<string, number>();
    let cache: Record<string, string> = {};
    try { cache = JSON.parse(localStorage.getItem(ck) || "{}"); } catch { /* ignore */ }
    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let alive = true;
    let applying = false;

    const nodes = (): Text[] => {
      const out: Text[] = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n: Node | null;
      while ((n = w.nextNode())) {
        const t = n as Text;
        if (t.parentElement?.closest(SKIP)) continue;
        out.push(t);
      }
      return out;
    };
    const apply = () => {
      applying = true;
      for (const t of nodes()) {
        const cur = t.nodeValue ?? "";
        let src = orig.get(t);
        // React (or a language switch) changed the text: treat the new value as the source.
        if (src === undefined || cur !== seen.get(t)) { src = cur; orig.set(t, cur); }
        seen.set(t, cur);
        const key = src.trim();
        if (!shouldTranslate(key)) continue;
        const tr = cache[key];
        if (tr) { const v = src.replace(key, tr); if (cur !== v) t.nodeValue = v; seen.set(t, v); }
        else if ((tries.get(key) ?? 0) < 3) pending.add(key);
      }
      applying = false;
      if (pending.size && !timer) timer = setTimeout(flush, 250);
    };
    const flush = async () => {
      timer = null;
      const batch = [...pending].slice(0, 50);
      batch.forEach((k) => pending.delete(k));
      let res: string[] = batch;
      try { res = await translateTexts({ data: { lang, texts: batch } }); } catch { /* retry later */ }
      if (!alive) return;
      batch.forEach((k, i) => {
        const v = res[i];
        // Only remember real answers; failures are retried later instead of being cached as untranslated.
        if (v) cache[k] = v; else tries.set(k, (tries.get(k) ?? 0) + 1);
      });
      try { localStorage.setItem(ck, JSON.stringify(cache)); } catch { /* full */ }
      apply();
    };

    // Undo only our own translations; text React already replaced is left alone.
    const restore = () => { for (const t of nodes()) { const s = orig.get(t); if (s !== undefined && t.nodeValue === seen.get(t) && t.nodeValue !== s) { t.nodeValue = s; seen.set(t, s); } } };
    if (!lang) return;
    // Spanish is the base language of most hardcoded text, but some is English, so translate for every language.
    apply();
    const mo = new MutationObserver(() => { if (!applying) apply(); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => { alive = false; mo.disconnect(); if (timer) clearTimeout(timer); restore(); };
  }, [lang]);
}
