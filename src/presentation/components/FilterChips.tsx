import { VERDICT_LABEL } from "@/domain/display";
import { PURPOSES, PURPOSE_LABEL, type Purpose } from "@/domain/purpose";
import {
  VERDICT_KEYS, VERDICT_KEY_KIND, hasFilter, type FacetCounts, type ListState, type VerdictKey,
} from "../listing";

const toggle = <T,>(list: T[], v: T, order: readonly T[]): T[] => order.filter((x) => (x === v ? !list.includes(v) : list.includes(x)));

function Chip({ label, count, pressed, onClick }: { label: string; count: number; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full border px-3 text-sm font-bold transition-colors duration-200 ${
        pressed ? "border-primary bg-primary text-white" : "border-line bg-white text-ink hover:border-primary/50"
      }`}
    >
      {label}
      <span className={`text-xs font-normal ${pressed ? "text-white/90" : "text-muted"}`}>{count}</span>
    </button>
  );
}

/** 判定・用途の絞り込みチップ（複数選択。折り返して並べる）。何か選んでいるときだけ「条件をクリア」を出す */
export function FilterChips({ state, counts, onChange }: { state: ListState; counts: FacetCounts; onChange: (next: ListState) => void }) {
  return (
    <div className="mt-3 space-y-2">
      <div role="group" aria-label="判定で絞り込む" className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
        <span aria-hidden="true" className="w-full text-xs font-bold text-muted">判定で絞り込む</span>
        {VERDICT_KEYS.map((k: VerdictKey) => (
          <Chip
            key={k}
            label={VERDICT_LABEL[VERDICT_KEY_KIND[k]]}
            count={counts.verdict[k]}
            pressed={state.verdicts.includes(k)}
            onClick={() => onChange({ ...state, verdicts: toggle(state.verdicts, k, VERDICT_KEYS) })}
          />
        ))}
      </div>
      <div role="group" aria-label="用途で絞り込む" className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
        <span aria-hidden="true" className="w-full text-xs font-bold text-muted">用途で絞り込む</span>
        {PURPOSES.map((p: Purpose) => (
          <Chip
            key={p}
            label={PURPOSE_LABEL[p]}
            count={counts.purpose[p]}
            pressed={state.purposes.includes(p)}
            onClick={() => onChange({ ...state, purposes: toggle(state.purposes, p, PURPOSES) })}
          />
        ))}
      </div>
      {hasFilter(state) && (
        <button
          type="button"
          onClick={() => onChange({ ...state, verdicts: [], purposes: [] })}
          className="min-h-11 cursor-pointer rounded-xl px-2 text-sm font-bold text-primary underline underline-offset-2"
        >
          条件をクリア
        </button>
      )}
    </div>
  );
}
