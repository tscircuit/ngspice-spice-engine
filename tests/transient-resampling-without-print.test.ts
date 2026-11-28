import { expect, test } from "bun:test"
import {
  eecircuitResultToSimulationGraphs,
  simulationGraphsToCircuitJson,
} from "../lib"
import type { ResultType } from "../lib/eecircuit-engine-types"

test("resamples transient voltage and current onto uniform tstart..tstop grid when .print tran is omitted", () => {
  const spiceString = `* RC ramp
.tran 1m 4m 1m
.end`
  const solverResult: ResultType = {
    header: "Transient Analysis",
    numVariables: 3,
    variableNames: ["time", "v(out)", "i(v1)"],
    numPoints: 5,
    dataType: "real",
    data: [
      { name: "time", type: "time", values: [0, 0.0005, 0.001, 0.0025, 0.004] },
      { name: "v(out)", type: "voltage", values: [0, 0.5, 1, 2.5, 4] },
      {
        name: "i(v1)",
        type: "current",
        values: [0, -0.0005, -0.001, -0.0025, -0.004],
      },
    ],
  }

  const graphs = eecircuitResultToSimulationGraphs(solverResult, spiceString)
  expect(graphs).toHaveLength(2)
  expect(graphs[0]).toMatchObject({
    graphType: "voltage",
    netName: "out",
    time: [0.001, 0.002, 0.003, 0.004],
    voltage: [1, 2, 3, 4],
  })
  expect(graphs[1]).toMatchObject({
    graphType: "current",
    currentName: "v1",
    time: [0.001, 0.002, 0.003, 0.004],
    current: [-0.001, -0.002, -0.003, -0.004],
  })

  const circuitJson = simulationGraphsToCircuitJson(graphs, spiceString)
  expect(circuitJson[0]).toMatchObject({
    type: "simulation_transient_voltage_graph",
    start_time_ms: 1,
    time_per_step: 1,
    end_time_ms: 4,
    timestamps_ms: [1, 2, 3, 4],
  })
})
