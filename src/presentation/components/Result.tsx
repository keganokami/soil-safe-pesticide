"use client";

import { useEffect, useRef, useState } from "react";
import { CRITERIA_VERSION } from "@/domain/criteria/version";
import {
  NON_PESTICIDE_INTRO, PENDING_RESULT_NOTE, cautionsHeading, categoryOf, isPesticideSide, isStaleCriteria, materialBadgeOf, toResidentWording,
} from "@/domain/display";
import { criteriaVersionOf, safeHref, type VerdictFile } from "@/domain/published";
import { isUsable, type Verdict } from "@/domain/verdict";
import { formatDate } from "../format";
import { MaterialBasis, PesticideBasis } from "./Basis";
import { MaterialBadge } from "./MaterialBadge";
import { SeasonStrip } from "./SeasonStrip";
import { AlertTriangle, ChevronDown, ExternalLink, ShieldAlert } from "./icons";
import { VERDICT_STYLE } from "./verdict-style";

/** keyCautions が無い古いデータ向けに、既存項目から最重要の注意点を組み立てる */
function cautionsOf(v: Verdict): string[] {
  if (v.keyCautions?.length) return v.keyCautions;
  if (v.verdict === "不可" || v.verdict === "判定不能") return v.reasons.slice(0, 3);
  return [...v.usage.soilProtectionTips.slice(0, 2), ...v.usage.spillPrevention.slice(0, 2)];
}

export function Result({ data }: { data: VerdictFile }) {
  const v = data.verdict;
  const s = VERDICT_STYLE[v.verdict];
  const ok = isUsable(v.verdict);
  // 区分が無い古いデータは農薬として、今までどおり表示する
  const category = categoryOf(v);
  const pesticideSide = isPesticideSide(category);
  const badge = materialBadgeOf(category, v.product.registrationNumber, v.materialAssessment?.materialType);
  const cautions = cautionsOf(v).map(toResidentWording);
  const version = criteriaVersionOf(data);
  // 条件付きOKの警告に出すリスク（中・高のみ、高を先に）
  const risks = (
    [
      ["こぼれると川の生き物に影響", v.soilAssessment.aquaticRiskOnSpill],
      ["土の中で移動しやすい", v.soilAssessment.mobility],
      ["土に残りやすい", v.soilAssessment.persistence],
      ["土の生き物に影響", v.soilAssessment.soilOrganisms],
    ] as const
  )
    .filter(([, a]) => a.level === "高" || a.level === "中")
    .sort((a, b) => (a[1].level === "高" ? -1 : 0) - (b[1].level === "高" ? -1 : 0));

  return (
    <article className="space-y-4">
      {/* ── ファーストビュー: 判定 ── */}
      <section className={`rounded-2xl px-5 py-5 ${s.hero}`} aria-labelledby="verdict-title">
        <div className="flex items-start gap-3">
          <s.Icon className="mt-0.5 h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm break-words opacity-90">{v.product.name}</p>
            <p className="mt-1">
              <MaterialBadge
                category={category}
                registrationNumber={v.product.registrationNumber}
                materialType={v.materialAssessment?.materialType}
                onDark
              />
            </p>
            <h2 id="verdict-title" className="text-2xl leading-tight font-bold">
              {s.label}
            </h2>
          </div>
        </div>
        <Summary text={toResidentWording(v.summary)} />
      </section>
      <p className="px-1 text-xs text-muted">
        判定日 {formatDate(data.generatedAt)}・判定基準 第{version}版
      </p>
      {(category === "農薬以外の資材" || category === "指定保留資材") && (
        <p className="rounded-2xl border border-material-strong/30 bg-material-soft px-4 py-3 text-sm leading-relaxed text-material-strong">
          {NON_PESTICIDE_INTRO}
        </p>
      )}
      {category === "指定保留資材" && (
        <p className="rounded-2xl border border-line bg-stone-100 px-4 py-3 text-sm leading-relaxed">{PENDING_RESULT_NOTE}</p>
      )}
      {isStaleCriteria(data) && (
        <p role="status" className="rounded-2xl border border-line bg-stone-100 px-4 py-3 text-sm">
          この判定は以前の判定基準（第{version}版）で作られています。現在の基準（第{CRITERIA_VERSION}版）での再判定を順次行っています。
        </p>
      )}

      {/* ── ファーストビュー: 条件付きOKのリスク警告 ── */}
      {pesticideSide && v.verdict === "条件付き許可" && risks.length > 0 && (
        <section
          role="alert"
          aria-labelledby="risk-title"
          className="rounded-2xl border-2 border-danger bg-danger-soft px-5 py-3.5"
        >
          <h3 id="risk-title" className="flex items-center gap-2 text-base font-bold text-danger-strong">
            <AlertTriangle className="h-5 w-5" />
            この農薬のリスク
          </h3>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {risks.map(([label, a]) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-danger/30 bg-white py-1 pr-3 pl-1 text-sm font-bold text-stone-900"
              >
                <span
                  className={`rounded-full px-2 py-0.5 text-xs text-white ${a.level === "高" ? "bg-danger" : "bg-caution"}`}
                >
                  リスク{a.level}
                </span>
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-2.5 text-xs text-danger-strong">
            下の「必ず守ること」を守れない場合は使わないでください（詳細は「川・土への影響評価」）。
          </p>
        </section>
      )}

      {/* ── ファーストビュー: 必ず守ること ── */}
      {cautions.length > 0 && (
        <section
          className="rounded-2xl border-2 border-caution bg-caution-soft px-5 py-4"
          aria-labelledby="cautions-title"
        >
          <h3 id="cautions-title" className="flex items-center gap-2 text-lg font-bold text-caution-strong">
            <ShieldAlert className="h-5 w-5" />
            {cautionsHeading(v.verdict)}
          </h3>
          <ol className="mt-3 space-y-2.5">
            {cautions.map((c, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-snug text-stone-900">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-caution-strong text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span>{c}</span>
              </li>
            ))}
          </ol>
          {ok && (
            <p className="mt-3 text-xs text-caution-strong">
              {pesticideSide ? "製品ラベルの用法・用量を守り、ラベルに書かれていない作物には使わないでください。" : "製品ラベルの使い方・薄め方を守ってください。"}
            </p>
          )}
        </section>
      )}

      {/* ── おすすめの時期（使用OK・条件付きOKのみ。古いデータ・使用NGでは出ない） ── */}
      {ok && <SeasonStrip seasons={v.seasons} />}

      {/* ── 詳細（折りたたみ） ── */}
      <div className="space-y-2">
        {ok && (
          <Section title="この区画（150×150cm）での使い方" defaultOpen>
            <dl className="space-y-3 text-sm">
              {(
                [
                  ["対象作物・病害虫", v.usage.targetCropsAndPests],
                  ["希釈倍数", v.usage.dilution],
                  ["区画あたりの量", v.usage.amountForPlot],
                  ["使用時期", v.usage.timing],
                  ["使用回数", v.usage.maxApplications],
                  ["使用方法", v.usage.method],
                ] as const
              )
                .filter(([, t]) => t)
                .map(([k, raw]) => [k, toResidentWording(raw)] as const)
                .map(([k, t]) => (
                  <div key={k}>
                    <dt className="font-bold text-muted">{k}</dt>
                    <dd className="mt-0.5 leading-relaxed whitespace-pre-wrap">{t}</dd>
                  </div>
                ))}
            </dl>
            {v.usage.soilProtectionTips.length > 0 && (
              <SubList title="土壌を守るためのポイント" items={v.usage.soilProtectionTips.map(toResidentWording)} />
            )}
            {v.usage.spillPrevention.length > 0 && (
              <SubList title="区画外へのこぼれ・流出対策" items={v.usage.spillPrevention.map(toResidentWording)} />
            )}
          </Section>
        )}

        <Section title={pesticideSide ? "川・土への影響評価" : "判定の根拠（成分の公開状況と使い方）"} defaultOpen={!ok}>
          {pesticideSide ? <PesticideBasis v={v} /> : <MaterialBasis v={v} />}
        </Section>

        {v.reasons.length > 0 && (
          <Section title={v.verdict === "不可" ? "使用できない理由" : "判定理由"} defaultOpen={!ok}>
            <Bullets items={v.reasons.map(toResidentWording)} />
          </Section>
        )}

        {v.alternatives.length > 0 && (
          <Section title="土にやさしい代替案" defaultOpen={!ok}>
            <Bullets items={v.alternatives.map(toResidentWording)} />
          </Section>
        )}

        <Section title="製品情報と出典">
          <dl className="space-y-1.5 text-sm">
            <Row k="商品名" v={v.product.name} />
            <Row k="区分" v={`${badge.label}${badge.sub ? `（${badge.sub}）` : ""}`} />
            {(pesticideSide || v.product.registrationNumber || category === "防除をうたう未登録品") && (
              <Row
                k={pesticideSide || category === "防除をうたう未登録品" ? "登録番号" : "肥料の登録・届出番号"}
                v={v.product.registrationNumber || "なし（農薬登録なし）"}
              />
            )}
            <Row k="種類" v={v.product.pesticideType} />
            <Row k={pesticideSide ? "有効成分" : "成分"} v={v.product.activeIngredients.join("、")} />
            {v.product.registrant && <Row k={pesticideSide ? "登録者" : "メーカー"} v={v.product.registrant} />}
            <Row k="判定日" v={`${formatDate(data.generatedAt)}（判定基準 第${version}版）`} />
          </dl>
          <ul className="mt-4 space-y-1">
            {data.detail && (
              <li>
                <SourceLink href={data.detail.url} title="農林水産省 農薬登録情報（適用表）" />
              </li>
            )}
            {v.sources
              .filter((src) => src.url !== data.detail?.url)
              .map((src) => (
                <li key={src.url}>
                  <SourceLink href={src.url} title={src.title || src.url} />
                </li>
              ))}
          </ul>
        </Section>
      </div>
    </article>
  );
}

/** 要約はファーストビューを圧迫しないよう3行に省略し、省略されたときだけタップで全文 */
function Summary({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [clamped, setClamped] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (!open) setClamped(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open]);
  return (
    <div className="mt-3">
      <p ref={ref} className={`text-[15px] leading-relaxed opacity-95 ${open ? "" : "line-clamp-3"}`}>
        {text}
      </p>
      {(clamped || open) && (
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="mt-1 min-h-11 cursor-pointer text-sm font-bold underline underline-offset-2"
        >
          {open ? "閉じる" : "判定の要旨を全部読む"}
        </button>
      )}
    </div>
  );
}

function Section({ title, children, defaultOpen }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="border-t border-line px-5 py-4">{children}</div>
    </details>
  );
}

function SubList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-5">
      <h4 className="mb-1.5 text-sm font-bold text-primary">{title}</h4>
      <Bullets items={items} />
    </div>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-2">
      <dt className="text-muted">{k}</dt>
      <dd className="break-words">{v}</dd>
    </div>
  );
}

function SourceLink({ href, title }: { href: string; title: string }) {
  const safe = safeHref(href);
  if (!safe) return null;
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex min-h-11 items-start gap-1.5 py-2 text-sm break-all text-primary underline underline-offset-2"
    >
      <ExternalLink className="mt-0.5 h-4 w-4 shrink-0" />
      {title}
    </a>
  );
}
