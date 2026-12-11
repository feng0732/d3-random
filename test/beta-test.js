import assert from "node:assert";
import {it} from "vitest";
import {mean, range, variance} from "d3-array";
import {randomBeta, randomLcg} from "d3-random";
import {assertInDelta} from "./asserts.js";

function dmean(alpha, beta) {
  return alpha / (alpha + beta);
}

function dvariance(alpha, beta) {
  return (alpha * beta) / Math.pow(alpha + beta, 2) / (alpha + beta + 1);
}

it("randomBeta(alpha, beta) returns random numbers with a mean of alpha / (alpha + beta)", () => {
  const r = randomBeta.source(randomLcg(0.8275880644751501));
  assertInDelta(mean(range(10000).map(r(1, 1))), dmean(1, 1), 0.05);
  assertInDelta(mean(range(10000).map(r(1, 2))), dmean(1, 2), 0.05);
  assertInDelta(mean(range(10000).map(r(2, 1))), dmean(2, 1), 0.05);
  assertInDelta(mean(range(10000).map(r(3, 4))), dmean(3, 4), 0.05);
  assertInDelta(mean(range(10000).map(r(0.5, 0.5))), dmean(0.5, 0.5), 0.05);
  assertInDelta(mean(range(10000).map(r(2.7, 0.3))), dmean(2.7, 0.3), 0.05);
});

it("randomBeta(alpha, beta) returns random numbers with a variance of (alpha * beta) / (alpha + beta)^2 / (alpha + beta + 1)", () => {
  const r = randomBeta.source(randomLcg(0.8272345925494458));
  assertInDelta(variance(range(10000).map(r(1, 1))), dvariance(1, 1), 0.05);
  assertInDelta(variance(range(10000).map(r(1, 2))), dvariance(1, 2), 0.05);
  assertInDelta(variance(range(10000).map(r(2, 1))), dvariance(2, 1), 0.05);
  assertInDelta(variance(range(10000).map(r(3, 4))), dvariance(3, 4), 0.05);
  assertInDelta(variance(range(10000).map(r(0.5, 0.5))), dvariance(0.5, 0.5), 0.05);
  assertInDelta(variance(range(10000).map(r(2.7, 0.3))), dvariance(2.7, 0.3), 0.05);
});

// Very small, equal shape parameters should give a sample that is symmetric
// about one half rather than collapsed onto zero by floating-point underflow.
it("randomBeta(alpha, alpha) stays symmetric for extremely small alpha", () => {
  for (const alpha of [1e-3, 1e-4, 1e-5]) {
    const r = randomBeta.source(randomLcg(0.8275880644751501))(alpha, alpha);
    const values = range(40000).map(r);
    const above = values.filter((v) => v > 0.5).length / values.length;
    assertInDelta(above, 0.5, 0.02);
    assert(values.every((v) => v >= 0 && v <= 1), "samples must lie in [0, 1]");
  }
});

// Swapping the shape parameters should yield complementary samples.
it("randomBeta(beta, alpha) is complementary to randomBeta(alpha, beta) for extremely small shapes", () => {
  for (const [alpha, beta] of [[1e-4, 1e-5], [1e-5, 1e-4], [1e-3, 2e-4]]) {
    const forward = randomBeta.source(randomLcg(0.8275880644751501))(alpha, beta);
    const backward = randomBeta.source(randomLcg(0.8275880644751501))(beta, alpha);
    const xs = range(40000).map(forward);
    const ys = range(40000).map(backward);
    assertInDelta(mean(xs), dmean(alpha, beta), 0.01);
    assertInDelta(mean(xs), 1 - mean(ys), 0.01);
    assert(xs.concat(ys).every((v) => Number.isFinite(v) && v >= 0 && v <= 1), "samples must be finite and in [0, 1]");
  }
});
