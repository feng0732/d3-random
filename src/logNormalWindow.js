// Conditional log-normal sampling on a finite positive window [min, max].
//
// For X ~ LogNormal(mu, sigma), Y = log X ~ N(mu, sigma^2).  Conditioning on
// min <= X <= max is equivalent to conditioning Z = (Y - mu) / sigma on
// [a, b] with a = (log min - mu) / sigma and b = (log max - mu) / sigma.
// The conditional draw is obtained by inverse-CDF sampling of the truncated
// normal, which consumes exactly one uniform source value per sample and is
// therefore cheap even when [a, b] is a narrow window in the far tail (where
// rejection sampling from the unconditional log-normal would almost never
// accept).
//
// Tail-stable CDF/quantile helpers (see normalQuantile.js) keep the mapping
// well defined for extreme windows; if both endpoint tail probabilities have
// underflowed, a log-space continued-fraction inversion is used instead.

import {
  normalTail,
  normalCdf,
  normalQuantile,
  conditionalNormalDeepTail
} from "./normalQuantile.js";

function coerceBounds(min, max) {
  min = +min;
  max = +max;
  if (!Number.isFinite(min) || !(min > 0)) {
    throw new RangeError("randomLogNormal: min must be a positive finite number");
  }
  if (!Number.isFinite(max) || !(max > 0)) {
    throw new RangeError("randomLogNormal: max must be a positive finite number");
  }
  if (!(min <= max)) {
    throw new RangeError("randomLogNormal: min must be less than or equal to max");
  }
  return [min, max];
}

// Creates the conditional generator.  `source` is a uniform random source
// function in [0, 1), matching the d3-random source injection convention.
export function createLogNormalWindow(source, mu, sigma, min, max) {
  mu = mu == null ? 0 : +mu;
  sigma = sigma == null ? 1 : +sigma;
  var bounds = coerceBounds(min, max);
  min = bounds[0];
  max = bounds[1];

  // A zero log-standard-deviation makes the distribution a single point.
  if (sigma === 0) {
    var point = Math.exp(mu);
    if (point >= min && point <= max) {
      return function() {
        return point;
      };
    }
    throw new RangeError("randomLogNormal: zero-sigma log-normal lies outside the window");
  }

  // A degenerate window is a single point regardless of the distribution.
  if (min === max) {
    return function() {
      return min;
    };
  }

  // The sign of sigma does not change the distribution (Z is symmetric); use
  // its magnitude so that a < b always holds for min < max.
  var scale = Math.abs(sigma);
  var a = (Math.log(min) - mu) / scale;
  var b = (Math.log(max) - mu) / scale;

  // Precompute the endpoint probability coordinates and pick the numerically
  // stable interpolation branch.
  var mode;
  var tailA, tailB, leftA, leftB, cdfA, cdfB;

  if (a >= 0) {
    // Window in the right tail: Q(a) >= Q(b) > 0 (or underflowed).
    tailA = normalTail(a);
    tailB = normalTail(b);
    mode = tailA === 0 ? "deepRight" : "right";
  } else if (b <= 0) {
    // Window in the left tail: Phi(a) = Q(-a) <= Phi(b) = Q(-b).
    leftA = normalTail(-a);
    leftB = normalTail(-b);
    mode = leftA === 0 ? "deepLeft" : "left";
  } else {
    // Window straddles the mean: use the CDF directly.
    cdfA = normalCdf(a);
    cdfB = 1 - normalTail(b);
    mode = "center";
  }

  return function randomLogNormalWindow() {
    var u = source();
    var z;

    if (mode === "right") {
      // Q(Z) = (1 - u) Q(a) + u Q(b).
      var q = (1 - u) * tailA + u * tailB;
      z = -normalQuantile(q);
    } else if (mode === "left") {
      // Phi(Z) = Phi(a) + u (Phi(b) - Phi(a)).
      var p = leftA + u * (leftB - leftA);
      z = normalQuantile(p);
    } else if (mode === "center") {
      var pc = cdfA + u * (cdfB - cdfA);
      z = normalQuantile(pc);
    } else if (mode === "deepRight") {
      z = conditionalNormalDeepTail(u, a, b, 1);
    } else {
      z = conditionalNormalDeepTail(u, a, b, -1);
    }

    var x = Math.exp(mu + scale * z);

    // Guarantee the contractual range even if a quantile approximation lands a
    // hair beyond an endpoint (only endpoint-rounding cases are affected).
    if (!(x >= min)) x = min;
    else if (!(x <= max)) x = max;

    return x;
  };
}
