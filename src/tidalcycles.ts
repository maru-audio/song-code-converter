import { createConverter, numericLiteral, timingCall, type DiagnosticCode, type Pattern, type Report } from "./program.js"
import type { Fragment } from "./source.js"

const tidalStream = /^(d\d+)\s*\$\s*/
const tidalLeaf = /^(sound|s|note|midinote)\s+"([^"\\]*)"/
function offsetPitch(token: string, offset: number): number | undefined {
  return /^-?\d+$/.test(token) ? Number(token) + offset : undefined
}

const tidalTiming = new RegExp(String.raw`^(fast|slow)\s+(` + numericLiteral + String.raw`)\s*\$\s*`)

function parseLeaf(text: string, report: Report): Pattern | undefined {
  const timing: string[] = []
  for (let prefix = tidalTiming.exec(text); prefix; prefix = tidalTiming.exec(text)) {
    const call = timingCall(prefix[1], prefix[2])
    if (!call) return undefined
    timing.unshift(call)
    text = text.slice(prefix[0].length)
  }
  const match = tidalLeaf.exec(text)
  if (!match) return undefined
  const isNote = match[1] === "note" || match[1] === "midinote"
  const offset = match[1] === "note" ? 60 : 0
  const pitchToMidi = isNote ? (token: string) => offsetPitch(token, offset) : undefined
  const stubs: [DiagnosticCode, string][] = []
  let rest = text.slice(match[0].length).trim()
  while (rest) {
    const control = /^#\s*(\w+)\s+("(?:[^"\\])*"|[+-]?[\d.]+)(?=\s|#|$)/.exec(rest)
    if (!control) return undefined
    const [, name] = control
    if (isNote && ["s", "sound"].includes(name)) {
      stubs.push(["instrument-stub", control[0]])
    } else if (["gain", "room", "delay", "lpf", "hpf", "pan", "shape"].includes(name)) {
      stubs.push(["effect-stub", control[0]])
    } else {
      return undefined
    }
    rest = rest.slice(control[0].length).trim()
  }
  for (const stub of stubs) report(...stub)
  return { pitchToMidi, mini: match[2], timing }
}

function selectStatements(statements: Fragment[]): Fragment[] {
  const streams = new Map<string, Fragment>()
  for (const item of statements) {
    const stream = tidalStream.exec(item.text)?.[1]
    if (stream) streams.set(stream, item)
  }
  return statements.filter((item) => {
    const stream = tidalStream.exec(item.text)?.[1]
    return !stream || streams.get(stream) === item
  })
}

export const tidalToProgram = /* @__PURE__ */ createConverter({
  syntax: {
    lexer: /--[^\r\n]*|\{-[\s\S]*?(?:-\}|$)|"(?:\\[\s\S]|[^"\\])*"|\r\n|[\n\r;,[\](){}"]/g,
    comment: /^(--|\{-)/,
    continues: (remainder, buffer) => /^\s*[#$|]/.test(remainder) || /\$\s*$/.test(buffer),
  },
  tempo: new RegExp(String.raw`^setcps\s+(${numericLiteral})$`),
  label: tidalStream,
  requiresLabel: true,
  stack: /^stack\s*\[([\s\S]*)\]$/,
  parseLeaf,
  // GHCi multi-line commands and Haskell layout require the source runtime.
  requiresRuntime: (statements) => statements.some(({ text }) => /^(?:do\b|let\b|:\{)/.test(text)),
  selectStatements,
})
