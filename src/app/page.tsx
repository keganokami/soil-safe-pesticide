"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { entryCategoryOf } from "@/domain/display";
import { SITE_NAME } from "@/domain/site";
import { isIndexEntry, isSafeId, isVerdictFile, safeHref, type IndexEntry, type VerdictFile } from "@/domain/published";
import { Result } from "@/presentation/components/Result";
import { ErrorBoundary } from "@/presentation/components/ErrorBoundary";
import { VerdictChip } from "@/presentation/components/verdict-style";
import { MaterialBadge } from "@/presentation/components/MaterialBadge";
import { SeasonalPicks } from "@/presentation/components/SeasonalPicks";
import { RequestCard } from "@/presentation/components/RequestCard";
import { Skeleton } from "@/presentation/components/Skeleton";
import { ChevronLeft, ChevronRight, ExternalLink, Search, Sprout } from "@/presentation/components/icons";
import { HttpError, fetchJson } from "@/presentation/fetch-json";
import { FilterChips } from "@/presentation/components/FilterChips";
import {
  DEFAULT_LIST_STATE, SORT_KEYS, SORT_LABEL, facetCounts, hasFilter, isPlainList, listEntries, listStateToSearch, parseListState,
  QUERY_MAX, type ListState, type SortKey,
} from "@/presentation/listing";
import { findExactEntry } from "@/presentation/search";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
// 要望・感想アンケート（未設定ならリンクを出さない）
const FEEDBACK_URL = safeHref(process.env.NEXT_PUBLIC_FEEDBACK_FORM_URL ?? "");

const idFromUrl = () => {
  if (typeof window === "undefined") return null;
  const id = new URLSearchParams(window.location.search).get("id");
  return isSafeId(id) ? id : null; // 不正な id は無視して一覧を表示
};

export default function Home() {
  const [index, setIndex] = useState<IndexEntry[] | null>(null);
  const [list, setList] = useState<ListState>(DEFAULT_LIST_STATE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<VerdictFile | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [ready, setReady] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // 一覧の読み込み
  useEffect(() => {
    setError(null);
    fetchJson<unknown>(`${BASE}/data/index.json`)
      .then((d) => setIndex(Array.isArray(d) ? d.filter(isIndexEntry) : []))
      .catch((e) => setError(`判定データを読み込めませんでした（${e.message}）`));
  }, [reloadKey]);

  // URL(?id= と ?q=…&v=…&p=…&sort=…) と画面を同期（ブラウザの戻る/直リンク対応）
  useEffect(() => {
    const sync = () => {
      setSelectedId(idFromUrl());
      setList(parseListState(window.location.search));
    };
    sync();
    setReady(true);
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  // 詳細の読み込み
  useEffect(() => {
    if (!selectedId) {
      setSelected(null);
      return;
    }
    let alive = true;
    setLoadingDetail(true);
    setError(null);
    setNotFound(false);
    fetchJson<unknown>(`${BASE}/data/verdicts/${encodeURIComponent(selectedId)}.json`)
      .then((d) => {
        if (!alive) return;
        if (!isVerdictFile(d) || d.id !== selectedId) throw new Error("データ形式が不正です");
        setSelected(d);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof HttpError && e.status === 404) setNotFound(true);
        else setError(`判定結果を読み込めませんでした（${e.message}）`);
      })
      .finally(() => alive && setLoadingDetail(false));
    window.scrollTo({ top: 0 });
    return () => {
      alive = false;
    };
  }, [selectedId, reloadKey]);

  // 一覧の状態が変わったら URL に反映（履歴は増やさない。結果ページへ進んだあと「戻る」で同じ状態に戻れる）
  useEffect(() => {
    if (!ready || selectedId) return;
    const url = window.location.pathname + listStateToSearch(list);
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
  }, [ready, selectedId, list]);

  const navigate = useCallback(
    (id: string | null) => {
      // 一覧へ戻るときは、いまの検索・絞り込み・並べ替えを引き継ぐ
      const url = id ? `?id=${encodeURIComponent(id)}` : window.location.pathname + listStateToSearch(list);
      window.history.pushState(null, "", url);
      setSelectedId(id);
    },
    [list],
  );

  const query = list.q;
  const results = useMemo(() => (index ? listEntries(index, list) : []), [index, list]);
  const counts = useMemo(() => facetCounts(index ?? [], list), [index, list]);
  // 検索語だけにしたときの件数（0件の原因が絞り込みかどうかの判定）
  const searchOnlyCount = useMemo(() => (index ? listEntries(index, { ...list, verdicts: [], purposes: [] }).length : 0), [index, list]);
  const filtered = !isPlainList(list);

  const errorBox = error && (
    <div role="alert" className="rounded-2xl border border-danger/30 bg-danger-soft p-4 text-danger-strong">
      <p>{error}</p>
      <button
        onClick={() => setReloadKey((k) => k + 1)}
        className="mt-3 min-h-11 cursor-pointer rounded-xl bg-danger px-4 text-sm font-bold text-white"
      >
        再読み込み
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      {/* 上部バー（固定） */}
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          {selectedId ? (
            <button
              onClick={() => navigate(null)}
              className="-ml-2 flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-2 font-bold text-primary"
            >
              <ChevronLeft className="h-5 w-5" />
              一覧へ
            </button>
          ) : (
            <p className="flex items-center gap-2 font-bold text-primary-strong">
              <Sprout className="h-6 w-6 text-primary" />
              {SITE_NAME}
            </p>
          )}
          <Link
            href="/criteria/"
            className="ml-auto flex min-h-11 items-center rounded-xl px-2 text-sm font-bold text-primary underline-offset-2 hover:underline"
          >
            判定基準
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {!ready ? (
          <Skeleton />
        ) : selectedId ? (
          <>
            {errorBox}
            {notFound && (
              <div className="rounded-2xl border border-line bg-white p-5">
                <p>この判定結果は、まだ反映されていないか、掲載を終了しました。</p>
                <button
                  onClick={() => navigate(null)}
                  className="mt-3 min-h-11 cursor-pointer text-sm font-bold text-primary underline underline-offset-2"
                >
                  一覧へ戻る
                </button>
              </div>
            )}
            {loadingDetail && !selected && <Skeleton />}
            {selected && (
              <ErrorBoundary
                key={selected.id}
                fallback={<p className="rounded-2xl border border-line bg-white p-5">この判定結果は表示できませんでした。</p>}
              >
                <Result data={selected} />
              </ErrorBoundary>
            )}
          </>
        ) : (
          <>
            <p className="text-[15px] leading-relaxed text-muted">
              マンション共用スペースの
              <strong className="text-ink">150×150cmの区画</strong>
              で使う農薬・園芸資材（活力剤・肥料など）が、土の生き物を守り、こぼれても近くの川・植栽・住民に影響しないかを、農林水産省の登録情報・専門機関のデータ・メーカーの公表情報をもとに判定しています。
            </p>

            <label htmlFor="q" className="mt-6 mb-1.5 block text-sm font-bold">
              商品名や、虫・作物の名前で探す
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-muted" />
              <input
                id="q"
                type="search"
                enterKeyHint="search"
                value={query}
                onChange={(e) => setList((l) => ({ ...l, q: e.target.value }))}
                placeholder="例：ロハピ、トマト アブラムシ"
                autoComplete="off"
                maxLength={QUERY_MAX}
                className="h-13 w-full rounded-2xl border border-line bg-white pr-4 pl-11 text-base outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
              />
            </div>

            {index && index.length > 0 && (
              <p className="mt-1.5 text-xs text-muted">
                見つからないときは
                <a href="#request" className="ml-1 font-bold text-primary underline underline-offset-2">
                  判定をリクエスト
                </a>
              </p>
            )}

            {index && <FilterChips state={list} counts={counts} onChange={setList} />}

            {/* 入力が判定済みの商品名と同じなら、結果へ案内する */}
            {index && findExactEntry(index, query) && (
              <RequestCard query={query.trim()} exact={findExactEntry(index, query)} onOpen={navigate} />
            )}

            <div className="mt-4">{errorBox}</div>

            {/* 検索中・絞り込み中は出さない（主役は検索と判定） */}
            {index && !filtered && <SeasonalPicks index={index} onOpen={navigate} />}

            {!index && !error && <Skeleton list />}

            {index && results.length > 0 && (
              <>
                <div className="mt-8 mb-2 flex items-center justify-between gap-3">
                  <h2 className="text-base font-bold">
                    判定済みの商品
                    <span className="ml-1 font-normal text-muted">
                      （{filtered ? `全${index.length}件中${results.length}件` : `${results.length}件`}）
                    </span>
                  </h2>
                  <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
                    並べ替え
                    <select
                      value={list.sort}
                      onChange={(e) => setList((l) => ({ ...l, sort: e.target.value as SortKey }))}
                      className="min-h-11 cursor-pointer rounded-xl border border-line bg-white px-2 text-sm font-bold text-ink"
                    >
                      {SORT_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {SORT_LABEL[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <ul className="space-y-2">
                  {results.map((e) => (
                    <li key={e.id}>
                      <a
                        href={`?id=${encodeURIComponent(e.id)}`}
                        onClick={(ev) => {
                          ev.preventDefault();
                          navigate(e.id);
                        }}
                        className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 transition-colors duration-200 hover:border-primary/40 active:bg-ok-soft/40"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 font-bold break-words">{e.name}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            <MaterialBadge category={entryCategoryOf(e)} registrationNumber={e.registrationNumber} materialType={e.materialType} />
                            <span className="min-w-0 truncate text-xs text-muted">{e.pesticideType}</span>
                          </span>
                        </span>
                        <VerdictChip verdict={e.verdict} />
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* 判定済みの商品に無いとき、判定のリクエストへ案内する */}
            {index && results.length > 0 && !findExactEntry(index, query) && (
              <div id="request" className="scroll-mt-4"><RequestCard query={query.trim()} exact={null} onOpen={navigate} /></div>
            )}

            {index && index.length === 0 && (
              <>
                <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">
                  まだ判定済みの商品はありません。下のボタンからリクエストできます。
                </p>
                <RequestCard query="" exact={null} onOpen={navigate} />
              </>
            )}

            {index && index.length > 0 && results.length === 0 && (
              <>
                <p role="status" className="mt-6 rounded-2xl border border-dashed border-line px-4 py-5 text-center">
                  {query.trim() && searchOnlyCount === 0 ? (
                    <>
                      <span className="font-bold break-words">「{query.trim()}」</span>は判定済みの商品にありません
                    </>
                  ) : (
                    <span className="font-bold">この条件に合う判定済みの商品はありません</span>
                  )}
                  {hasFilter(list) && (
                    <button
                      type="button"
                      onClick={() => setList((l) => ({ ...l, verdicts: [], purposes: [] }))}
                      className="mx-auto mt-3 flex min-h-11 cursor-pointer items-center rounded-xl border border-primary px-4 text-sm font-bold text-primary"
                    >
                      条件をクリア
                    </button>
                  )}
                </p>
                <div id="request" className="scroll-mt-4"><RequestCard query={query.trim()} exact={null} onOpen={navigate} /></div>
              </>
            )}
          </>
        )}

        <footer className="mt-12 border-t border-line py-6 text-xs leading-relaxed text-muted">
          <p>
            登録情報の出典:{" "}
            <a className="underline" href="https://pesticide.maff.go.jp/" target="_blank" rel="noreferrer">
              農林水産省 農薬登録情報提供システム
            </a>
            。環境データはAIが公的機関・メーカー・専門データベースを調査して要約したものです。
          </p>
          <p className="mt-2">農薬以外の資材は、メーカーが公表している成分・使い方をAIが調べて要約したものです。</p>
          <p className="mt-2">
            本判定は参考情報です。判定のしかたは
            <Link href="/criteria/" className="underline">
              判定基準
            </Link>
            をご覧ください。使用前に必ず製品ラベルを確認し、農薬取締法に従ってください。
          </p>
          {FEEDBACK_URL && (
            <a
              href={FEEDBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-bold text-primary"
            >
              ご意見・ご要望をお聞かせください
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </footer>
      </main>
    </div>
  );
}
