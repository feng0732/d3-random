import assert from "node:assert/strict";
import {it} from "vitest";
import {range} from "d3-array";
import {
  randomLcg,
  randomLogNormal,
  randomLogNormalConditional,
  randomLogNormalBounded,
  randomLogNormalTruncated,
  randomLogNormalRange,
  randomLogNormalWindow,
  randomTruncatedLogNormal
} from "d3-random";
import {normalCdf, normalTail, normalQuantile, conditionalNormalDeepTail} from "../src/normalQuantile.js";

const N = 4096;
const MIN_PROPORTION = 0.22; // 25% - 3 percentage points
const MAX_PROPORTION = 0.28; // 25% + 3 percentage points

// Theoretical quartile edges of the conditional log-normal distribution on
// [min, max], computed with tail-stable normal coordinates.
function quartileEdges(mu, sigma, min, max) {
  const a = (Math.log(min) - mu) / sigma;
  const b = (Math.log(max) - mu) / sigma;
  const edges = [min];
  for (let k = 1; k <= 3; ++k) {
    const f = k / 4;
    let z;
    if (a >= 0 && normalTail(a) === 0) {
      z = conditionalNormalDeepTail(f, a, b, 1);
    } else if (b <= 0 && normalTail(-a) === 0) {
      z = conditionalNormalDeepTail(f, a, b, -1);
    } else if (a >= 0) {
      z = -normalQuantile((1 - f) * normalTail(a) + f * normalTail(b));
    } else if (b <= 0) {
      z = normalQuantile(normalTail(-a) + f * (normalTail(-b) - normalTail(-a)));
    } else {
      z = normalQuantile(normalCdf(a) + f * (1 - normalTail(b) - normalCdf(a)));
    }
    edges.push(Math.exp(mu + sigma * z));
  }
  edges.push(max);
  return edges;
}

function countQuartiles(values, edges) {
  const counts = [0, 0, 0, 0];
  for (const v of values) {
    for (let k = 0; k < 4; ++k) {
      if (v >= edges[k] && (k === 3 ? v <= edges[k + 1] : v < edges[k + 1])) {
        counts[k]++;
        break;
      }
    }
  }
  return counts;
}

function assertConditionalGate(factory, seed, mu, sigma, min, max, style) {
  const lcg = randomLcg(seed);
  let sourceCalls = 0;
  const source = () => {
    sourceCalls++;
    return lcg();
  };
  const r = factory.source(source);

  let sample;
  if (style === "pair") sample = r(min, max);
  else if (style === "boundsFirst") sample = r(min, max, mu, sigma);
  else if (style === "object") sample = r({mu, sigma, min, max});
  else sample = r(mu, sigma, min, max);

  const values = range(N).map(() => sample());

  // All results stay inside the specified positive finite window.
  for (const v of values) {
    assert.ok(Number.isFinite(v), "sample is finite");
    assert.ok(v >= min && v <= max, `sample ${v} within [${min}, ${max}]`);
  }

  // Four equal-probability intervals each receive 25% +/- 3 percentage points.
  const edges = quartileEdges(mu, sigma, min, max);
  const counts = countQuartiles(values, edges);
  for (const c of counts) {
    const p = c / N;
    assert.ok(
      p >= MIN_PROPORTION && p <= MAX_PROPORTION,
      `quartile proportion ${p} (count ${c}) outside [${MIN_PROPORTION}, ${MAX_PROPORTION}]`
    );
  }

  // Fewer than 32 source draws per sample on average (the inverse-CDF
  // sampler uses exactly one uniform draw per sample).
  assert.ok(sourceCalls / N < 32, `average source draws ${sourceCalls / N}`);
  assert.equal(sourceCalls, N);

  // The same source sequence replays the identical sample sequence.
  const replay = factory.source(randomLcg(seed));
  const replaySample = style === "pair" ? replay(min, max)
    : style === "boundsFirst" ? replay(min, max, mu, sigma)
    : style === "object" ? replay({mu, sigma, min, max})
    : replay(mu, sigma, min, max);
  const replayed = range(N).map(() => replaySample());
  assert.deepEqual(replayed, values);

  return {counts, sourceCalls};
}

it("randomLogNormal(mu, sigma, min, max) conditions on a far-tail narrow window", () => {
  // z in [6, 7]: the unconditional log-normal hits this window with
  // probability ~3e-7, so ordinary sampling yields essentially no values.
  const min = Math.exp(6);
  const max = Math.exp(7);
  const {counts} = assertConditionalGate(randomLogNormal, 0.9575554996277458, 0, 1, min, max);
  assert.deepEqual(counts, [1037, 1050, 1015, 994]);
});

it("randomLogNormalConditional provides the conditional distribution directly", () => {
  const min = Math.exp(6);
  const max = Math.exp(7);
  assertConditionalGate(randomLogNormalConditional, 42, 0, 1, min, max);
});

it("exposes the conditional sampler under the conventional alias names", () => {
  const min = Math.exp(5.5);
  const max = Math.exp(6.2);
  assertConditionalGate(randomLogNormalBounded, 1, 0, 1, min, max);
  assertConditionalGate(randomLogNormalTruncated, 2, 0, 1, min, max);
  assertConditionalGate(randomLogNormalRange, 3, 0, 1, min, max);
  assertConditionalGate(randomLogNormalWindow, 4, 0, 1, min, max);
  assertConditionalGate(randomTruncatedLogNormal, 5, 0, 1, min, max);
});

it("accepts a {min, max} options object as the third argument of randomLogNormal", () => {
  const min = Math.exp(6);
  const max = Math.exp(7);
  const lcg = randomLcg(99);
  const r = randomLogNormal.source(lcg)(0, 1, {min, max});
  for (let i = 0; i < 512; ++i) {
    const v = r();
    assert.ok(v >= min && v <= max);
  }
});

it("accepts (min, max), (min, max, mu, sigma), and options-object calls", () => {
  const min = Math.exp(6);
  const max = Math.exp(7);
  assertConditionalGate(randomLogNormalConditional, 12345, 0, 1, min, max, "pair");
  assertConditionalGate(randomLogNormalConditional, 12346, 0, 1, min, max, "boundsFirst");
  assertConditionalGate(randomLogNormalConditional, 12347, 0, 1, min, max, "object");
});

it("works when the window is shifted by mu and scaled by sigma", () => {
  const mu = 42;
  const sigma = 2;
  const min = Math.exp(mu + sigma * 5);
  const max = Math.exp(mu + sigma * 6);
  assertConditionalGate(randomLogNormalConditional, 7, mu, sigma, min, max);
});

it("works for windows on the left tail and across the center", () => {
  assertConditionalGate(
    randomLogNormalConditional, 11, 0, 1, Math.exp(-9), Math.exp(-8)
  );
  assertConditionalGate(
    randomLogNormalConditional, 13, 0, 1, Math.exp(-2), Math.exp(3)
  );
});

it("works for windows beyond the double tail range via the log-space path", () => {
  assertConditionalGate(
    randomLogNormalConditional, 17, 0, 1, Math.exp(45), Math.exp(47)
  );
});

it("uses the default Math.random source when no source is injected", () => {
  const r = randomLogNormalConditional(0, 1, Math.exp(6), Math.exp(7));
  for (let i = 0; i < 256; ++i) {
    const v = r();
    assert.ok(v >= Math.exp(6) && v <= Math.exp(7));
  }
});

it("returns a constant for a degenerate window and validates bounds", () => {
  const r = randomLogNormalConditional.source(randomLcg(0.5))(0, 1, 123.456, 123.456);
  assert.equal(r(), 123.456);
  assert.equal(r(), 123.456);
  assert.throws(() => randomLogNormalConditional(0, 1, 0, 1), /positive finite/);
  assert.throws(() => randomLogNormalConditional(0, 1, -1, 2), /positive finite/);
  assert.throws(() => randomLogNormalConditional(0, 1, 2, 1), /min must be less/);
  assert.throws(() => randomLogNormalConditional(0, 1, Infinity, 2), /positive finite/);
});

it("keeps the unbounded randomLogNormal behavior and source replay intact", () => {
  const r1 = randomLogNormal.source(randomLcg(0.7369869597887295));
  const r2 = randomLogNormal.source(randomLcg(0.7369869597887295));
  const g1 = r1(0, 1);
  const g2 = r2(0, 1);
  const a = range(1000).map(() => g1());
  const b = range(1000).map(() => g2());
  assert.deepEqual(a, b);
  for (const v of a) assert.ok(v > 0 && Number.isFinite(v));
});
