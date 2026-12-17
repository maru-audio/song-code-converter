export interface Fragment {
  readonly text: string
  readonly line: number
}

export interface SourceSyntax {
  readonly lexer: RegExp
  readonly comment: RegExp
  readonly continues: (remainder: string, buffer: string) => boolean
}

// Split only outside literals and nested delimiters. Replacing comments with
// whitespace preserves source lines, including those inside a stack.
export function fragments(source: string, syntax: SourceSyntax, separator: "line" | ",", firstLine = 1): Fragment[] {
  const result: Fragment[] = []
  const nesting: string[] = []
  let buffer = ""
  let cursor = 0
  let line = firstLine
  let startLine = line
  function push() {
    const text = buffer.trim()
    if (text) {
      const leading = buffer.slice(0, buffer.indexOf(text))
      result.push({ text, line: startLine + (leading.match(/\r\n|[\r\n]/g)?.length ?? 0) })
    }
    buffer = ""
  }
  for (const match of source.matchAll(syntax.lexer)) {
    const token = match[0]
    buffer += source.slice(cursor, match.index)
    cursor = match.index + token.length
    const newline = /^[\r\n]+$/.test(token)
    const ending = separator === "," ? token === "," : newline || token === ";"
    const continuation = newline && syntax.continues(source.slice(cursor), buffer)
    if (ending && nesting.length === 0 && !continuation) {
      push()
      startLine = line + Number(newline)
    } else {
      const comment = syntax.comment.test(token)
      buffer += comment ? token.replace(/[^\r\n]/g, " ") : token
    }
    line += token.match(/\r\n|[\r\n]/g)?.length ?? 0
    if (token.length === 1) {
      if (token === "(") nesting.push(")")
      if (token === "[") nesting.push("]")
      if (token === "{") nesting.push("}")
      if (token === nesting.at(-1)) nesting.pop()
      // An unterminated literal keeps subsequent lines in this fragment.
      if (/^["'`]$/.test(token)) nesting.push(token)
    }
  }
  buffer += source.slice(cursor)
  push()
  return result
}
