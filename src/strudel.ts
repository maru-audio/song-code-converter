import { createConverter, numericLiteral, timingCall, type DiagnosticCode, type Pattern, type Report } from "./program.js"

const strudelLiteral = String.raw`(?:"([^"\\]*)"|` + "`([^`\\\\]*)`)"
const strudelLeaf = new RegExp(String.raw`^(note|s|sound)\s*\(\s*` + strudelLiteral + String.raw`\s*\)`)
const strudelMethod = /^\.\s*([a-zA-Z_]\w*)\s*\(\s*([^()]*)\)/

function strudelPitch(token: string): number | undefined {
  if (/^\d+$/.test(token)) return Number(token)
  const match = /^([a-g])([#b]*)(-?\d)?$/i.exec(token)
  if (!match) return undefined
  const [, letter, accidentals, octave] = match
  const pitchClass = [9, 11, 0, 2, 4, 5, 7][letter.toLowerCase().charCodeAt(0) - 97]
  return 12 * (Number(octave ?? 3) + 1) + pitchClass
    + [...accidentals].reduce((sum, accidental) => sum + (accidental === "#" ? 1 : -1), 0)
}

function parseLeaf(text: string, report: Report): Pattern | undefined {
  const match = strudelLeaf.exec(text)
  if (!match || match[3]?.includes("${")) return undefined
  const pitchToMidi = match[1] === "note" ? strudelPitch : undefined
  const timing: string[] = []
  const stubs: [DiagnosticCode, string][] = []
  let rest = text.slice(match[0].length).trim()
  while (rest) {
    const method = strudelMethod.exec(rest)
    if (!method) return undefined
    const [, name, args] = method
    if (name === "fast" || name === "slow") {
      const call = timingCall(name, args.trim())
      if (!call) return undefined
      timing.push(call)
    } else if ((pitchToMidi && ["s", "sound"].includes(name)) || name === "bank") {
      stubs.push(["instrument-stub", method[0]])
    } else if (["gain", "room", "delay", "lpf", "hpf", "pan", "distort"].includes(name)) {
      stubs.push(["effect-stub", method[0]])
    } else {
      return undefined
    }
    rest = rest.slice(method[0].length).trim()
  }
  for (const stub of stubs) report(...stub)
  return { pitchToMidi, mini: match[2] ?? match[3], timing }
}

export const strudelToProgram = /* @__PURE__ */ createConverter({
  syntax: {
    lexer: /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|\x60(?:\\[\s\S]|[^\x60\\])*\x60|'(?:\\[\s\S]|[^'\\])*'|\r\n|[\n\r;,[\](){}"'\x60]/g,
    comment: /^\/(?:\/|\*)/,
    continues: (remainder) => /^\s*\./.test(remainder),
  },
  tempo: new RegExp(String.raw`^setcps\s*\(\s*(${numericLiteral})\s*\)$`),
  label: /^\$([\w-]*):\s*/,
  stack: /^stack\s*\(([\s\S]*)\)$/,
  parseLeaf,
})
