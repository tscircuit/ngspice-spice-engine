import { describe, expect, test } from "bun:test"
import { createNgspiceSpiceEngine } from "../lib"

const dividerOpNetlist = (vin: number, r1Ohms: number, r2Ohms: number) => `
V1 in 0 DC ${vin}
R1 in out ${r1Ohms}
R2 out 0 ${r2Ohms}
.PRINT OP V(out)
.op
.END
`

describe("concurrent ngspice simulations", () => {
  test(
    "serializes concurrent simulate() calls without deadlocking or mixing results",
    async () => {
      const [engineA, engineB] = await Promise.all([
        createNgspiceSpiceEngine(),
        createNgspiceSpiceEngine(),
      ])

      const [resA, resB, resC] = await Promise.all([
        engineA.simulate(dividerOpNetlist(10, 1000, 1000)),
        engineB.simulate(dividerOpNetlist(3.3, 1000, 3000)),
        engineA.simulate(dividerOpNetlist(12, 2000, 1000)),
      ])

      expect(resA.simulationResultCircuitJson).toHaveLength(1)
      expect(resB.simulationResultCircuitJson).toHaveLength(1)
      expect(resC.simulationResultCircuitJson).toHaveLength(1)

      const voltA = resA.simulationResultCircuitJson[0]
      const voltB = resB.simulationResultCircuitJson[0]
      const voltC = resC.simulationResultCircuitJson[0]

      expect(voltA?.type).toBe("simulation_dc_operating_point_voltage")
      expect(voltB?.type).toBe("simulation_dc_operating_point_voltage")
      expect(voltC?.type).toBe("simulation_dc_operating_point_voltage")

      if (
        voltA?.type === "simulation_dc_operating_point_voltage" &&
        voltB?.type === "simulation_dc_operating_point_voltage" &&
        voltC?.type === "simulation_dc_operating_point_voltage"
      ) {
        expect(voltA.voltage).toBeCloseTo(5.0, 4)
        expect(voltB.voltage).toBeCloseTo(2.475, 4)
        expect(voltC.voltage).toBeCloseTo(4.0, 4)
      }
    },
    { timeout: 15_000 },
  )

  test(
    "recovers the simulation queue after a concurrent simulation throws",
    async () => {
      const engine = await createNgspiceSpiceEngine()

      const invalidNetlist = `
V1 in 0 DC 5
X1 in out NONEXISTENT_SUBCKT
.PRINT OP V(out)
.op
.END
`

      const results = await Promise.allSettled([
        engine.simulate(invalidNetlist),
        engine.simulate(dividerOpNetlist(6, 1000, 2000)),
      ])

      expect(results[0]?.status).toBe("rejected")
      expect(results[1]?.status).toBe("fulfilled")
      if (results[1]?.status === "fulfilled") {
        const result = results[1].value.simulationResultCircuitJson[0]
        expect(result?.type).toBe("simulation_dc_operating_point_voltage")
        if (result?.type === "simulation_dc_operating_point_voltage") {
          expect(result.voltage).toBeCloseTo(4.0, 4)
        }
      }
    },
    { timeout: 15_000 },
  )
})
