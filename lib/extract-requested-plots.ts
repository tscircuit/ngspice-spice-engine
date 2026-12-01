import { Ac, Dc, Op, Print, parseSpiceNetlist, Tran } from "spicets"

export type SpiceVector = string
export type NormalizedSpiceVector = string
export type RequestedPlotByNormalizedSpiceVector = Map<
  NormalizedSpiceVector,
  SpiceVector
>

const SUPPORTED_PRINT_ANALYSES = new Set(["tran", "op", "dc", "ac"])

const getActivePrintAnalysis = (
  analyses: ReturnType<typeof parseSpiceNetlist>["analyses"],
): string | null => {
  if (analyses.some((analysis) => analysis instanceof Tran)) {
    return "tran"
  }
  if (analyses.some((analysis) => analysis instanceof Op)) {
    return "op"
  }
  if (analyses.some((analysis) => analysis instanceof Dc)) {
    return "dc"
  }
  if (analyses.some((analysis) => analysis instanceof Ac)) {
    return "ac"
  }
  return null
}

export const extractRequestedPlots = (
  spiceString: string,
): RequestedPlotByNormalizedSpiceVector | null => {
  const netlist = parseSpiceNetlist(spiceString, {
    dialect: "ngspice",
  })
  const activeAnalysis = getActivePrintAnalysis(netlist.analyses)
  const prints = netlist.directives.filter((directive): directive is Print => {
    if (!(directive instanceof Print)) {
      return false
    }
    const analysis = directive.analysis?.toLowerCase() ?? ""
    if (!SUPPORTED_PRINT_ANALYSES.has(analysis)) {
      return false
    }
    return activeAnalysis === null || analysis === activeAnalysis
  })
  if (prints.length === 0) {
    return null
  }

  const requestedPlotByNormalizedSpiceVector: RequestedPlotByNormalizedSpiceVector =
    new Map()
  for (const print of prints) {
    const tokens = print.getString().match(/\b[VI]\s*\([^)]+\)/gi)
    if (!tokens) continue

    for (const token of tokens) {
      const normalizedSpiceVector = token.toLowerCase().replace(/\s/g, "")
      if (!requestedPlotByNormalizedSpiceVector.has(normalizedSpiceVector)) {
        requestedPlotByNormalizedSpiceVector.set(normalizedSpiceVector, token)
      }
    }
  }

  return requestedPlotByNormalizedSpiceVector.size > 0
    ? requestedPlotByNormalizedSpiceVector
    : null
}
