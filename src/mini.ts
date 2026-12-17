// A shared subset of mini-notation. Keep every slot, including missing samples.
const drums = new Set(["bd", "sd", "hh", "oh", "cp", "rs", "lt", "mt", "ht", "cr", "rd", "tb", "cb", "sh"])

export type PitchToMidi = (token: string) => number | undefined

export function translateMini(source: string, pitchToMidi: PitchToMidi | undefined, missingSample: (sample: string) => void): string | undefined {
  const tokens = source.trim().match(/\s+|[\[\]<>,~]|[*\/]\d+|[\w#:-]+/g)
  if (!tokens || tokens.join("") !== source.trim()) return undefined
  let index = 0
  function sequence(end = "", depth = 0): string | undefined {
    if (depth > 32) return undefined
    let output = ""
    let hasItem = false
    while (index < tokens!.length) {
      const token = tokens![index++]
      if (token === end) return hasItem ? output : undefined
      if (/^\s+$/.test(token)) {
        output += token
        continue
      }
      if (token === ",") {
        if (!hasItem || end === ">") return undefined
        hasItem = false
        output += token
        continue
      }
      let value: string | undefined
      if (token === "[" || token === "<") {
        const close = token === "[" ? "]" : ">"
        const inner = sequence(close, depth + 1)
        if (inner !== undefined) value = token + inner + close
      } else if (token === "~") {
        value = token
      } else if (!pitchToMidi && /^[a-z][\w-]*(?::\d+)?$/i.test(token)) {
        const [sample, variant] = token.split(":")
        if (!drums.has(sample) || variant !== undefined) missingSample(token)
        value = drums.has(sample) ? sample : "~"
      } else if (pitchToMidi) {
        const midi = pitchToMidi(token)
        if (midi !== undefined && midi >= 0 && midi <= 127) value = String(midi)
      }
      if (value === undefined) return undefined
      const suffix = tokens![index]
      if (suffix && /^[*\/]/.test(suffix)) {
        const factor = Number(suffix.slice(1))
        if (factor < 1 || factor > 128) return undefined
        value += suffix
        index++
      }
      if (tokens![index] && !/^[\s,\]>]/.test(tokens![index])) return undefined
      hasItem = true
      output += value
    }
    return !end && hasItem ? output : undefined
  }
  return sequence()
}
