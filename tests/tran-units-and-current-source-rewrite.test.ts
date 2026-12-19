import { describe, expect, test } from "bun:test"
import { parseTranParams } from "../lib"
import { rewritePspiceCurrentSourceUnits } from "../lib/rewrite-pspice-current-source-units"
import { simulationGraphsToCircuitJson } from "../lib/simulation-graphs-to-circuit-json"

describe("parseTranParams SPICE scale suffixes", () => {
  test("parses standard SPICE unit suffixes like usec, msec, nsec, psec, fsec, a, and megsec", () => {
    const result = parseTranParams(`
.tran 10usec 5msec 100nsec 500psec
.end
`)
    expect(result?.tstep).toBeCloseTo(1e-5, 12)
    expect(result?.tstop).toBeCloseTo(5e-3, 12)
    expect(result?.tstart).toBeCloseTo(1e-7, 12)
    expect(result?.tmax).toBeCloseTo(5e-10, 15)

    const attoAndMeg = parseTranParams(`
.tran 10a 2megsec 5fsec 1sec
.end
`)
    expect(attoAndMeg?.tstep).toBeCloseTo(1e-17, 24)
    expect(attoAndMeg?.tstop).toBeCloseTo(2e6, 6)
    expect(attoAndMeg?.tstart).toBeCloseTo(5e-15, 20)
    expect(attoAndMeg?.tmax).toBeCloseTo(1, 12)
  })
})

describe("rewritePspiceCurrentSourceUnits", () => {
  test("does not rewrite a preceding comment instead of the actual current source card", () => {
    const spice = `* Backup:
* I1 0 OUT DC 1Adc
I1 0 OUT DC 1Adc
.end
`
    expect(rewritePspiceCurrentSourceUnits(spice)).toBe(`* Backup:
* I1 0 OUT DC 1Adc
I1 0 OUT DC 1
.end
`)
  })
})

describe("simulationGraphsToCircuitJson", () => {
  test("falls back to graph time bounds when .tran parameters are parameterized expressions", () => {
    const spice = `
.param dt=1ms tend=10ms
.tran {dt} {tend}
.end
`
    const result = simulationGraphsToCircuitJson(
      [
        {
          graphType: "voltage",
          analysisType: "transient",
          netName: "out",
          time: [0.002, 0.005, 0.01],
          voltage: [0, 2.5, 5],
        },
      ],
      spice,
    )

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      type: "simulation_transient_voltage_graph",
      start_time_ms: 2,
      end_time_ms: 10,
    })
  })
})
