import defaultSource from "./defaultSource.js";

// JavaScript numbers represent integers exactly only up to 2^53 - 1, so a
// single source value can never contribute more than 53 equiprobable bits.
const maxBits = 53;

export default (function sourceRandomInt(source, bits) {
  bits = bits === undefined ? 32 : +bits;
  if (!(bits >= 1) || bits !== Math.floor(bits) || bits > maxBits) {
    throw new RangeError("invalid bits");
  }

  function randomInt(min, max) {
    if (arguments.length < 2) max = min, min = 0;
    min = Math.floor(min);
    var n = Math.floor(max) - min;
    if (!(n > 0) || n === 1) return function() { return min; };

    // Smallest power of two covering [0, n): a uniform integer drawn from
    // [0, 2^k) and rejected whenever it falls in [n, 2^k) leaves every integer
    // of [0, n) exactly equiprobable, even when the source provides only a
    // finite number of equiprobable bits per value (e.g. 32).
    var k = 0,
        range = 1;
    while (range < n) range *= 2, ++k;

    // The k-bit candidate is assembled from whole source words of `bits`
    // bits, drawn most-significant first; the last word keeps only its most
    // significant topBits bits. Consuming words in this order means the final
    // source value supplies the least-significant bits, matching the drawing
    // order of a precision-independent unbounded sampler. All intermediate
    // values are exact integers below 2^53.
    var words = Math.ceil(k / bits),
        scale = 2 ** bits,
        topBits = k - (words - 1) * bits,
        topDivisor = 2 ** (bits - topBits);

    return function() {
      var x, i;
      do {
        x = 0;
        for (i = 1; i < words; ++i) {
          x = x * scale + Math.floor(source() * scale);
        }
        // Keep only the topBits most-significant bits of the final word.
        // Arithmetic rather than a bitwise shift: the latter truncates to
        // 32 bits, which breaks for sources wider than 32 bits.
        x = x * 2 ** topBits + Math.floor(Math.floor(source() * scale) / topDivisor);
      } while (x >= n);
      return x + min;
    };
  }

  randomInt.source = sourceRandomInt;

  return randomInt;
})(defaultSource);
