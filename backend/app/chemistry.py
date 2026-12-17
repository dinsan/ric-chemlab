"""Chemistry data: species, reactions and (simplified) pH maths.

Every particle in the simulation carries a species id. Reactions turn two touching
particles into two new species. This is a teaching model, not a quantum-chemistry engine.
"""
import math

# gravity: buoyancy factor (>1 sinks, <1 floats). viscosity: relative thickness.
SPECIES = [
    dict(id=0, key="water", name="Water", formula="H2O", color="#4aa8ff", ph=7.0, gravity=1.0, viscosity=1.0, addable=True,
         note="Neutral solvent."),
    dict(id=1, key="hcl", name="Hydrochloric acid", formula="HCl", color="#c9e86b", ph=1.0, gravity=1.02, viscosity=1.0, addable=True,
         note="Strong acid. Low pH."),
    dict(id=2, key="naoh", name="Sodium hydroxide", formula="NaOH", color="#c7a0ff", ph=13.0, gravity=1.05, viscosity=1.2, addable=True,
         note="Strong base. High pH."),
    dict(id=3, key="nacl", name="Salt water", formula="NaCl(aq)", color="#7fd6e8", ph=7.0, gravity=1.03, viscosity=1.0, conductivity=5000.0, hardness=650.0, turbidity=1.0, addable=True,
         note="Saline solution. High conductivity and hardness."),
    dict(id=4, key="cuso4", name="Copper(II) sulfate", formula="CuSO4", color="#1f5fd1", ph=4.5, gravity=1.08, viscosity=1.0, addable=True,
         note="Deep blue, slightly acidic solution."),
    dict(id=5, key="cuoh2", name="Copper(II) hydroxide", formula="Cu(OH)2", color="#8fd0f5", ph=7.0, gravity=2.2, viscosity=2.5, addable=False,
         note="Pale blue precipitate that sinks."),
    dict(id=6, key="na2so4", name="Sodium sulfate", formula="Na2SO4(aq)", color="#a7e0e8", ph=7.0, gravity=1.04, viscosity=1.0, addable=False,
         note="Clear salt solution."),
    dict(id=7, key="oil", name="Vegetable oil", formula="oil", color="#f0a020", ph=7.0, gravity=0.55, viscosity=3.0, addable=True,
         note="Does not mix; floats on top."),
    dict(id=8, key="cucl2", name="Copper(II) chloride", formula="CuCl2", color="#22a98a", ph=4.0, gravity=1.07, viscosity=1.0, addable=False,
         note="Green-blue solution."),
    dict(id=9, key="distilled", name="Distilled water", formula="H2O", color="#d7edff", ph=7.0, gravity=1.0, viscosity=1.0, conductivity=5.0, hardness=0.0, turbidity=0.0, addable=True,
         note="Very pure water with almost no dissolved minerals."),
    dict(id=10, key="rain", name="Rain water", formula="H2O + traces", color="#87cbe8", ph=5.6, gravity=1.0, viscosity=1.0, conductivity=20.0, hardness=2.0, turbidity=1.0, addable=True,
         note="Typically slightly acidic from dissolved atmospheric gases."),
    dict(id=11, key="river", name="River water", formula="H2O + minerals", color="#62a98b", ph=7.2, gravity=1.01, viscosity=1.1, conductivity=180.0, hardness=80.0, turbidity=12.0, addable=True,
         note="Natural water with sediment and dissolved minerals."),
    dict(id=12, key="mineral", name="Mineral water", formula="H2O + Ca/Mg", color="#75bfc1", ph=7.8, gravity=1.02, viscosity=1.0, conductivity=420.0, hardness=180.0, turbidity=0.5, addable=True,
         note="Clear water with naturally dissolved calcium and magnesium."),
    dict(id=13, key="seawater", name="Sea water", formula="H2O + NaCl", color="#2d91a8", ph=8.1, gravity=1.025, viscosity=1.1, conductivity=53000.0, hardness=650.0, turbidity=3.0, addable=True,
         note="Saline seawater with high conductivity and mineral hardness."),
    dict(id=14, key="bicarbonate", name="Baking soda", formula="NaHCO3", color="#e8e4d8", ph=8.3, gravity=1.05, viscosity=1.0, addable=True,
         note="Sodium bicarbonate. Add acid to release carbon dioxide bubbles."),
    dict(id=15, key="co2", name="Carbon dioxide", formula="CO2(g)", color="#d8f6ff", ph=7.0, gravity=-0.7, viscosity=0.15, addable=False, gas=True,
         note="Gas bubbles rise through the liquid."),
    dict(id=16, key="acetic", name="Acetic acid", formula="CH3COOH", color="#d6d98b", ph=2.4, gravity=1.01, viscosity=1.1, addable=True,
         note="Weak acid found in vinegar. Reacts with bases and bicarbonates."),
    dict(id=17, key="ammonia", name="Ammonia solution", formula="NH3(aq)", color="#b9c8ef", ph=11.5, gravity=0.98, viscosity=1.0, addable=True,
         note="Weak base. Smells sharp and reacts with acids."),
    dict(id=18, key="cacl2", name="Calcium chloride", formula="CaCl2", color="#c8d7e8", ph=6.5, gravity=1.12, viscosity=1.0, conductivity=2200.0, hardness=900.0, addable=True,
         note="Soluble calcium salt used to demonstrate hard water."),
    dict(id=19, key="caco3", name="Calcium carbonate", formula="CaCO3", color="#ece6cd", ph=7.0, gravity=2.7, viscosity=2.8, addable=False,
         note="White insoluble precipitate, similar to scale deposits."),
    dict(id=20, key="acetate", name="Sodium acetate", formula="CH3COONa", color="#d9e6b2", ph=8.5, gravity=1.05, viscosity=1.1, addable=False,
         note="Weakly basic salt formed when acetic acid is neutralised."),
    dict(id=21, key="nh4cl", name="Ammonium chloride", formula="NH4Cl", color="#e5e9ed", ph=5.5, gravity=1.08, viscosity=1.0, conductivity=3000.0, addable=False,
         note="Salt formed by neutralising ammonia with hydrochloric acid."),
    dict(id=22, key="carbonate", name="Sodium carbonate", formula="Na2CO3", color="#bfe1dd", ph=11.6, gravity=1.10, viscosity=1.1, addable=True,
         note="Basic carbonate solution used to form insoluble scale."),
]
S = {s["key"]: s["id"] for s in SPECIES}
AQUEOUS = {s["id"] for s in SPECIES if s["key"] not in ("oil", "cuoh2", "caco3", "co2")}

# a + b -> ra + rb. prob = chance per touching pair per step. heat = degrees C added per event.
REACTIONS = [
    dict(a=S["hcl"], b=S["naoh"], ra=S["nacl"], rb=S["water"], prob=0.35, heat=0.012,
         equation="HCl + NaOH -> NaCl + H2O", name="Neutralisation (releases heat)"),
    dict(a=S["cuso4"], b=S["naoh"], ra=S["cuoh2"], rb=S["na2so4"], prob=0.30, heat=0.004,
         equation="CuSO4 + 2 NaOH -> Cu(OH)2 + Na2SO4", name="Precipitation (blue solid forms)"),
    dict(a=S["cuoh2"], b=S["hcl"], ra=S["cucl2"], rb=S["water"], prob=0.20, heat=0.003,
         equation="Cu(OH)2 + 2 HCl -> CuCl2 + 2 H2O", name="Precipitate dissolves in acid"),
    dict(a=S["hcl"], b=S["bicarbonate"], ra=S["nacl"], rb=S["co2"], prob=0.35, heat=0.002,
         equation="HCl + NaHCO3 -> NaCl + H2O + CO2(g)", name="Fizzing (carbon dioxide released)"),
    dict(a=S["acetic"], b=S["naoh"], ra=S["acetate"], rb=S["water"], prob=0.28, heat=0.003,
         equation="CH3COOH + NaOH -> CH3COONa + H2O", name="Weak-acid neutralisation"),
    dict(a=S["acetic"], b=S["bicarbonate"], ra=S["acetate"], rb=S["co2"], prob=0.30, heat=0.001,
         equation="CH3COOH + NaHCO3 -> CH3COONa + H2O + CO2(g)", name="Vinegar fizzing"),
    dict(a=S["hcl"], b=S["ammonia"], ra=S["nh4cl"], rb=S["water"], prob=0.32, heat=0.004,
         equation="NH3 + HCl -> NH4Cl", name="Ammonia neutralisation"),
    dict(a=S["cacl2"], b=S["carbonate"], ra=S["caco3"], rb=S["nacl"], prob=0.25, heat=0.002,
         equation="CaCl2 + Na2CO3 -> CaCO3 + 2 NaCl", name="Scale-forming precipitation"),
]


def solution_ph(counts: dict) -> float | None:
    """Mean-field pH of the aqueous particles (concentration-weighted)."""
    by_id = {s["id"]: s for s in SPECIES}
    total = sum(c for sid, c in counts.items() if sid in AQUEOUS)
    if total == 0:
        return None
    h = oh = 0.0
    for sid, c in counts.items():
        if sid not in AQUEOUS:
            continue
        ph = by_id[sid]["ph"]
        h += c * 10 ** (-ph)
        oh += c * 10 ** (ph - 14)
    net = (h - oh) / total
    if abs(net) < 1e-7:
        return 7.0
    return -math.log10(net) if net > 0 else 14 + math.log10(-net)


def water_quality(counts: dict) -> dict:
    """Estimate simple water-test readings as particle-count-weighted averages."""
    by_id = {s["id"]: s for s in SPECIES}
    total = sum(c for sid, c in counts.items() if sid in AQUEOUS)
    if total == 0:
        return dict(conductivity=None, hardness=None, turbidity=None)

    conductivity = sum(c * by_id.get(sid, {}).get("conductivity", 150.0) for sid, c in counts.items() if sid in AQUEOUS) / total
    hardness = sum(c * by_id.get(sid, {}).get("hardness", 30.0) for sid, c in counts.items() if sid in AQUEOUS) / total
    turbidity = sum(c * by_id.get(sid, {}).get("turbidity", 1.0) for sid, c in counts.items() if sid in AQUEOUS) / total
    return dict(conductivity=round(conductivity, 1), hardness=round(hardness, 1), turbidity=round(turbidity, 1))
