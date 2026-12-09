import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
});
after(() => vite.close());
const { parsePgnGame, groupFullMoves } = await vite.ssrLoadModule('/src/utils/pgnParser.ts');

test('clocks follow mainline positions across gaps, other annotations and variations', () => {
  const game = parsePgnGame(`[TimeControl "60+2"]

1. e4 { [%eval 0.25] [%clk 0:00:59] } e5
(1... c5 { [%clk 0:00:30] })
2. Nf3 Nc6 { [%clk 0:00:55.5] }
3. Bb5 { [%clk 0:00:51] } a6 { [%clk 0:00:54] }
4. Ba4 { [%clk 0:00:50] } *`);
  assert.deepEqual(game.moves.map(m => m.clockSeconds), [59, undefined, undefined, 55.5, 51, 54, 50]);
  assert.deepEqual(game.moves.map(m => m.timeSpentSec), [1, undefined, undefined, undefined, undefined, 3.5, 3]);
});

test('a game without clock annotations has no inferred timings', () => {
  const game = parsePgnGame('1. e4 e5 2. Nf3 *');
  assert.equal(game.moves.length, 3);
  assert.ok(game.moves.every(m => m.clock === undefined && m.timeSpentSec === undefined));
});

test('setup positions use observed clocks for each side', () => {
  const game = parsePgnGame(`[SetUp "1"]
[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 18"]
[TimeControl "300+2"]

18... c5 { [%clk 0:02:10] } 19. Nf3 { [%clk 0:02:00] } d6 { [%clk 0:02:09] } *`);
  assert.deepEqual(game.moves.map(m => m.timeSpentSec), [undefined, undefined, 3]);
  assert.deepEqual(groupFullMoves(game.moves).map(row => [row.moveNumber, row.w?.san, row.b?.san]), [
    [18, undefined, 'c5'],
    [19, 'Nf3', 'd6'],
  ]);
});
