import React, { useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardArrow, BoardThemeId, MoveClassification } from '../types/chess';
import { ChessPieceSvg } from './ChessPieces';
import { ClassificationBadge } from './ClassificationBadge';

export interface BoardThemePalette {
  id: BoardThemeId;
  nameVi: string;
  nameEn: string;
  light: string;
  dark: string;
  highlightLight: string;
  highlightDark: string;
  selectedLight: string;
  selectedDark: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemePalette> = {
  classic: {
    id: 'classic',
    nameVi: 'Chess.com Xanh',
    nameEn: 'Chess.com Green',
    light: '#ebecd0',
    dark: '#739552',
    highlightLight: '#f5f682',
    highlightDark: '#b9ca43',
    selectedLight: '#f6f669',
    selectedDark: '#baca2b',
  },
  wood: {
    id: 'wood',
    nameVi: 'Gỗ cổ điển',
    nameEn: 'Tournament Wood',
    light: '#f0d9b5',
    dark: '#b58863',
    highlightLight: '#cdd26a',
    highlightDark: '#aaa23a',
    selectedLight: '#f5f682',
    selectedDark: '#b9ca43',
  },
  slate: {
    id: 'slate',
    nameVi: 'Xám hiện đại',
    nameEn: 'Dark Slate',
    light: '#dee3e6',
    dark: '#7c919e',
    highlightLight: '#d4e6a5',
    highlightDark: '#9bb865',
    selectedLight: '#f3e58d',
    selectedDark: '#c5b858',
  },
  ocean: {
    id: 'ocean',
    nameVi: 'Đại dương',
    nameEn: 'Icy Ocean',
    light: '#e3edf2',
    dark: '#5e88a6',
    highlightLight: '#b9e3ec',
    highlightDark: '#69b0c2',
    selectedLight: '#f3e58d',
    selectedDark: '#b6ae54',
  },
  emerald: {
    id: 'emerald',
    nameVi: 'Ngọc lục bảo',
    nameEn: 'Emerald Pro',
    light: '#e8efe9',
    dark: '#3b7a57',
    highlightLight: '#d9eb8a',
    highlightDark: '#7ca843',
    selectedLight: '#f5eb78',
    selectedDark: '#a5b832',
  },
  midnight: {
    id: 'midnight',
    nameVi: 'Tím huyền bí',
    nameEn: 'Midnight Purple',
    light: '#e6e4f0',
    dark: '#6c5b8e',
    highlightLight: '#d7c8f7',
    highlightDark: '#9a7fd4',
    selectedLight: '#f3e28a',
    selectedDark: '#b8a04b',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

interface ChessBoardProps {
  fen: string;
  orientation: 'w' | 'b';
  themeId: BoardThemeId;
  lastMove?: { from: string; to: string } | null;
  moveBadge?: { square: string; classification: MoveClassification } | null;
  highlightSquare?: string | null;
  arrows?: BoardArrow[];
  interactive?: boolean;
  showCoordinates?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean;
  onWheelStep?: (direction: 1 | -1) => void;
}

function squareToCoords(square: string, orientation: 'w' | 'b'): { x: number; y: number } {
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = RANKS.indexOf(square[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  themeId,
  lastMove,
  moveBadge,
  highlightSquare,
  arrows = [],
  interactive = true,
  showCoordinates = true,
  onMove,
  onWheelStep,
}) => {
  const theme = BOARD_THEMES[themeId] || BOARD_THEMES.classic;
  const boardRef = useRef<HTMLDivElement | null>(null);
  const lastWheelAtRef = useRef<number>(0);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    from: string;
    piece: { color: 'w' | 'b'; type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' };
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: 'w' | 'b';
  } | null>(null);

  // User right-click arrows and square highlights (Chess.com style)
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<Set<string>>(new Set());
  const rightClickOriginRef = useRef<string | null>(null);

  const chessState = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  // Reset transient selection whenever FEN changes
  React.useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setUserArrows([]);
    setUserHighlights(new Set());
  }, [fen]);

  const legalTargets = useMemo(() => {
    const source = dragState?.from || selectedSquare;
    if (!interactive || !source) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    try {
      const moves = chessState.moves({ square: source as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, Boolean(m.captured || m.flags.includes('e')));
      }
    } catch {
      // ignore
    }
    return map;
  }, [chessState, dragState?.from, selectedSquare, interactive]);

  // Find king square if in check
  const checkedKingSquare = useMemo(() => {
    if (!chessState.inCheck()) return null;
    const turn = chessState.turn();
    const board = chessState.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (sq && sq.type === 'k' && sq.color === turn) {
          return sq.square;
        }
      }
    }
    return null;
  }, [chessState]);

  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  const pointToSquare = (clientX: number, clientY: number): string | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return `${displayFiles[col]}${displayRanks[row]}`;
  };

  const attemptMove = (from: string, to: string) => {
    if (!interactive || !onMove || from === to) return false;
    const legal = chessState.moves({ square: from as Square, verbose: true });
    const matching = legal.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    if (matching.some((m) => m.promotion)) {
      const piece = chessState.get(from as Square);
      setPendingPromotion({ from, to, color: piece?.color || 'w' });
      return true;
    }

    const ok = onMove(from, to);
    if (ok) {
      setSelectedSquare(null);
    }
    return ok;
  };

  const handleSquarePointerDown = (e: React.PointerEvent, sq: string) => {
    // Right-click drawing
    if (e.button === 2) {
      rightClickOriginRef.current = sq;
      return;
    }
    if (e.button !== 0) return;

    // Clear right-click drawings on left click
    if (userArrows.length > 0 || userHighlights.size > 0) {
      setUserArrows([]);
      setUserHighlights(new Set());
    }

    if (!interactive) return;

    // If clicking a legal target of already selected piece, move immediately
    if (selectedSquare && legalTargets.has(sq)) {
      attemptMove(selectedSquare, sq);
      return;
    }

    const piece = chessState.get(sq as Square);
    if (piece && piece.color === chessState.turn()) {
      setSelectedSquare(sq);
      const rect = boardRef.current?.getBoundingClientRect();
      if (rect) {
        setDragState({
          from: sq,
          piece: { color: piece.color, type: piece.type },
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          moved: false,
        });
      }
    } else {
      setSelectedSquare(null);
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent) => {
    if (!dragState || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    setDragState((prev) =>
      prev
        ? {
            ...prev,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            moved: true,
          }
        : null
    );
  };

  const handleBoardPointerUp = (e: React.PointerEvent) => {
    // Right-click arrow/highlight end
    if (e.button === 2 && rightClickOriginRef.current) {
      const origin = rightClickOriginRef.current;
      rightClickOriginRef.current = null;
      const target = pointToSquare(e.clientX, e.clientY);
      if (!target) return;
      if (target === origin) {
        setUserHighlights((prev) => {
          const next = new Set(prev);
          if (next.has(target)) next.delete(target);
          else next.add(target);
          return next;
        });
      } else {
        setUserArrows((prev) => {
          const exists = prev.some((a) => a.from === origin && a.to === target);
          if (exists) return prev.filter((a) => !(a.from === origin && a.to === target));
          return [...prev, { from: origin, to: target, color: '#f59e0b', opacity: 0.85 }];
        });
      }
      return;
    }

    if (!dragState) return;
    const from = dragState.from;
    const wasDragged = dragState.moved;
    setDragState(null);

    if (wasDragged) {
      const target = pointToSquare(e.clientX, e.clientY);
      if (target && target !== from) {
        attemptMove(from, target);
      }
    }
  };

  const allArrows = [...arrows, ...userArrows];

  const handleWheel = (e: React.WheelEvent) => {
    if (!onWheelStep || Math.abs(e.deltaY) < 4) return;
    const now = performance.now();
    if (now - lastWheelAtRef.current < 85) return;
    lastWheelAtRef.current = now;
    onWheelStep(e.deltaY > 0 ? 1 : -1);
  };

  return (
    <div
      ref={boardRef}
      className="relative aspect-square w-full select-none rounded-none sm:rounded-[6px] overflow-hidden ring-1 ring-black/45 shadow-[0_12px_36px_rgba(0,0,0,0.45)] touch-none"
      onContextMenu={(e) => e.preventDefault()}
      onWheel={handleWheel}
      onPointerMove={handleBoardPointerMove}
      onPointerUp={handleBoardPointerUp}
      onPointerLeave={() => {
        if (dragState) setDragState(null);
      }}
    >
      {/* 8x8 Grid */}
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rowIdx) =>
          displayFiles.map((file, colIdx) => {
            const sq = `${file}${rank}` as Square;
            const isLight = (FILES.indexOf(file) + RANKS.indexOf(rank)) % 2 === 0;
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isSelected = selectedSquare === sq;
            const isUserHighlighted = userHighlights.has(sq);
            const isCheckedKing = checkedKingSquare === sq;
            const piece = chessState.get(sq);
            const isDraggingThis = dragState?.from === sq && dragState.moved;
            const isLegalTarget = legalTargets.has(sq);
            const isLegalCapture = legalTargets.get(sq) === true;

            let bgColor = isLight ? theme.light : theme.dark;
            if (isSelected) {
              bgColor = isLight ? theme.selectedLight : theme.selectedDark;
            } else if (isLastMove) {
              bgColor = isLight ? theme.highlightLight : theme.highlightDark;
            }

            const coordColor = isLight ? theme.dark : theme.light;
            const showBadgeHere = moveBadge?.square === sq;

            return (
              <div
                key={sq}
                onPointerDown={(e) => handleSquarePointerDown(e, sq)}
                className="relative w-full h-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: bgColor }}
              >
                {/* Right-click red highlight */}
                {isUserHighlighted && (
                  <div className="absolute inset-0 bg-[#eb5046]/70 pointer-events-none" />
                )}

                {/* King in check spotlight */}
                {isCheckedKing && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(235,52,46,0.95) 0%, rgba(220,38,38,0.65) 55%, rgba(220,38,38,0) 80%)',
                    }}
                  />
                )}

                {/* Hint source-piece pulsing ring (for Retry Move & Mistake Drills) */}
                {highlightSquare === sq && (
                  <div className="absolute inset-[4%] rounded-full border-[4px] border-[#f7c631] shadow-[0_0_12px_rgba(247,198,49,0.85)] animate-pulse pointer-events-none z-20" />
                )}

                {/* Rank coordinate on left column */}
                {showCoordinates && colIdx === 0 && (
                  <span
                    className="absolute top-[2px] left-[3px] text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {rank}
                  </span>
                )}

                {/* File coordinate on bottom row */}
                {showCoordinates && rowIdx === 7 && (
                  <span
                    className="absolute bottom-[2px] right-[3px] text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move indicator */}
                {isLegalTarget && !isLegalCapture && (
                  <span className="w-[30%] h-[30%] rounded-full bg-black/22 pointer-events-none z-10" />
                )}
                {isLegalTarget && isLegalCapture && (
                  <span className="absolute inset-[5%] rounded-full border-[5px] sm:border-[6px] border-black/22 pointer-events-none z-10" />
                )}

                {/* Chess Piece */}
                {piece && !isDraggingThis && (
                  <div className="w-[89%] h-[89%] z-10 pointer-events-none transition-transform duration-100 drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.34)]">
                    <ChessPieceSvg color={piece.color} type={piece.type} />
                  </div>
                )}

                {/* On-board Chess.com Move Classification Badge */}
                {showBadgeHere && moveBadge && (
                  <div
                    key={`${sq}-${moveBadge.classification}`}
                    className="absolute -top-[8%] -right-[8%] z-30 pointer-events-none animate-badge-pop"
                    style={{ width: '38%', height: '38%' }}
                  >
                    <ClassificationBadge classification={moveBadge.classification} size="board" className="w-full h-full" />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SVG Arrow Layer (Best Move + User Arrows) */}
      {allArrows.length > 0 && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        >
          {allArrows.map((arrow, idx) => {
            if (!arrow.from || !arrow.to || arrow.from === arrow.to) return null;
            const start = squareToCoords(arrow.from, orientation);
            const end = squareToCoords(arrow.to, orientation);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 0.1) return null;

            const ux = dx / dist;
            const uy = dy / dist;
            const headLen = 4.2;
            const headWidth = 3.2;
            const shaftWidth = 1.9;
            const startTrim = 2.6;
            const endTrim = 1.1;

            const sx = start.x + ux * startTrim;
            const sy = start.y + uy * startTrim;
            const tipX = end.x - ux * endTrim;
            const tipY = end.y - uy * endTrim;
            const baseX = tipX - ux * headLen;
            const baseY = tipY - uy * headLen;

            // Perpendicular vector
            const px = -uy;
            const py = ux;

            const points = [
              `${sx + px * (shaftWidth / 2)},${sy + py * (shaftWidth / 2)}`,
              `${baseX + px * (shaftWidth / 2)},${baseY + py * (shaftWidth / 2)}`,
              `${baseX + px * headWidth},${baseY + py * headWidth}`,
              `${tipX},${tipY}`,
              `${baseX - px * headWidth},${baseY - py * headWidth}`,
              `${baseX - px * (shaftWidth / 2)},${baseY - py * (shaftWidth / 2)}`,
              `${sx - px * (shaftWidth / 2)},${sy - py * (shaftWidth / 2)}`,
            ].join(' ');

            return (
              <g key={`${arrow.from}-${arrow.to}-${idx}`}>
                <polygon
                  points={points}
                  fill={arrow.color}
                  fillOpacity={arrow.opacity ?? 0.82}
                  stroke="rgba(0,0,0,0.22)"
                  strokeWidth="0.25"
                />
                {arrow.label && (() => {
                  const pillW = Math.max(7.6, arrow.label.length * 1.9 + 2.6);
                  return (
                    <g transform={`translate(${(sx + tipX) / 2}, ${(sy + tipY) / 2})`}>
                      <rect
                        x={-pillW / 2}
                        y="-2.4"
                        width={pillW}
                        height="4.8"
                        rx="1.3"
                        fill="#1c1a18"
                        fillOpacity="0.94"
                        stroke={arrow.color}
                        strokeWidth="0.45"
                      />
                      <text
                        x="0"
                        y="1.05"
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="2.65"
                        fontWeight="800"
                        fontFamily="JetBrains Mono, Inter, system-ui, sans-serif"
                      >
                        {arrow.label}
                      </text>
                    </g>
                  );
                })()}
              </g>
            );
          })}
        </svg>
      )}

      {/* Floating dragged piece */}
      {dragState && dragState.moved && (
        <div
          className="absolute pointer-events-none z-40"
          style={{
            width: '13.5%',
            height: '13.5%',
            left: dragState.x,
            top: dragState.y,
            transform: 'translate(-50%, -50%) scale(1.08)',
          }}
        >
          <ChessPieceSvg color={dragState.piece.color} type={dragState.piece.type} />
        </div>
      )}

      {/* Promotion Picker Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 bg-black/55 z-50 flex items-center justify-center">
          <div className="bg-[#262421] border border-[#4a4640] rounded-xl p-3 shadow-2xl flex items-center gap-2">
            {(['q', 'r', 'b', 'n'] as const).map((promo) => (
              <button
                key={promo}
                type="button"
                onClick={() => {
                  onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                  setPendingPromotion(null);
                  setSelectedSquare(null);
                }}
                className="w-14 h-14 rounded-lg bg-[#383531] hover:bg-[#81b64c]/30 border border-transparent hover:border-[#81b64c] p-1.5 transition"
              >
                <ChessPieceSvg color={pendingPromotion.color} type={promo} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
