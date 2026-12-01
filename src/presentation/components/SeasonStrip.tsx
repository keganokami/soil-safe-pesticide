import { toResidentWording } from "@/domain/display";
import { normalizeSeasons } from "@/domain/season";
import { SEASONS, type SeasonNote } from "@/domain/verdict";
import { CheckCircle } from "./icons";

/**
 * おすすめの時期: 5つの季節を横一列に並べ、使う季節は色とチェック印と「おすすめ」の文字で示す（色だけに頼らない）。
 * seasons が無い・空（古いデータ・使用NG）のときは何も出さない
 */
export function SeasonStrip({ seasons }: { seasons?: SeasonNote[] }) {
  const list = normalizeSeasons(seasons ?? []);
  if (list.length === 0) return null;
  const used = new Set(list.map((s) => s.season));
  return (
    <section className="rounded-2xl border border-line bg-white px-5 py-4" aria-labelledby="seasons-title">
      <h3 id="seasons-title" className="text-sm font-bold">
        おすすめの時期
      </h3>
      <ul className="mt-2.5 grid grid-cols-5 gap-1.5">
        {SEASONS.map((s) => {
          const on = used.has(s);
          return (
            <li
              key={s}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-center ${
                on ? "bg-ok-soft font-bold text-ok-strong" : "bg-stone-100 text-stone-400"
              }`}
            >
              <span className="text-[13px] leading-tight">{s}</span>
              {on ? (
                <span className="flex items-center gap-0.5 text-[11px] leading-none">
                  <CheckCircle className="h-3 w-3" />
                  おすすめ
                </span>
              ) : (
                <span className="text-[11px] leading-none">
                  <span aria-hidden="true">–</span>
                  <span className="sr-only">おすすめではない</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">
        {list.map((s) => (
          <li key={s.season}>
            <span className="font-bold">{s.season}</span>
            {s.note && `: ${toResidentWording(s.note)}`}
          </li>
        ))}
      </ul>
    </section>
  );
}
