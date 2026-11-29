import { entryCategoryOf } from "@/domain/display";
import type { IndexEntry } from "@/domain/published";
import { requestUrl } from "../request-url";
import { MaterialBadge } from "./MaterialBadge";
import { Send } from "./icons";

/** 未判定の商品のリクエスト導線。検索欄に入力した語はフォームに引き継ぐ。判定済みの商品名なら結果へ案内する */
export function RequestCard({ query, exact, onOpen }: { query: string; exact: IndexEntry | null; onOpen: (id: string) => void }) {
  if (exact) {
    return (
      <section aria-labelledby="req-title" className="mt-5 rounded-2xl border border-primary/25 bg-ok-soft/50 p-4">
        <h2 id="req-title" className="font-bold break-words text-primary-strong">
          「{exact.name}」は判定済みです
        </h2>
        <p className="mt-1.5">
          <MaterialBadge category={entryCategoryOf(exact)} registrationNumber={exact.registrationNumber} materialType={exact.materialType} />
        </p>
        <a
          href={`?id=${encodeURIComponent(exact.id)}`}
          onClick={(ev) => {
            ev.preventDefault();
            onOpen(exact.id);
          }}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 font-bold text-white transition-colors duration-200 hover:bg-primary-strong"
        >
          判定結果を見る
        </a>
      </section>
    );
  }
  const href = requestUrl(query);
  if (!href) return null;
  return (
    <section aria-labelledby="req-title" className="mt-5 rounded-2xl border border-primary/25 bg-ok-soft/50 p-4">
      <h2 id="req-title" className="font-bold text-primary-strong">
        まだ判定されていない商品は？
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ink">
        農薬のほか、活力剤・液体肥料・土壌改良材なども受け付けます。商品名を送ると自動で判定し、数分〜十数分でこのサイトに追加されます（登録不要・1分）。
      </p>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 font-bold text-white transition-colors duration-200 hover:bg-primary-strong"
      >
        <Send className="h-5 w-5 shrink-0" />
        <span className="line-clamp-2 py-2 text-center break-all">{query ? `「${query}」をリクエスト` : "判定をリクエストする"}</span>
      </a>
    </section>
  );
}
