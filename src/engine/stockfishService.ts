import { Chess } from 'chess.js';
import type { EngineLine, EvalScore } from '../types/chess';

export interface PositionEvalResult {
  fen: string;
  depth: number;
  bestMoveUci: string;
  lines: EngineLine[];
}

interface SearchRequest {
  fen: string;
  depth: number;
  multiPv: number;
  onUpdate?: (lines: EngineLine[], depth: number) => void;
  resolve: (result: PositionEvalResult) => void;
  reject: (err: Error) => void;
}

/**
 * Convert UCI PV moves to readable SAN notation starting from a given FEN
 */
export function uciPvToSan(fen: string, pvUci: string[], maxPlies = 10): string[] {
  const chess = new Chess(fen);
  const result: string[] = [];
  const limit = Math.min(pvUci.length, maxPlies);

  for (let i = 0; i < limit; i++) {
    const uci = pvUci[i];
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const moved = chess.move({ from, to, promotion });
      if (!moved) break;
      result.push(moved.san);
    } catch {
      break;
    }
  }

  return result;
}

/**
 * Detect terminal chess position (checkmate / draw) immediately without invoking Stockfish
 */
function checkTerminalPosition(fen: string): PositionEvalResult | null {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      // Side to move is checkmated
      const turn = chess.turn();
      const score: EvalScore =
        turn === 'w'
          ? { cp: -100000, mate: -0 } // White got mated
          : { cp: 100000, mate: 0 }; // Black got mated
      return {
        fen,
        depth: 0,
        bestMoveUci: '',
        lines: [{ multipv: 1, depth: 0, score, pvUci: [], pvSan: [] }],
      };
    }
    if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isDraw()) {
      return {
        fen,
        depth: 0,
        bestMoveUci: '',
        lines: [{ multipv: 1, depth: 0, score: { cp: 0 }, pvUci: [], pvSan: [] }],
      };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Clean, deterministic UCI wrapper around Stockfish 17.1 single-threaded WASM Web Worker.
 * Properly synchronizes with `isready`/`readyok` between searches so cancelled/aborted
 * searches never leak info lines into subsequent evaluations.
 */
export class StockfishClient {
  private worker: Worker | null = null;
  private initPromise: Promise<void> | null = null;
  private isInitialized = false;

  private activeSearch: SearchRequest | null = null;
  private activeLinesMap = new Map<number, EngineLine>();
  private activeTurn: 'w' | 'b' = 'w';
  private activeMaxDepth = 0;
  private lastMultiPv = 1;

  private readyResolvers: Array<() => void> = [];
  private initResolve: (() => void) | null = null;
  private initReject: ((err: Error) => void) | null = null;

  private searchQueueTail: Promise<void> = Promise.resolve();
  private searchToken = 0;

  private getWorkerUrl(): string {
    const base = import.meta.env.BASE_URL || '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    return `${normalizedBase}engine/stockfish.js`;
  }

  public async init(): Promise<void> {
    if (this.isInitialized && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<void>((resolve, reject) => {
      this.initResolve = resolve;
      this.initReject = reject;

      try {
        const worker = new Worker(this.getWorkerUrl());
        this.worker = worker;

        worker.onmessage = (event: MessageEvent) => {
          const line = typeof event.data === 'string' ? event.data.trim() : String(event.data || '').trim();
          if (line) this.handleLine(line);
        };

        worker.onerror = (err) => {
          const rawMsg = err?.message?.trim();
          const detail = rawMsg
            ? `Stockfish worker error: ${rawMsg}`
            : 'Không tải được engine Stockfish (vui lòng mở đúng link mới hoặc bấm F5 tải lại trang).';
          const error = new Error(detail);

          // Reset worker cleanly so pressing Re-analyze retries from scratch
          try {
            worker.terminate();
          } catch {
            // ignore
          }
          if (this.worker === worker) {
            this.worker = null;
          }
          this.isInitialized = false;
          this.initPromise = null;

          if (this.initReject) {
            const rej = this.initReject;
            this.initResolve = null;
            this.initReject = null;
            rej(error);
          }
          if (this.activeSearch) {
            const req = this.activeSearch;
            this.activeSearch = null;
            req.reject(error);
          }
        };

        worker.postMessage('uci');
      } catch (err) {
        this.initPromise = null;
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });

    return this.initPromise;
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private waitReady(): Promise<void> {
    return new Promise<void>((resolve) => {
      this.readyResolvers.push(resolve);
      this.send('isready');
    });
  }

  private handleLine(line: string) {
    if (line === 'uciok') {
      this.send('setoption name Hash value 32');
      this.send('setoption name MultiPV value 2');
      this.lastMultiPv = 2;
      this.send('isready');
      return;
    }

    if (line === 'readyok') {
      if (!this.isInitialized) {
        this.isInitialized = true;
        this.initResolve?.();
        this.initResolve = null;
        this.initReject = null;
      }
      const resolvers = this.readyResolvers.splice(0, this.readyResolvers.length);
      for (const r of resolvers) r();
      return;
    }

    if (!this.activeSearch) return;

    if (line.startsWith('info ') && line.includes(' pv ') && line.includes(' score ')) {
      this.parseInfoLine(line);
      return;
    }

    if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/);
      const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : '';
      const req = this.activeSearch;
      this.activeSearch = null;

      const sortedLines = [...this.activeLinesMap.values()].sort((a, b) => a.multipv - b.multipv);
      req.resolve({
        fen: req.fen,
        depth: this.activeMaxDepth,
        bestMoveUci: bestMoveUci || sortedLines[0]?.pvUci[0] || '',
        lines: sortedLines,
      });
    }
  }

  private parseInfoLine(line: string) {
    if (!this.activeSearch) return;
    // Skip upperbound / lowerbound partial aspiration lines if we already have exact score at same depth
    const isBound = line.includes(' upperbound') || line.includes(' lowerbound');

    const depthMatch = line.match(/\bdepth\s+(\d+)/);
    const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
    const scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
    const pvMatch = line.match(/\bpv\s+(.+)$/);

    if (!depthMatch || !scoreMatch || !pvMatch) return;

    const depth = Number(depthMatch[1]);
    const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
    const scoreType = scoreMatch[1];
    const rawVal = Number(scoreMatch[2]);

    const existing = this.activeLinesMap.get(multipv);
    if (isBound && existing && existing.depth >= depth) {
      return;
    }

    // Normalize score to WHITE's perspective (UCI reports from side-to-move)
    const sign = this.activeTurn === 'w' ? 1 : -1;
    let score: EvalScore;
    if (scoreType === 'mate') {
      const mateWhite = rawVal * sign;
      const cp = mateWhite > 0 ? 100000 - Math.abs(mateWhite) * 100 : -100000 + Math.abs(mateWhite) * 100;
      score = { cp, mate: mateWhite };
    } else {
      score = { cp: rawVal * sign };
    }

    const pvUci = pvMatch[1].trim().split(/\s+/);
    const pvSan = uciPvToSan(this.activeSearch.fen, pvUci, 8);

    this.activeLinesMap.set(multipv, {
      multipv,
      depth,
      score,
      pvUci,
      pvSan,
    });

    if (depth > this.activeMaxDepth) {
      this.activeMaxDepth = depth;
    }

    if (this.activeSearch.onUpdate) {
      const sorted = [...this.activeLinesMap.values()].sort((a, b) => a.multipv - b.multipv);
      this.activeSearch.onUpdate(sorted, this.activeMaxDepth);
    }
  }

  /**
   * Cancel any currently running search cleanly
   */
  public stopCurrent() {
    this.searchToken++;
    if (this.activeSearch) {
      const req = this.activeSearch;
      this.activeSearch = null;
      this.send('stop');
      req.reject(new Error('CANCELLED'));
    }
  }

  /**
   * Evaluate a single FEN cleanly to target depth & MultiPV.
   * Serializes access to the worker automatically.
   */
  public evaluatePosition(
    fen: string,
    options: {
      depth?: number;
      multiPv?: number;
      onUpdate?: (lines: EngineLine[], depth: number) => void;
      signal?: AbortSignal;
    } = {}
  ): Promise<PositionEvalResult> {
    const terminal = checkTerminalPosition(fen);
    if (terminal) {
      return Promise.resolve(terminal);
    }

    const depth = options.depth ?? 14;
    const multiPv = options.multiPv ?? 2;
    const myToken = ++this.searchToken;

    const run = async (): Promise<PositionEvalResult> => {
      if (options.signal?.aborted) {
        throw new Error('CANCELLED');
      }

      await this.init();

      // If another newer search superseded us while waiting in queue, abort cleanly
      if (myToken !== this.searchToken || options.signal?.aborted) {
        throw new Error('CANCELLED');
      }

      // Stop any lingering engine search and sync with readyok
      this.send('stop');
      await this.waitReady();

      if (myToken !== this.searchToken || options.signal?.aborted) {
        throw new Error('CANCELLED');
      }

      if (this.lastMultiPv !== multiPv) {
        this.send(`setoption name MultiPV value ${multiPv}`);
        this.lastMultiPv = multiPv;
        await this.waitReady();
      }

      if (myToken !== this.searchToken || options.signal?.aborted) {
        throw new Error('CANCELLED');
      }

      this.activeLinesMap.clear();
      this.activeMaxDepth = 0;
      this.activeTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';

      return new Promise<PositionEvalResult>((resolve, reject) => {
        const onAbort = () => {
          if (this.activeSearch && this.activeSearch.resolve === resolve) {
            this.activeSearch = null;
            this.send('stop');
            reject(new Error('CANCELLED'));
          }
        };

        if (options.signal) {
          options.signal.addEventListener('abort', onAbort, { once: true });
        }

        this.activeSearch = {
          fen,
          depth,
          multiPv,
          onUpdate: options.onUpdate,
          resolve: (res) => {
            options.signal?.removeEventListener('abort', onAbort);
            resolve(res);
          },
          reject: (err) => {
            options.signal?.removeEventListener('abort', onAbort);
            reject(err);
          },
        };

        this.send(`position fen ${fen}`);
        this.send(`go depth ${depth}`);
      });
    };

    // Chain onto queue tail so only one search runs on this worker at a time
    const prev = this.searchQueueTail;
    const resultPromise = prev.catch(() => {}).then(() => run());
    this.searchQueueTail = resultPromise.then(
      () => {},
      () => {}
    );
    return resultPromise;
  }

  public newGame() {
    if (this.isInitialized) {
      this.send('ucinewgame');
    }
  }

  public terminate() {
    this.stopCurrent();
    this.worker?.terminate();
    this.worker = null;
    this.isInitialized = false;
    this.initPromise = null;
  }
}

// Separate workers: one dedicated to full Game Review, one for live board/variation MultiPV analysis
export const reviewEngine = new StockfishClient();
export const liveEngine = new StockfishClient();

/**
 * Construct a null-move FEN (flipping side-to-move) to detect the opponent's
 * strongest immediate threat — just like Chess.com's "Show Threats" red arrow.
 * Returns null if the current side is in check (flipping turn would be illegal).
 */
export function buildThreatFen(fen: string): string | null {
  try {
    const chess = new Chess(fen);
    if (chess.inCheck() || chess.isGameOver()) return null;
    const parts = fen.split(' ');
    if (parts.length < 4) return null;
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-'; // clear en-passant square after null move
    const swapped = parts.join(' ');
    // Validate the swapped FEN loads cleanly and has legal moves
    const test = new Chess(swapped);
    if (test.moves().length === 0) return null;
    return swapped;
  } catch {
    return null;
  }
}

