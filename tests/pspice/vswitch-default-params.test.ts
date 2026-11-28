import { expect, test } from "bun:test"
import { createNgspiceSpiceEngine } from "../../lib"
import { normalizePspiceSwitchModels } from "../../lib/normalize-pspice-switch-models"

test("populates omitted PSpice VSWITCH defaults and normalizes inverted resistance", () => {
  const spice = `* Omitted PSpice VSWITCH parameters
.model SIMPLE_SW VSWITCH(RON=10)
.model INVERTED_SW VSWITCH(RON=10MEG ROFF=10)
.end
`
  const normalized = normalizePspiceSwitchModels(spice)

  expect(normalized).toContain("SIMPLE_SW")
  expect(normalized).toContain("roff=1MEG")
  expect(normalized).toContain("von=1")
  expect(normalized).toContain("voff=0")
  expect(normalized).toContain("ron={min(10MEG,10)}")
  expect(normalized).toContain("roff={max(10MEG,10)}")
  expect(normalized).toContain("von={if(10MEG>10,0,1)}")
  expect(normalized).toContain("voff={if(10MEG>10,1,0)}")
})

test(
  "simulates inverted VSWITCH model with omitted VON and VOFF defaults",
  async () => {
    const engine = await createNgspiceSpiceEngine()
    const deck = `* Normally-closed PSpice VSWITCH with default VON=1 VOFF=0
Vin in 0 DC 5
Vctrl ctrl 0 PWL(0 0 0.4m 0 0.6m 2 1m 2)
S1 in out ctrl 0 NC_SW
Rload out 0 1k
.model NC_SW VSWITCH(RON=10MEG ROFF=10)
.print tran v(out)
.tran 0.2m 1m
.end
`
    const { simulationResultCircuitJson } = await engine.simulate(deck)
    const graph = simulationResultCircuitJson.find(
      (el) => el.type === "simulation_transient_voltage_graph",
    )
    expect(graph?.type).toBe("simulation_transient_voltage_graph")
    if (graph?.type === "simulation_transient_voltage_graph") {
      expect(graph.voltage_levels[0]).toBeCloseTo(5 * (1000 / 1010), 2)
      expect(
        graph.voltage_levels[graph.voltage_levels.length - 1],
      ).toBeLessThan(0.01)
    }
  },
  { timeout: 15_000 },
)
