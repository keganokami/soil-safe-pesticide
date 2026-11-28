// アプリケーション層のテスト用の、メモリ上のポート実装
import type {
  AgentRequest, AgentRunner, Clock, Logger, RegistrationRepository, RequestSource, VerdictStore,
} from "../src/application/ports";
import type { GenerateDeps } from "../src/application/generate-verdicts";
import { GATE_SYSTEM } from "../src/application/research/relevance-gate";
import type { IndexEntry } from "../src/domain/published";
import type { Candidate, PesticideDetail } from "../src/domain/registration";
import type { ProductLine, RequestInfo } from "../src/domain/request";

export const NOW = new Date("2026-06-01T00:00:00.000Z");

export function fakeStore(initial: Record<string, unknown> = {}) {
  const files = new Map<string, unknown>(Object.entries(initial));
  const corrupt = new Set<string>();
  let index: IndexEntry[] = [];
  const store: VerdictStore = {
    async ids() {
      return [...files.keys()];
    },
    async read(id) {
      if (corrupt.has(id)) throw new SyntaxError("Unexpected token");
      return files.has(id) ? files.get(id) : null;
    },
    async write(id, data) {
      files.set(id, structuredClone(data));
      corrupt.delete(id);
    },
    async remove(id) {
      files.delete(id);
    },
    async writeIndex(entries) {
      index = entries;
    },
  };
  return { store, files, corrupt, getIndex: () => index };
}

export function fakeAgent(handlers: { verdict: (req: AgentRequest) => unknown; gate?: unknown }) {
  const calls: { kind: "gate" | "verdict"; req: AgentRequest }[] = [];
  const agent: AgentRunner = {
    async run(req) {
      const kind = req.system === GATE_SYSTEM ? "gate" : "verdict";
      calls.push({ kind, req });
      return kind === "gate" ? (handlers.gate ?? { category: "農薬", officialName: "", reason: "" }) : handlers.verdict(req);
    },
  };
  return { agent, calls };
}

export function fakeRegistrations(opts: { candidates?: Candidate[]; details?: Record<string, PesticideDetail> }): RegistrationRepository {
  return {
    async search() {
      return opts.candidates ?? [];
    },
    async getDetail(no) {
      const d = opts.details?.[no];
      if (!d) throw new Error(`no detail ${no}`);
      return d;
    },
  };
}

export function fakeRequests(opts: { products?: ProductLine[]; requests?: RequestInfo[] }): RequestSource {
  return {
    async products() {
      return opts.products ?? [];
    },
    async requests() {
      return opts.requests ?? [];
    },
    async request(issue) {
      return (opts.requests ?? []).find((r) => r.issue === issue) ?? null;
    },
    async save() {},
  };
}

export function fakeLogger(): Logger & { lines: string[] } {
  const lines: string[] = [];
  return { lines, report: (l) => void lines.push(l), progress: () => {} };
}

export const fixedClock: Clock = { now: () => NOW };

export function makeDeps(parts: Partial<GenerateDeps> & Pick<GenerateDeps, "agent" | "store">): GenerateDeps {
  return {
    registrations: fakeRegistrations({}),
    requests: fakeRequests({}),
    clock: fixedClock,
    log: fakeLogger(),
    sha1Hex: () => "0123456789abcdef",
    ...parts,
  };
}
