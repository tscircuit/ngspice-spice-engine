import {
  Model,
  parseSpiceNetlist,
  type SpiceNode,
  tokenizeSpice,
} from "spicets"

const getSwitchModels = (node: SpiceNode): Model[] =>
  node.getChildren().flatMap((child) => {
    if (child instanceof Model && child.modelType.toLowerCase() === "vswitch") {
      return [child]
    }
    return getSwitchModels(child)
  })

export const normalizePspiceSwitchModels = (spiceString: string): string => {
  const netlist = parseSpiceNetlist(spiceString)
  let normalizedSource = spiceString

  for (const model of getSwitchModels(netlist)) {
    if (!model.originalSource) continue
    const rawRon = model.params.get("ron")?.getString()
    const rawRoff = model.params.get("roff")?.getString()
    const rawVon = model.params.get("von")?.getString()
    const rawVoff = model.params.get("voff")?.getString()

    const ron = rawRon ?? "1"
    const roff = rawRoff ?? "1MEG"
    const von = rawVon ?? "1"
    const voff = rawVoff ?? "0"
    const hasAllExplicitEndpoints = Boolean(
      rawRon && rawRoff && rawVon && rawVoff,
    )

    const ronTokens = tokenizeSpice(ron).tokens
    const roffTokens = tokenizeSpice(roff).tokens
    const ronToken = ronTokens[0]
    const roffToken = roffTokens[0]
    if (
      ronTokens.length === 1 &&
      roffTokens.length === 1 &&
      ronToken?.type === "number" &&
      roffToken?.type === "number" &&
      ronToken.value !== null &&
      roffToken.value !== null &&
      ronToken.value <= roffToken.value
    ) {
      if (!hasAllExplicitEndpoints) {
        if (!rawRon) model.params.set("ron", ron)
        if (!rawRoff) model.params.set("roff", roff)
        if (!rawVon) model.params.set("von", von)
        if (!rawVoff) model.params.set("voff", voff)
        normalizedSource = normalizedSource.replace(model.originalSource, () =>
          model.toSource({ format: "pretty" }),
        )
      }
      continue
    }

    // ngspice's aswitch limiter assumes RON <= ROFF. Swapping both endpoint
    // pairs preserves the same resistance-versus-control curve.
    model.params.set("ron", `{min(${ron},${roff})}`)
    model.params.set("roff", `{max(${ron},${roff})}`)
    model.params.set("von", `{if(${ron}>${roff},${voff},${von})}`)
    model.params.set("voff", `{if(${ron}>${roff},${von},${voff})}`)
    normalizedSource = normalizedSource.replace(model.originalSource, () =>
      model.toSource({ format: "pretty" }),
    )
  }

  return normalizedSource
}
