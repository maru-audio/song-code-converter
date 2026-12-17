import assert from "node:assert/strict"
import test from "node:test"
import { conversionMatrix, strudelToProgram, tidalToProgram } from "songcode/convert"

const report = { diagnostics: true }

test("Strudel accepts labeled layers, static backticks, rests and pitch spellings", () => {
  const source = [
    "// Tempo is given in cycles per second.",
    "setcps(.625)",
    '$keys: note(`<[c#4 eb4] [c-1 127]>`)',
    "  .fast(.5).slow(2)",
    '$kick: sound("bd*2, ~ [hh oh]/2")',
  ].join("\n")
  const { program, diagnostics } = strudelToProgram(source, report)
  assert.match(program, /tempo: 150,/)
  assert.ok(program.includes('track("keys 1", note("<[61 63] [0 127]>").fast(0.5).slow(2))'))
  assert.ok(program.includes('track("kick 2", drums("bd*2, ~ [hh oh]/2"))'))
  assert.deepEqual(diagnostics, [])
  assert.equal(strudelToProgram(source), program)
})

test("Strudel keeps stack branches and reports audio stubs with their source lines", () => {
  const source = [
    "/* Opening texture */",
    "stack(",
    '  s("bd:2 customKit hh").bank("CustomBank"),',
    '  note("g3").sound("triangle").room(0.4),',
    ")",
  ].join("\n")
  const { program, diagnostics } = strudelToProgram(source, report)
  assert.ok(program.includes('drums("bd ~ hh")'))
  assert.ok(program.includes('note("55")'))
  assert.deepEqual(diagnostics.map(({ code, line, source }) => [code, line, source]), [
    ["instrument-stub", 3, '.bank("CustomBank")'],
    ["sample-stub", 3, "bd:2"],
    ["sample-stub", 3, "customKit"],
    ["instrument-stub", 4, '.sound("triangle")'],
    ["effect-stub", 4, ".room(0.4)"],
  ])
})

test("Strudel reports interpolated templates, dynamic tempo and unsupported mini-notation", () => {
  const source = [
    "setcps(tempo)",
    '$lead: note(`c4 ${pitch}`)',
    '$kit: s("bd(3,8)")',
  ].join("\n")
  const { program, diagnostics } = strudelToProgram(source, report)
  assert.doesNotMatch(program, /\n  tempo:/)
  assert.deepEqual(diagnostics.map(({ code, line }) => [code, line]), [
    ["tempo-stub", 1], ["unsupported-source", 2], ["unsupported-pattern", 3],
  ])
})

test("TidalCycles accepts stack lists, multiline controls and both pitch bases", () => {
  const source = [
    "-- Numbers in note and midinote use different pitch bases.",
    "setcps 0.75",
    "d1 $",
    '  slow 2 $ fast 3 $ note "<-12 [0 7]>"',
    '    # sound "supersaw"',
    'd2 $ stack [midinote "0 ~ 127", sound "bd [hh cp]/2"]',
  ].join("\n")
  const { program, diagnostics } = tidalToProgram(source, report)
  assert.match(program, /tempo: 180,/)
  assert.ok(program.includes('track("d1 1", note("<48 [60 67]>").fast(3).slow(2))'))
  assert.ok(program.includes('track("d2 2", note("0 ~ 127"))'))
  assert.ok(program.includes('track("d2 3", drums("bd [hh cp]/2"))'))
  assert.deepEqual(diagnostics, [{ code: "instrument-stub", line: 4, source: '# sound "supersaw"' }])
  assert.equal(tidalToProgram(source), program)
})

test("TidalCycles uses the latest stream assignment, including unsupported replacements", () => {
  const source = 'd1 $ s "sd"\nd2 $ s "cp"\nd1 $ every 2 rev $ s "bd"'
  const { program, diagnostics } = tidalToProgram(source, report)
  assert.ok(program.includes('track("d2 1", drums("cp"))'))
  assert.ok(program.includes('track("d1 2", note("~"))'))
  assert.doesNotMatch(program, /drums\("sd"\)/)
  assert.deepEqual(diagnostics.map(({ code, line }) => [code, line]), [["unsupported-source", 3]])
})

test("the matrix describes both import routes and their sound limitations", () => {
  assert.deepEqual(Object.keys(conversionMatrix).sort(), ["songprogram", "strudel", "tidalcycles"])
  assert.deepEqual(conversionMatrix.songprogram, {})
  for (const language of ["strudel", "tidalcycles"]) {
    assert.equal(conversionMatrix[language].songprogram.miniNotation, "partial")
    assert.equal(conversionMatrix[language].songprogram.synths, "stub")
    assert.equal(conversionMatrix[language].songprogram.effects, "stub")
  }
})
