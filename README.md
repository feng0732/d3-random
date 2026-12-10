# d3-random

<a href="https://d3js.org"><img src="https://github.com/d3/d3/raw/main/docs/public/logo.svg" width="256" height="256"></a>

Generate random numbers from various distributions.

## Resources

- [Documentation](https://d3js.org/d3-random)
- [Examples](https://observablehq.com/@d3/-/collection/d3-random)
- [Releases](https://github.com/d3/d3-random/releases)
- [Getting help](https://d3js.org/community)

## Unbiased integer sampling

[#randomInt](#randomInt-source-bits) draws integers from a half-open interval
using rejection sampling over a power-of-two range, so every integer of the
interval is exactly equiprobable even when the underlying source only provides
a finite number of random bits per value. The source’s effective bit width is
declared via the optional *bits* argument of
[*randomInt*.source](#randomInt-source-bits); it defaults to 32, which is
correct for any source returning at least 32 equiprobable bits (including
[randomLcg](./src/lcg.js)). With a 32-bit source, a result consumes at most
four source values on average, regardless of the interval width.

