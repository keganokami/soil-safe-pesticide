import type { Metadata } from "next";
import Link from "next/link";
import {
  AXES,
  CONTACT_AGENT_GUIDE,
  DILUTION_CAUTIONS,
  GOAL,
  INDICATORS,
  JUDGING_STEPS,
  PESTICIDE_KINDS,
  PESTICIDE_KINDS_NOTE,
  PREREQUISITES,
  READY_TO_USE_CAUTIONS,
  READY_TO_USE_DEF,
  REQUIRED_CAUTIONS,
  SCENE,
  SOURCES,
  SOURCE_RULES,
  VERDICT_RULES,
} from "@/domain/criteria/text";
import { CRITERIA_VERSION } from "@/domain/criteria/version";
import { LEVEL_STYLE, VerdictChip } from "@/presentation/components/verdict-style";
import { ChevronLeft, ExternalLink } from "@/presentation/components/icons";

export const metadata: Metadata = {
  title: "判定基準 | 土にやさしい農薬チェッカー",
  description: "AIが農薬の使用可否を判定するときの基準（評価項目・しきい値・判定区分・情報源）",
};

export default function CriteriaPage() {
  return (
    <div className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center px-4">
          <Link href="/" className="-ml-2 flex min-h-11 items-center gap-1 rounded-xl px-2 font-bold text-primary">
            <ChevronLeft className="h-5 w-5" />
            一覧へ
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-8 px-4 pt-5 pb-12">
        <section>
          <h1 className="text-2xl font-bold text-primary-strong">判定基準</h1>
          <p className="mt-1 text-xs text-muted">第{CRITERIA_VERSION}版。AIはこの基準どおりに調査・判定するよう指示されています。</p>
          <p className="mt-4 rounded-2xl border border-primary/25 bg-ok-soft/50 p-4 text-[15px] leading-relaxed">
            <strong className="block text-primary-strong">目的</strong>
            {GOAL}
          </p>
          <h2 className="mt-5 text-sm font-bold">想定している使用場面</h2>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink">
            {SCENE.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="kinds">
          <h2 id="kinds" className="text-lg font-bold">農薬の分け方（有効成分による）</h2>
          <dl className="mt-3 space-y-3">
            {PESTICIDE_KINDS.map((k) => (
              <div key={k.name} className="rounded-2xl border border-line bg-white p-4">
                <dt className="font-bold">{k.name}</dt>
                <dd className="mt-1 text-sm leading-relaxed">{k.desc}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted">※ {PESTICIDE_KINDS_NOTE}。気門封鎖剤・特定防除資材・生物農薬は「低懸念の資材」として扱います。</p>
        </section>

        <section aria-labelledby="rtu">
          <h2 id="rtu" className="text-lg font-bold">そのまま使えるスプレーの扱い</h2>
          <p className="mt-2 text-sm leading-relaxed">
            {READY_TO_USE_DEF}は、薄める作業が無いため、容器を倒して濃い製品を排水溝に流してしまう心配が小さく、含まれる有効成分の量も少なめです。
            そのため、成分の値だけで「川への影響が高い」などと出ても使用NGにはせず、次のこぼれ対策を守ることを条件に条件付きOKとします。
            ただし、ラベルに「水産動植物に強い影響」とある製品は使用NGです。
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            {READY_TO_USE_CAUTIONS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="pre">
          <h2 id="pre" className="text-lg font-bold">使える製品の前提</h2>
          <p className="mt-1 text-sm text-muted">どれか1つでも満たさない場合は使用NGです。</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            {PREREQUISITES.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="flow">
          <h2 id="flow" className="text-lg font-bold">判定の流れ</h2>
          <ol className="mt-3 space-y-2 text-sm leading-relaxed">
            {JUDGING_STEPS.map((t, i) => (

              <li key={t} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span className="pt-0.5">{t}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="axes">
          <h2 id="axes" className="text-lg font-bold">評価する項目</h2>
          <p className="mt-1 text-sm text-muted">判定に使う必須3項目と、参考項目1つです。有効成分が複数あるときは、項目ごとに最もリスクの高い成分で評価します。</p>
          <div className="mt-3 space-y-3">
            {AXES.map((a) => (
              <article key={a.key} className="rounded-2xl border border-line bg-white p-4">
                <h3 className="flex items-center gap-2 font-bold">
                  {a.name}
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${a.reference ? "bg-stone-100 text-stone-600" : "bg-primary/10 text-primary-strong"}`}>
                    {a.reference ? "参考" : "必須"}
                  </span>
                </h3>
                <p className="text-sm text-ink">{a.question}</p>
                <p className="mt-2 text-xs leading-relaxed text-muted">指標: {a.metric}</p>
                <dl className="mt-3 space-y-1.5 text-sm">
                  {(
                    [
                      ["低", a.low],
                      ["中", a.mid],
                      ["高", a.high],
                    ] as const
                  ).map(([lv, t]) => (
                    <div key={lv} className="flex items-start gap-2">
                      <dt className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${LEVEL_STYLE[lv]}`}>リスク{lv}</dt>
                      <dd className="leading-relaxed">{t}</dd>
                    </div>
                  ))}
                </dl>
                {a.note && <p className="mt-2 text-xs text-muted">※ {a.note}</p>}
                <p className="mt-2 text-xs text-muted">根拠: {a.sources.join("・")}（下の出典一覧）</p>
              </article>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">
            しきい値は、FAMICの審査ガイダンス（ラベル表示の区分）とPPDB（農薬特性データベース）の区分に合わせています。
          </p>
        </section>

        <section aria-labelledby="indicators">
          <h2 id="indicators" className="text-lg font-bold">数値の見方</h2>
          <dl className="mt-3 space-y-2">
            {INDICATORS.map((i) => (
              <div key={i.name} className="rounded-2xl border border-line bg-white p-4 text-sm leading-relaxed">
                <dt className="font-bold">{i.name}</dt>
                <dd className="mt-1">{i.plain}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="rules">
          <h2 id="rules" className="text-lg font-bold">判定区分の決め方</h2>
          <p className="mt-1 text-sm text-muted">上から順に当てはめ、最初に該当した区分になります。</p>
          <ol className="mt-3 space-y-3">
            {VERDICT_RULES.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <VerdictChip verdict={r.verdict} />
                  {r.scope && <strong className="text-sm">{r.scope}</strong>}
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                  {r.when.map((w) => (
                    <li key={w.text}>
                      {w.text}
                      {w.sub && (
                        <ul className="mt-1 list-[circle] space-y-1 pl-5">
                          {w.sub.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="must">
          <h2 id="must" className="text-lg font-bold">「必ず守ること」に必ず入れる観点</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            {REQUIRED_CAUTIONS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-bold">薄めて使う製品では、さらに</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            {DILUTION_CAUTIONS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm leading-relaxed">
            <strong>効き方に合わせた使い方: </strong>
            {CONTACT_AGENT_GUIDE}。
          </p>
        </section>

        <section aria-labelledby="research">
          <h2 id="research" className="text-lg font-bold">調査のルール</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">
            {SOURCE_RULES.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="sources">
          <h2 id="sources" className="text-lg font-bold">出典一覧</h2>
          <ul className="mt-3 space-y-1">
            {SOURCES.map((src) => (
              <li key={src.id}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-start gap-1.5 py-2 text-sm text-primary underline underline-offset-2"
                >
                  <span className="shrink-0 font-bold no-underline">{src.id}</span>
                  <span>
                    {src.title}
                    <span className="text-muted">（{src.org}）</span>
                  </span>
                  <ExternalLink className="mt-0.5 h-4 w-4 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <p className="border-t border-line pt-6 text-xs leading-relaxed text-muted">
          判定はAIが調査・要約した参考情報です。使用前に必ず製品ラベルを確認し、農薬取締法（適用作物以外への使用禁止など）に従ってください。
        </p>
      </main>
    </div>
  );
}
