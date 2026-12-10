import assert from "node:assert";
import {it} from "vitest";
import {extent, mean, range} from "d3-array";
import {randomInt, randomLcg} from "d3-random";
import {assertInDelta} from "./asserts.js";

it("randomInt(max) returns random integers with a mean of (max - 1) / 2", () => {
  const r = randomInt.source(randomLcg(0.7350864698209636));
  assertInDelta(mean(range(10000).map(r(3))), 1.0, 0.05);
  assertInDelta(mean(range(10000).map(r(21))), 10.0, 0.5);
});

it("randomInt(max) returns random integers in the range [0, max - 1]", () => {
  const r = randomInt.source(randomLcg(0.17809137433591848));
  assert.deepStrictEqual(extent(range(10000).map(r(3))), [0, 2]);
  assert.deepStrictEqual(extent(range(10000).map(r(21))), [0, 20]);
});

it("randomInt(min, max) returns random integers with a mean of (min + max - 1) / 2", () => {
  const r = randomInt.source(randomLcg(0.46394764422984647));
  assertInDelta(mean(range(10000).map(r(10, 43))), 26, 0.5);
});

it("randomInt(min, max) returns random integers in the range [min, max - 1]", () => {
  const r = randomInt.source(randomLcg(0.9598431138570096));
  assert.deepStrictEqual(extent(range(10000).map(r(10, 42))), [10, 41]);
});

it("randomInt is unbiased for ranges wider than the source precision", () => {
  // A 32-bit source has only 2^32 equiprobable values; ranges above that used
  // to collapse onto a subset of labels (odd labels vanished above 2^32).
  const r = randomInt.source(randomLcg(0.42), 32);
  for (const n of [2 ** 32 + 1, 2 ** 33, 2 ** 33 - 7, 2 ** 53 - 19]) {
    const sample = r(0, n);
    const bins = [0, 0];
    for (let i = 0; i < 20000; ++i) bins[sample() & 1]++;
    assert(bins[0] > 1000 && bins[1] > 1000, `n=${n} lost a parity class: ${bins}`);
  }
});

it("randomInt makes every label exactly equiprobable", () => {
  // Exhaustively enumerate every possible word tuple for small sources.
  for (const bits of [1, 2, 3, 5]) {
    for (let n = 2; n <= bits * 2 + 7; ++n) {
      const k = Math.ceil(Math.log2(n));
      const words = Math.ceil(k / bits);
      const topBits = k - (words - 1) * bits;
      const weights = new Map();
      const total = 2 ** (bits * words);
      const mask = 2 ** bits - 1;
      for (let s = 0; s < total; ++s) {
        let x = 0;
        for (let w = 0; w < words - 1; ++w) {
          x = x * 2 ** bits + ((s >>> (w * bits)) & mask);
        }
        const last = (s >>> ((words - 1) * bits)) & mask;
        x = x * 2 ** topBits + Math.floor(last / 2 ** (bits - topBits));
        if (x < n) weights.set(x, (weights.get(x) || 0) + 1);
        else assert(x < 2 ** k);
      }
      const counts = [...weights.values()];
      assert.strictEqual(weights.size, n, `bits=${bits} n=${n} label coverage`);
      assert(counts.every(c => c === counts[0]), `bits=${bits} n=${n} uniform weights`);
    }
  }
});

it("randomInt.source accepts the source's effective bit width", () => {
  for (const bits of [1, 4, 8, 16, 32, 53]) {
    const r = randomInt.source(randomLcg(0.7350864698209636 + bits), bits);
    assertInDelta(mean(range(20000).map(r(21))), 10, 0.25);
    const labels = new Set(range(20000).map(r(7)));
    assert.strictEqual(labels.size, 7);
  }
  assert.throws(() => randomInt.source(randomLcg(1), 0), RangeError);
  assert.throws(() => randomInt.source(randomLcg(1), -1), RangeError);
  assert.throws(() => randomInt.source(randomLcg(1), 1.5), RangeError);
  assert.throws(() => randomInt.source(randomLcg(1), 54), RangeError);
});

it("randomInt.source defaults to a 32-bit source", () => {
  // The default must match an explicitly declared 32-bit source.
  const seed = 0.123456;
  const a = randomInt.source(randomLcg(seed))(0, 2 ** 33 - 1);
  const b = randomInt.source(randomLcg(seed), 32)(0, 2 ** 33 - 1);
  assert.deepStrictEqual(range(100).map(a), range(100).map(b));
});

it("randomInt replays identically for the same source sequence", () => {
  const queue = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
  const make = () => {
    const q = queue.slice();
    return () => q.shift();
  };
  const n = 2 ** 53 - 10;
  const a = range(4).map(randomInt.source(make(), 32)(10, n));
  const b = range(4).map(randomInt.source(make(), 32)(10, n));
  assert.deepStrictEqual(a, b);
  assert(a.every(Number.isSafeInteger));
});

it("randomInt redraws rejected candidates and stays within bounds", () => {
  // n=3, k=2: a 32-bit word whose top two bits are 3 is rejected, then redrawn.
  const q = [0.9, 0.3];
  const v = randomInt.source(() => q.shift(), 32)(0, 3)();
  assert.strictEqual(v, 1);
  assert.strictEqual(q.length, 0);
  // Multi-word rejection with a one-bit source.
  const q2 = [1, 1, 1, 0, 1, 0]; // 7 rejected, redraw yields 2
  assert.strictEqual(randomInt.source(() => q2.shift(), 1)(100, 105)(), 104);
  assert.strictEqual(q2.length, 0);
  // Bounds hold over a long run on awkward ranges.
  const r = randomInt.source(randomLcg(0.5772), 32);
  for (const n of [3, 21, 2 ** 32 + 1, 2 ** 53 - 19]) {
    const sample = r(-1000, n - 1000);
    for (let i = 0; i < 5000; ++i) {
      const x = sample();
      assert(x >= -1000 && x < n - 1000 && Number.isSafeInteger(x));
    }
  }
});

it("randomInt consumes at most four 32-bit source values per result on average", () => {
  // Worst case is just above a power of two (n = 2^32 + 1): two words per
  // trial, each trial accepted with probability n / 2^33 ~ 1/2.
  for (const n of [3, 21, 1000, 2 ** 16, 2 ** 31, 2 ** 32 + 1, 2 ** 33 - 7, 2 ** 53 - 19]) {
    let calls = 0;
    const lcg = randomLcg(0.9598431138570096);
    const sample = randomInt.source(() => (++calls, lcg()), 32)(0, n);
    const N = 5000;
    for (let i = 0; i < N; ++i) sample();
    assert(calls / N <= 4, `n=${n} consumed ${calls / N} draws per result`);
  }
});

it("randomInt handles degenerate ranges without drawing", () => {
  const noDraw = () => { throw new Error("source must not be called"); };
  assert.strictEqual(randomInt.source(noDraw, 32)(5, 5)(), 5);
  assert.strictEqual(randomInt.source(noDraw, 32)(5, 6)(), 5);
});

it("randomInt keeps exact integer arithmetic up to 2^53", () => {
  // The largest 53-bit word must map exactly to 2^53 - 1.
  assert.strictEqual(randomInt.source(() => 1 - 2 ** -53, 53)(0, 2 ** 53)(), 2 ** 53 - 1);
  // A rejected full-width word followed by a small word stays exact.
  let calls = 0;
  const src = () => (++calls, calls === 1 ? 1 - 2 ** -53 : 2 ** -53);
  assert.strictEqual(randomInt.source(src, 53)(0, 2 ** 53 - 19)(), 1);
});
