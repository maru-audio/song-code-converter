import { translateMini, type PitchToMidi } from "./mini.js"
import { fragments, type Fragment, type SourceSyntax } from "./source.js"

export type DiagnosticCode = "unsupported-source" | "unsupported-pattern" | "sample-stub" | "instrument-stub" | "effect-stub" | "tempo-stub"

export interface Diagnostic {
  readonly code: DiagnosticCode
  readonly line: number
  readonly source: string
}

export interface ConversionResult {
  readonly program: string
  readonly diagnostics: readonly Diagnostic[]
}

export interface ProgramConverter {
  (source: string): string
  (source: string, options: { readonly diagnostics: true }): ConversionResult
}

export type Report = (code: DiagnosticCode, source: string) => void
export type Pattern = { pitchToMidi?: PitchToMidi; mini: string; timing: string[] }

export interface SourceAdapter {
  readonly syntax: SourceSyntax
  readonly tempo: RegExp
  readonly label: RegExp
  readonly stack: RegExp
  readonly requiresLabel?: true
  readonly requiresRuntime?: (statements: Fragment[]) => boolean
  readonly selectStatements?: (statements: Fragment[]) => Fragment[]
  readonly parseLeaf: (text: string, report: Report) => Pattern | undefined
}

export const numericLiteral = String.raw`(?:\d+(?:\.\d+)?|\.\d+)`
export function timingCall(method: string, raw: string): string | undefined {
  if (!new RegExp(`^${numericLiteral}$`).test(raw)) return undefined
  const factor = Number(raw)
  return factor >= 1 / 128 && factor <= 128 ? `.${method}(${factor})` : undefined
}

const quote = (text: string) => JSON.stringify(text).replace(/[\u2028\u2029]/g, (character) =>
  character === "\u2028" ? "\\u2028" : "\\u2029")

export function createConverter(adapter: SourceAdapter): ProgramConverter {
  function convert(source: string): string
  function convert(source: string, options: { readonly diagnostics: true }): ConversionResult
  function convert(source: string, options?: { readonly diagnostics: true }): string | ConversionResult {
    const result = convertProgram(source, adapter)
    return options?.diagnostics ? result : result.program
  }
  return convert
}

function convertProgram(source: string, adapter: SourceAdapter): ConversionResult {
  const diagnostics: Diagnostic[] = []
  const tracks: string[] = []
  let usesDrums = false
  let usesNote = false
  let bpm: number | undefined
  function addTrack(label: string, pattern: Pattern | undefined, item: Fragment) {
    const report: Report = (code, text) => diagnostics.push({ code, source: text, line: item.line })
    let mini: string | undefined
    if (pattern) {
      const samples = new Set<string>()
      mini = translateMini(pattern.mini, pattern.pitchToMidi, (sample) => samples.add(sample))
      if (mini === undefined) report("unsupported-pattern", pattern.mini)
      else for (const sample of samples) report("sample-stub", sample)
    } else {
      report("unsupported-source", item.text)
    }
    const kind = mini !== undefined && !pattern?.pitchToMidi ? "drums" : "note"
    usesDrums ||= kind === "drums"
    usesNote ||= kind === "note"
    const name = `${label} ${tracks.length + 1}`
    tracks.push(`      track(${quote(name)}, ${kind}(${quote(mini ?? "~")})${mini === undefined ? "" : pattern!.timing.join("")}),`)
  }
  function addPart(label: string, item: Fragment, depth = 0) {
    const report: Report = (code, text) => diagnostics.push({ code, source: text, line: item.line })
    const stack = adapter.stack.exec(item.text)
    if (stack && depth < 16) {
      const children = fragments(stack[1], adapter.syntax, ",", item.line)
      if (children.length) {
        for (const child of children) addPart(label, child, depth + 1)
        return
      }
    }
    const pattern = adapter.parseLeaf(item.text, report)
    addTrack(label, pattern, item)
  }
  const statements = fragments(source, adapter.syntax, "line")
  if (adapter.requiresRuntime?.(statements)) {
    addTrack("Unsupported", undefined, { text: source.trim(), line: statements[0].line })
  } else {
    for (const item of adapter.selectStatements?.(statements) ?? statements) {
      if (/^setcps\b/.test(item.text)) {
        const candidate = Number(adapter.tempo.exec(item.text)?.[1]) * 240
        if (candidate >= 20 && candidate <= 300) bpm = candidate
        else diagnostics.push({ code: "tempo-stub", line: item.line, source: item.text })
        continue
      }
      const label = adapter.label.exec(item.text)
      if (adapter.requiresLabel && !label) {
        addTrack("Unsupported", undefined, item)
        continue
      }
      const text = item.text.slice(label?.[0].length ?? 0)
      const line = item.line + (label?.[0].match(/\r\n|[\r\n]/g)?.length ?? 0)
      addPart(label?.[1] || "Part", { text, line })
    }
  }
  if (!tracks.length) {
    usesNote = true
    tracks.push('      track("Silence", note("~")),')
  }
  const imports = [usesDrums && "drums", usesNote && "note"].filter(Boolean).join(", ")
  const program = [
    'import { defineProgram, track } from "songprogram"',
    `import { ${imports} } from "maruaudio/symbolic-cycle"`,
    "",
    ...diagnostics.map((item) => `// songcode stub [${item.code}] at line ${item.line}: ${quote(item.source)}`),
    "export default defineProgram({",
    "  inputs: {},",
    ...(bpm === undefined ? [] : [`  tempo: ${bpm},`]),
    "  run() {",
    "    return [",
    ...tracks,
    "    ]",
    "  },",
    "})",
    "",
  ].join("\n")
  return { program, diagnostics }
}
