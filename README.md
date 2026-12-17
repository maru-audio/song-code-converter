# Songcode

Songcode is a TypeScript utility for translating between live-coding music
languages so patterns and songs can move between tools.

## Conversion matrix

| From | To | Coverage |
| --- | --- | --- |
| Strudel | Song Program | Static subset |
| TidalCycles | Song Program | Static subset |

## Song Program

The first routes target Song Program. Each song is an executable TypeScript
program that can produce music as audio or MIDI. You can use functions, types,
and modules to write, reuse, and arrange musical ideas. [Explore Song Program](https://songprogram.com/).

## Usage

Songcode has no runtime dependencies and reads input as text without running it.

```ts
import { conversionMatrix, strudelToProgram, tidalToProgram } from "songcode/convert"

const source = `
setcps(0.5)
$kit: s("bd ~ [hh hh] cp")
$bass: note("c2 ~ eb2 g2").s("sawtooth").lpf(800)
`
const indexTs = strudelToProgram(source)
const { program, diagnostics } = strudelToProgram(source, { diagnostics: true })
const tidalIndexTs = tidalToProgram('d1 $ s "bd ~ sd ~"')
const capabilities = conversionMatrix.strudel.songprogram
```

Each converter returns the program as a string by default. Pass
`{ diagnostics: true }` to get the program and its diagnostics together.
All converters and the capability matrix are available from `songcode/convert`.
Importing one converter lets a bundler omit the other.

Save the program string as `index.ts` in a Song Program project. The
generated file uses `songprogram` and `maruaudio/symbolic-cycle`. Its tracks
carry MIDI notes and drum hits. Assign instruments and effects in Song Program
to give them a sound.

## MVP coverage

| Feature | TidalCycles → Song Program | Strudel → Song Program |
| --- | --- | --- |
| Layers | Top-level `dN $ …` and literal `stack [ … ]` | Literal `note`, `s`, `sound`, `stack(…)` and `$label:` layers |
| Notes | Numeric `note` offsets from MIDI 60 and absolute `midinote` | MIDI numbers and spelled pitches inside double quotes or static backticks |
| Rhythm | Rests, subdivisions, alternation, parallel lanes, and integer `*` and `/` mini-notation | Same subset |
| Timing | Literal `fast`, `slow` and `setcps` | Literal `.fast()`, `.slow()` and `setcps()` |
| Samples | Common drum names map to GM percussion. Unknown samples become rests. A numbered known sample keeps the GM hit and flags the variant. | Same mapping. Sample banks are marked for replacement. |
| Synthesis and effects | Supported pitch and rhythm remain editable. Instrument choices and recognized audio controls are emitted as stubs. | Same behavior |
| Other code | Unsupported expressions produce a silent track and a diagnostic. | Same behavior |

Diagnostics include a code, the source fragment and its one-based line number.
The generated program includes those diagnostics as comments so the stubs travel
with the file. A result with only rests or stubs needs at least one note before
the current Song Program player can play it. Timing uses four beats per cycle. If a TidalCycles
stream is assigned repeatedly, its last assignment is used. When there is no
supported tempo statement, Song Program supplies the tempo.

Use the exported `conversionMatrix` to inspect feature coverage for each
supported direction.

## Build and test

Use Node.js 20 or later.

```sh
npm ci
npm test
```

The build writes JavaScript and TypeScript declarations to `dist/`. The
[syntax tests](test/syntax.test.mjs) exercise the public `songcode/convert`
entry point with original fixtures for both languages. The patterns draw on the
syntax examples in the [365 Tidal Patterns collection](https://github.com/kindohm/365tidalpatterns)
and the [strudel-with-ai demo](https://github.com/movikim/strudel-with-ai#what-is-strudel).

## Attribution

The Strudel and TidalCycles names and any associated trademarks belong to their
respective owners. Songcode is an independent project with no affiliation with
or endorsement by either project.
