import defaultSource from "./defaultSource.js";
import normal from "./normal.js";
import {createLogNormalWindow} from "./logNormalWindow.js";

export default (function sourceRandomLogNormal(source) {
  var N = normal.source(source);

  function randomLogNormal() {
    // Conditional sampling on a finite positive window:
    // randomLogNormal(mu, sigma, min, max),
    // randomLogNormal(mu, sigma, {min, max}), or
    // randomLogNormal({mu, sigma, min, max}).
    if (arguments.length >= 4 && arguments[2] != null && arguments[3] != null) {
      return createLogNormalWindow(source, arguments[0], arguments[1], arguments[2], arguments[3]);
    }
    if (arguments.length === 3 && arguments[2] !== null && typeof arguments[2] === "object") {
      var bounds = arguments[2];
      return createLogNormalWindow(
        source,
        arguments[0],
        arguments[1],
        bounds.min != null ? bounds.min : bounds.lower,
        bounds.max != null ? bounds.max : bounds.upper
      );
    }
    if (arguments.length === 1 && arguments[0] !== null && typeof arguments[0] === "object") {
      var o = arguments[0];
      return createLogNormalWindow(
        source,
        o.mu != null ? o.mu : 0,
        o.sigma != null ? o.sigma : 1,
        o.min != null ? o.min : o.lower,
        o.max != null ? o.max : o.upper
      );
    }

    var randomNormal = N.apply(this, arguments);
    return function() {
      return Math.exp(randomNormal());
    };
  }

  randomLogNormal.source = sourceRandomLogNormal;

  return randomLogNormal;
})(defaultSource);
