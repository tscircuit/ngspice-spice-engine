import { describe, expect, test } from "bun:test"
import {
  eecircuitResultToSimulationGraphs,
  simulationGraphsToCircuitJson,
} from "../lib"
import type { ResultType } from "../lib/eecircuit-engine-types"

describe("ground-referenced differential voltages in non-transient analyses", () => {
  test("preserves V(out,0) and V(0,out) in DC operating point without inventing missing nodes", () => {
    const engineResult: ResultType = {
      header: "Operating Point",
      numVariables: 1,
      variableNames: ["v(out)"],
      numPoints: 1,
      dataType: "real",
      data: [{ name: "v(out)", type: "voltage", values: [2.5] }],
    }
    const spiceString = [
      '* tscircuit_probe {"simulation_voltage_probe_id":"probe_pos","name":"VOUT_POS","spice_vector":"V(out,0)","source_node_name":"out","reference_node_name":"0"}',
      '* tscircuit_probe {"simulation_voltage_probe_id":"probe_neg","name":"VOUT_NEG","spice_vector":"V(0,out)","source_node_name":"0","reference_node_name":"out"}',
      ".PRINT OP V(out,0) V(0,out) V(missing,0)",
      ".op",
    ].join("\n")

    const circuitJson = simulationGraphsToCircuitJson(
      eecircuitResultToSimulationGraphs(engineResult, spiceString),
      spiceString,
    )

    expect(circuitJson).toEqual([
      {
        type: "simulation_dc_operating_point_voltage",
        simulation_dc_operating_point_voltage_id:
          "simulation_dc_operating_point_voltage_probe_pos",
        simulation_experiment_id: "placeholder_simulation_experiment_id",
        simulation_voltage_probe_id: "probe_pos",
        voltage: 2.5,
        name: "VOUT_POS",
      },
      {
        type: "simulation_dc_operating_point_voltage",
        simulation_dc_operating_point_voltage_id:
          "simulation_dc_operating_point_voltage_probe_neg",
        simulation_experiment_id: "placeholder_simulation_experiment_id",
        simulation_voltage_probe_id: "probe_neg",
        voltage: -2.5,
        name: "VOUT_NEG",
      },
    ])
  })

  test("preserves V(out, 0) and V(0, out) in DC sweep and avoids negative zero", () => {
    const engineResult: ResultType = {
      header: "DC transfer characteristic",
      numVariables: 2,
      variableNames: ["v(v-sweep)", "v(out)"],
      numPoints: 3,
      dataType: "real",
      data: [
        { name: "v(v-sweep)", type: "voltage", values: [0, 1, 2] },
        { name: "v(out)", type: "voltage", values: [0, 1, 2] },
      ],
    }
    const spiceString = [".PRINT DC V(out, 0) V(0, out)", ".dc V1 0 2 1"].join(
      "\n",
    )

    const circuitJson = simulationGraphsToCircuitJson(
      eecircuitResultToSimulationGraphs(engineResult, spiceString),
      spiceString,
    )

    expect(circuitJson).toMatchObject([
      {
        type: "simulation_dc_sweep_voltage_graph",
        sweep_values: [0, 1, 2],
        sweep_unit: "V",
        voltage_levels: [0, 1, 2],
      },
      {
        type: "simulation_dc_sweep_voltage_graph",
        sweep_values: [0, 1, 2],
        sweep_unit: "V",
        voltage_levels: [0, -1, -2],
      },
    ])
    const negatedFirstLevel = (circuitJson[1] as { voltage_levels: number[] })
      .voltage_levels[0]
    expect(Object.is(negatedFirstLevel, -0)).toBe(false)
  })

  test("preserves V(out, 0) and V(0, out) in AC sweep while rejecting unknown nodes", () => {
    const engineResult: ResultType = {
      header: "AC Analysis",
      numVariables: 2,
      variableNames: ["frequency", "v(out)"],
      numPoints: 2,
      dataType: "complex",
      data: [
        {
          name: "frequency",
          type: "frequency",
          values: [
            { real: 10, img: 0 },
            { real: 100, img: 0 },
          ],
        },
        {
          name: "v(out)",
          type: "voltage",
          values: [
            { real: 2, img: 0 },
            { real: 1, img: -1 },
          ],
        },
      ],
    }
    const spiceString = [
      ".PRINT AC V(out, 0) V(0, out) V(missing, 0)",
      ".ac dec 10 10 100",
    ].join("\n")

    const circuitJson = simulationGraphsToCircuitJson(
      eecircuitResultToSimulationGraphs(engineResult, spiceString),
      spiceString,
    )

    expect(circuitJson).toMatchObject([
      {
        type: "simulation_ac_sweep_voltage_graph",
        frequencies_hz: [10, 100],
        complex_voltages: [
          { re: 2, im: 0 },
          { re: 1, im: -1 },
        ],
      },
      {
        type: "simulation_ac_sweep_voltage_graph",
        frequencies_hz: [10, 100],
        complex_voltages: [
          { re: -2, im: 0 },
          { re: -1, im: 1 },
        ],
      },
    ])
    const negatedComplex = (
      circuitJson[1] as { complex_voltages: Array<{ re: number; im: number }> }
    ).complex_voltages[0]
    expect(Object.is(negatedComplex?.im, -0)).toBe(false)
  })
})
