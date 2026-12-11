// Standard normal distribution helpers.
//
// The bounded log-normal sampler maps its window through the normal CDF and
// its inverse.  The CDF tail is evaluated with a Chebyshev rational
// approximation to erf (the same double-precision coefficients used by
// Cephes), but the complementary tail is kept as the small `res` term instead
// of going through `1 - erf(x)`, so probabilities in the far tail (where
// `Phi(x)` rounds to one) remain representable.

var SQRT1_2 = 1 / Math.SQRT2;
var LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);

// Chebyshev coefficients for the erf rational approximation.
var ERF_COF = [
  -1.3026537197817094, 0.6419697923564902, 1.9476473204185836e-2,
  -9.561514786808631e-3, -9.46595344482036e-4, 3.66839497852761e-4,
  4.2523324806907e-5, -2.0278578112534e-5, -1.624290004647e-6,
  1.303655835580e-6, 1.5626441722e-8, -8.5238095915e-8,
  6.529054439e-9, 5.059343495e-9, -9.91364156e-10,
  -2.27365122e-10, 9.6467911e-11, 2.394038e-12,
  -6.886027e-12, 8.94487e-13, 3.13092e-13,
  -1.12708e-13, 3.81e-16, 7.106e-15,
  -1.523e-15, -9.4e-17, 1.21e-16,
  -2.8e-17
];

// Returns erfc(x) for x >= 0 as the direct tail term (no cancellation).
function erfcPositive(x) {
  var cof = ERF_COF;
  var j = cof.length - 1;
  var t = 2 / (2 + x);
  var ty = 4 * t - 2;
  var d = 0;
  var dd = 0;
  var tmp;
  for (; j > 0; --j) {
    tmp = d;
    d = ty * d - dd + cof[j];
    dd = tmp;
  }
  return t * Math.exp(-x * x + 0.5 * (cof[0] + ty * d) - dd);
}

// Complementary error function erfc(x).
export function erfc(x) {
  if (x < 0) return 2 - erfcPositive(-x);
  return erfcPositive(x);
}

// Standard normal survival function Q(x) = 1 - Phi(x) for x >= 0, evaluated
// from the stable tail term.  Returns 0 once the tail is below the double
// precision range (around x > 38).
export function normalTail(x) {
  return 0.5 * erfcPositive(x * SQRT1_2);
}

// Standard normal CDF Phi(x).
export function normalCdf(x) {
  if (x < 0) return normalTail(-x);
  return 1 - normalTail(x);
}

// Acklam's rational approximation to the standard normal quantile Phi^-1(p).
// Accurate to roughly 1e-9 over the whole open interval; the two tail
// branches work directly with log(p) / log(1-p) so extreme probabilities do
// not suffer from cancellation.
var QUANT_A = [
  -3.969683028665376e+01, 2.209460984245205e+02,
  -2.759285104469687e+02, 1.383577518672690e+02,
  -3.066479806614716e+01, 2.506628277459239e+00
];
var QUANT_B = [
  -5.447609879822406e+01, 1.615858368580409e+02,
  -1.556989798598866e+02, 6.680131188771972e+01,
  -1.328068155288572e+01
];
var QUANT_C = [
  -7.784894002430293e-03, -3.223964580411365e-01,
  -2.400758277161838e+00, -2.549732539343734e+00,
  4.374664141464968e+00, 2.938163982698783e+00
];
var QUANT_D = [
  7.784695709041462e-03, 3.224671290700398e-01,
  2.445134137142996e+00, 3.754408661907416e+00
];
var QUANT_PLOW = 0.02425;
var QUANT_PHIGH = 1 - QUANT_PLOW;

// Evaluate c[0]*x^(n-1) + ... + c[n-1] with Horner's rule.
function horner(x, c) {
  var v = c[0];
  for (var i = 1; i < c.length; ++i) v = v * x + c[i];
  return v;
}

export function normalQuantile(p) {
  var q, r;
  if (p <= 0) return -38.6;
  if (p >= 1) return 38.6;

  if (p < QUANT_PLOW) {
    q = Math.sqrt(-2 * Math.log(p));
    return horner(q, QUANT_C) / (horner(q, QUANT_D) * q + 1);
  }

  if (p <= QUANT_PHIGH) {
    q = p - 0.5;
    r = q * q;
    return horner(r, QUANT_A) * q / (horner(r, QUANT_B) * r + 1);
  }

  q = Math.sqrt(-2 * Math.log(1 - p));
  return -horner(q, QUANT_C) / (horner(q, QUANT_D) * q + 1);
}

// Logarithm of the normal survival function Q(z) for z >= 1.  Uses the Laplace
// continued fraction for the Mills ratio, which stays accurate long after
// Q(z) itself underflows to zero in double precision.
export function logNormalTail(z) {
  var D = z;
  var k;
  for (k = 120; k >= 1; --k) {
    D = z + k / D;
  }
  var logMills = -Math.log(D); // Mills ratio M(z) = 1 / D_0
  return -LOG_SQRT_2PI - 0.5 * z * z + logMills;
}

// Invert logNormalTail: find z in [lo, hi] with log Q(z) = target.
export function tailQuantileFromLog(target, lo, hi) {
  var mid;
  for (var i = 0; i < 48; ++i) {
    mid = (lo + hi) * 0.5;
    if (logNormalTail(mid) > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

// logaddexp(a, b) = log(exp(a) + exp(b)).
function logAdd(a, b) {
  if (a < b) {
    var t = a;
    a = b;
    b = t;
  }
  return a + Math.log1p(Math.exp(b - a));
}

// Stable inverse-CDF draw of Z conditioned on a <= Z <= b, where the interval
// lies in a single far tail whose linear tail probabilities have underflowed.
// Consumes exactly one uniform source value u in [0, 1).
export function conditionalNormalDeepTail(u, a, b, side) {
  var loZ, hiZ, lA, lB, target, z;
  if (side > 0) {
    // Right tail: 0 <= a < b; Q decreases from Q(a) to Q(b).
    loZ = a;
    hiZ = b;
    lA = logNormalTail(a);
    lB = logNormalTail(b);
  } else {
    // Left tail: a < b <= 0; reflect to positive distances A = -a >= B = -b.
    loZ = -b;
    hiZ = -a;
    lA = logNormalTail(-b); // Q(-b) at the inner endpoint (larger tail)
    lB = logNormalTail(-a); // Q(-a) at the outer endpoint (smaller tail)
  }

  // Q(z) = (1 - u) Q(loZ) + u Q(hiZ), in log space.
  target = logAdd(
    Math.log(1 - u) + lA,
    Math.log(u) + lB
  );
  z = tailQuantileFromLog(target, loZ, hiZ);
  return side > 0 ? z : -z;
}
