export type Language = "tidalcycles" | "strudel" | "songprogram"
export type Capability = "supported" | "partial" | "stub" | "unavailable"

export interface DirectionCapabilities {
  readonly miniNotation: Capability
  readonly timing: Capability
  readonly midi: Capability
  readonly samples: Capability
  readonly synths: Capability
  readonly effects: Capability
  readonly dynamicCode: Capability
}

const importer = Object.freeze({
  miniNotation: "partial", timing: "partial", midi: "partial", samples: "partial",
  synths: "stub", effects: "stub", dynamicCode: "stub",
} satisfies DirectionCapabilities)

export const conversionMatrix = Object.freeze({
  tidalcycles: Object.freeze({ songprogram: importer }),
  strudel: Object.freeze({ songprogram: importer }),
  songprogram: Object.freeze({}),
} satisfies { readonly [From in Language]: Partial<Record<Exclude<Language, From>, DirectionCapabilities>> })
