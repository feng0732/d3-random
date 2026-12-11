import defaultSource from "./defaultSource.js";
import {createLogNormalWindow} from "./logNormalWindow.js";

function isPositiveBounds(lo, hi) {
  lo = +lo;
  hi = +hi;
  return Number.isFinite(lo) && Number.isFinite(hi) && lo > 0 && hi > 0 && lo <= hi;
}

// Accepts the common calling conventions:
//   randomLogNormalConditional(mu, sigma, min, max)  (canonical)
//   randomLogNormalConditional(min, max)             (mu = 0, sigma = 1)
//   randomLogNormalConditional(min, max, mu, sigma)  (bounds first)
//   randomLogNormalConditional({mu, sigma, min, max})
function parseArguments(args) {
  if (args.length === 1 && args[0] !== null && typeof args[0] === "object") {
    var o = args[0];
    return {
      mu: o.mu != null ? o.mu : (o.logMean != null ? o.logMean : 0),
      sigma: o.sigma != null ? o.sigma
        : (o.logStandardDeviation != null ? o.logStandardDeviation : 1),
      min: o.min != null ? o.min
        : (o.lower != null ? o.lower : (o.lo != null ? o.lo : o.lowerBound)),
      max: o.max != null ? o.max
        : (o.upper != null ? o.upper : (o.hi != null ? o.hi : o.upperBound))
    };
  }

  if (args.length >= 4) {
    var a = args[0], b = args[1], c = args[2], d = args[3];
    // Canonical order (mu, sigma, min, max) takes precedence when its bound
    // pair is valid; otherwise try the bounds-first ordering.
    if (isPositiveBounds(c, d)) return {mu: a, sigma: b, min: c, max: d};
    if (isPositiveBounds(a, b)) return {mu: c, sigma: d, min: a, max: b};
    return {mu: a, sigma: b, min: c, max: d};
  }

  if (args.length === 3) {
    if (isPositiveBounds(args[0], args[1])) {
      return {min: args[0], max: args[1], mu: args[2], sigma: 1};
    }
    return {mu: args[0], sigma: args[1], min: args[2], max: undefined};
  }

  if (args.length === 2) {
    if (isPositiveBounds(args[0], args[1])) {
      return {mu: 0, sigma: 1, min: args[0], max: args[1]};
    }
    // A (mu, sigma) pair without bounds cannot define a conditional window;
    // let createLogNormalWindow report the missing/invalid bounds.
    return {mu: args[0], sigma: args[1], min: undefined, max: undefined};
  }

  return {mu: args[0], sigma: undefined, min: undefined, max: undefined};
}

export default (function sourceRandomLogNormalConditional(source) {
  function randomLogNormalConditional() {
    var spec = parseArguments(arguments);
    return createLogNormalWindow(source, spec.mu, spec.sigma, spec.min, spec.max);
  }

  randomLogNormalConditional.source = sourceRandomLogNormalConditional;

  return randomLogNormalConditional;
})(defaultSource);
