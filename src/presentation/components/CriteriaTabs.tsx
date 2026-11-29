"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nextTab } from "../tabs";

const TABS = [
  { id: "pesticide", label: "農薬の基準" },
  { id: "non-pesticide", label: "農薬以外の資材の基準" },
] as const;
type TabId = (typeof TABS)[number]["id"];
const IDS = TABS.map((t) => t.id) as readonly TabId[];

const fromHash = (hash: string): TabId | null => {
  const h = hash.replace(/^#/, "");
  return (IDS as readonly string[]).includes(h) ? (h as TabId) : null;
};

/**
 * 判定基準の2タブ（WAI-ARIA Tabs、自動切替）。←/→（端で回り込み）・Home・End で移動。
 * #pesticide / #non-pesticide で最初のタブを選び、切り替えると URL の # も更新する。
 * 静的出力では両方のパネルを HTML に出し、選ばれていないほうは hidden にする
 */
export function CriteriaTabs({ pesticide, nonPesticide }: { pesticide: React.ReactNode; nonPesticide: React.ReactNode }) {
  const [active, setActive] = useState<TabId>("pesticide");
  const refs = useRef<Record<TabId, HTMLButtonElement | null>>({ pesticide: null, "non-pesticide": null });

  useEffect(() => {
    const sync = () => {
      const t = fromHash(window.location.hash);
      if (t) setActive(t);
      return t;
    };
    // 他のページから #non-pesticide などで来たときは、タブの位置まで移動する
    if (sync()) document.getElementById("criteria-tablist")?.scrollIntoView({ block: "start" });
    // Next の Link 遷移では、マウントのあとで hash が入ることがあるため、次の描画でも確かめる
    const raf = window.requestAnimationFrame(() => {
      sync();
    });
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  const select = useCallback((id: TabId, focus: boolean) => {
    setActive(id);
    try {
      window.history.replaceState(null, "", `#${id}`);
    } catch {
      // URL を書き換えられない環境では、タブの切り替えだけ行う
    }
    if (focus) refs.current[id]?.focus();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent, id: TabId) => {
    const to = nextTab(IDS, id, e.key);
    if (!to) return;
    e.preventDefault();
    select(to, true);
  };

  return (
    <div>
      <div id="criteria-tablist" role="tablist" aria-label="判定基準の種類" className="grid scroll-mt-20 grid-cols-2 border-b border-line">
        {TABS.map((t) => {
          const selected = active === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(t.id, false)}
              onKeyDown={(e) => onKeyDown(e, t.id)}
              className={`min-h-14 cursor-pointer border-b-4 px-2 py-2 text-sm leading-snug ${
                selected ? "border-primary font-bold text-primary-strong" : "border-transparent text-muted"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {TABS.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`panel-${t.id}`}
          aria-labelledby={`tab-${t.id}`}
          tabIndex={0}
          hidden={active !== t.id}
          className="space-y-8 pt-6 focus-visible:outline-offset-4"
        >
          {t.id === "pesticide" ? pesticide : nonPesticide}
        </div>
      ))}
    </div>
  );
}
