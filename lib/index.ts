import type { SpiceEngine } from "@tscircuit/props"
import type { CircuitJson } from "circuit-json"
import type { ResultType, Simulation } from "./eecircuit-engine-types"
import { importEecircuitEngine } from "./import-eecircuit-engine"
import { parseTranParams } from "./parse-tran-params"
import { rewritePspiceCompatibilitySyntax } from "./rewrite-pspice-compatibility-syntax"
import {
  eecircuitResultToSimulationGraphs,
  simulationGraphsToCircuitJson,
} from "./simulation-graphs"

const ensureSimulation = async (): Promise<Simulation> => {
  const { Simulation: SimulationCtor } = await importEecircuitEngine()
  const instance = new SimulationCtor({ ngBehavior: "psa" })
  await instance.start()
  return instance
}

let simulationPromise: Promise<Simulation> | null = null
let simulationQueue: Promise<void> = Promise.resolve()

const getSimulation = async (): Promise<Simulation> => {
  if (!simulationPromise) {
    simulationPromise = ensureSimulation().catch((error) => {
      simulationPromise = null
      throw error
    })
  }
  return simulationPromise
}

const enqueueSimulation = <T>(task: () => Promise<T>): Promise<T> => {
  const run = simulationQueue.then(task, task)
  simulationQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

const simulate = (
  spiceString: string,
): Promise<{ simulationResultCircuitJson: CircuitJson }> =>
  enqueueSimulation(async () => {
    const simulation = await getSimulation()
    const simulationSpiceString = rewritePspiceCompatibilitySyntax(spiceString)
    simulation.setNetList(simulationSpiceString)

    const result: ResultType | null = await simulation.runSim()

    if (!result) {
      return { simulationResultCircuitJson: [] }
    }

    const graphs = eecircuitResultToSimulationGraphs(
      result,
      simulationSpiceString,
    )

    return {
      simulationResultCircuitJson: simulationGraphsToCircuitJson(
        graphs,
        simulationSpiceString,
      ) as CircuitJson,
    }
  })

export const createNgspiceSpiceEngine = async (): Promise<SpiceEngine> => {
  return {
    simulate: (spiceString: string) => simulate(spiceString),
  }
}

export default createNgspiceSpiceEngine

export type { SimulationAnalysis } from "./parse-simulation-analysis"
export { parseSimulationAnalysis } from "./parse-simulation-analysis"
export type { TranParams } from "./parse-tran-params"
export { rewritePspiceCompatibilitySyntax } from "./rewrite-pspice-compatibility-syntax"
export {
  eecircuitResultToSimulationGraphs,
  eecircuitResultToVGraphs,
  simulationGraphsToCircuitJson,
} from "./simulation-graphs"
export { parseTranParams }
