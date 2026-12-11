import defaultSource from "./defaultSource.js";
import gamma, {sourceRandomLogGamma} from "./gamma.js";

// Below this shape parameter, gamma samples frequently underflow to zero in
// double precision. Dividing one such sample by another then collapses the
// beta ratio alpha / (alpha + beta) onto 0 or 1, which breaks the
// distribution’s symmetry. In that regime the ratio is computed in log space,
// where no underflow occurs.
const MIN_SHAPE = 0.01;

// 1 / (1 + exp(d)), evaluated without overflowing for large |d|.
function logistic(d) {
  if (d >= 0) {
    var e = Math.exp(-d);
    return e / (1 + e);
  }
  return 1 / (1 + Math.exp(d));
}

export default (function sourceRandomBeta(source) {
  var G = gamma.source(source),
      L = sourceRandomLogGamma(source);

  function randomBeta(alpha, beta) {
    // Preserve the legacy degenerate behavior when either shape is zero.
    if (alpha > 0 && beta > 0 && (alpha < MIN_SHAPE || beta < MIN_SHAPE)) {
      var lx = L(alpha),
          ly = L(beta);
      return function() {
        var d = ly() - lx();
        // Both gamma samples underflowed entirely (impossible for positive
        // shapes in practice); fall back to the symmetric midpoint.
        return d === d ? logistic(d) : 0.5;
      };
    }
    var X = G(alpha),
        Y = G(beta);
    return function() {
      var x = X();
      return x === 0 ? 0 : x / (x + Y());
    };
  }

  randomBeta.source = sourceRandomBeta;

  return randomBeta;
})(defaultSource);
