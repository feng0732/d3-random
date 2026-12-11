import defaultSource from "./defaultSource.js";
import normal from "./normal.js";

// Marsaglia–Tsang’s method; returns d * v, before the k < 1 boost.
function randomGammaCore(randomNormal, source, k) {
  var d = (k < 1 ? k + 1 : k) - 1 / 3,
      c = 1 / (3 * Math.sqrt(d));
  return function() {
    var x, v, u;
    do {
      do {
        x = randomNormal();
        v = 1 + c * x;
      } while (v <= 0);
      v *= v * v;
      u = 1 - source();
    } while (u >= 1 - 0.0331 * x * x * x * x && Math.log(u) >= 0.5 * x * x + d * (1 - v + Math.log(v)));
    return d * v;
  };
}

export default (function sourceRandomGamma(source) {
  var randomNormal = normal.source(source)();

  function randomGamma(k, theta) {
    if ((k = +k) < 0) throw new RangeError("invalid k");
    // degenerate distribution if k === 0
    if (k === 0) return () => 0;
    theta = theta == null ? 1 : +theta;
    // exponential distribution if k === 1
    if (k === 1) return () => -Math.log1p(-source()) * theta;

    var core = randomGammaCore(randomNormal, source, k);
    return k < 1
        ? () => core() * Math.pow(source(), 1 / k) * theta
        : () => core() * theta;
  }

  randomGamma.source = sourceRandomGamma;

  return randomGamma;
})(defaultSource);

// Returns the natural logarithm of a gamma sample instead of the sample
// itself. For very small k the sample usually underflows to zero, but ratios
// of gamma samples (as used by the beta distribution) remain well-defined in
// log space.
export function sourceRandomLogGamma(source) {
  var randomNormal = normal.source(source)();

  function randomLogGamma(k) {
    if ((k = +k) < 0) throw new RangeError("invalid k");
    if (k === 0) return () => -Infinity;
    if (k === 1) return () => Math.log(-Math.log1p(-source()));

    var core = randomGammaCore(randomNormal, source, k);
    return k < 1
        ? () => Math.log(core()) + Math.log(source()) / k
        : () => Math.log(core());
  }

  randomLogGamma.source = sourceRandomLogGamma;

  return randomLogGamma;
}
