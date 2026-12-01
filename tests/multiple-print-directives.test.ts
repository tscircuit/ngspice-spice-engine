import { describe, expect, test } from "bun:test"
import createNgspiceSpiceEngine, {
  eecircuitResultToSimulationGraphs,
  eecircuitResultToVGraphs,
} from "../lib"
import type { ResultType } from "../lib/eecircuit-engine-types"

describe("multiple .print directives", () => {
  test("collects vectors across multiple .print tran directives", () => {
    const result: ResultType = {
      header: "test",
      numVariables: 4,
      variableNames: ["time", "v(in)", "v(out)", "i(v1)"],
      numPoints: 3,
      dataType: "real",
      data: [
        { name: "time", type: "time", values: [0, 1, 2] },
        { name: "v(in)", type: "voltage", values: [5, 5, 5] },
        { name: "v(out)", type: "voltage", values: [2.5, 2.5, 2.5] },
        { name: "i(v1)", type: "current", values: [-0.0025, -0.0025, -0.0025] },
      ],
    }

    const spiceString = `
.print tran V(in)
.print tran V(out) I(V1)
.print tran v(out)
`
    const graphs = eecircuitResultToSimulationGraphs(result, spiceString)

    expect(graphs).toHaveLength(3)
    expect(graphs[0]).toMatchObject({ graphType: "voltage", netName: "in" })
    expect(graphs[1]).toMatchObject({ graphType: "voltage", netName: "out" })
    expect(graphs[2]).toMatchObject({ graphType: "current", currentName: "V1" })
  })

  test("selects .print directives matching the active analysis over earlier analyses", () => {
    const result: ResultType = {
      header: "test",
      numVariables: 3,
      variableNames: ["time", "v(bias)", "v(out)"],
      numPoints: 3,
      dataType: "real",
      data: [
        { name: "time", type: "time", values: [0, 1, 2] },
        { name: "v(bias)", type: "voltage", values: [1.2, 1.2, 1.2] },
        { name: "v(out)", type: "voltage", values: [0, 1, 2] },
      ],
    }

    const spiceString = `
.print op V(bias)
.print tran V(out)
.tran 1 2
`
    const graphs = eecircuitResultToVGraphs(result, spiceString)

    expect(graphs).toHaveLength(1)
    expect(graphs[0]).toMatchObject({ netName: "out" })
  })

  test("falls back to all outputs when .print only targets a different analysis", () => {
    const result: ResultType = {
      header: "test",
      numVariables: 3,
      variableNames: ["time", "v(in)", "v(out)"],
      numPoints: 2,
      dataType: "real",
      data: [
        { name: "time", type: "time", values: [0, 1] },
        { name: "v(in)", type: "voltage", values: [5, 5] },
        { name: "v(out)", type: "voltage", values: [2.5, 2.5] },
      ],
    }

    const spiceString = `
.print op V(in)
.tran 1 1
`
    const graphs = eecircuitResultToVGraphs(result, spiceString)

    expect(graphs).toHaveLength(2)
    expect(graphs.map((g) => g.netName)).toEqual(["in", "out"])
  })

  test("collects voltage and current graphs across separate .print directives end-to-end", async () => {
    const engine = await createNgspiceSpiceEngine()

    const tranResult = await engine.simulate(`
* Multiple .print tran lines
V1 in 0 DC 5
R1 in out 1k
R2 out 0 1k
.print tran V(in)
.print tran V(out)
.print tran I(V1)
.tran 1m 2m
.end
`)

    expect(tranResult.simulationResultCircuitJson).toHaveLength(3)
    expect(
      tranResult.simulationResultCircuitJson.map((entry) => ({
        type: entry.type,
        name: "name" in entry ? entry.name : undefined,
      })),
    ).toEqual([
      { type: "simulation_transient_voltage_graph", name: "in" },
      { type: "simulation_transient_voltage_graph", name: "out" },
      { type: "simulation_transient_current_graph", name: "V1" },
    ])

    const dcResult = await engine.simulate(`
* Multiple .print dc lines
V1 in 0 DC 5
R1 in out 1k
R2 out 0 1k
.print dc V(out)
.print dc I(V1)
.dc V1 0 4 2
.end
`)

    expect(dcResult.simulationResultCircuitJson).toHaveLength(2)
    expect(
      dcResult.simulationResultCircuitJson.map((entry) => entry.type),
    ).toEqual([
      "simulation_dc_sweep_voltage_graph",
      "simulation_dc_sweep_current_graph",
    ])

    const opResult = await engine.simulate(`
* Multiple .print op lines
V1 in 0 DC 5
R1 in out 1k
R2 out 0 1k
.print op V(out)
.print op I(V1)
.op
.end
`)

    expect(opResult.simulationResultCircuitJson).toHaveLength(2)
    expect(
      opResult.simulationResultCircuitJson.map((entry) => entry.type),
    ).toEqual([
      "simulation_dc_operating_point_voltage",
      "simulation_dc_operating_point_current",
    ])

    const acResult = await engine.simulate(`
* Multiple .print ac lines
V1 in 0 DC 0 AC 1
R1 in out 1k
C1 out 0 1u
.print ac V(out)
.print ac I(V1)
.ac dec 2 10 100
.end
`)

    expect(acResult.simulationResultCircuitJson).toHaveLength(2)
    expect(
      acResult.simulationResultCircuitJson.map((entry) => entry.type),
    ).toEqual([
      "simulation_ac_sweep_voltage_graph",
      "simulation_ac_sweep_current_graph",
    ])
  })
})
