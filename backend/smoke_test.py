import sys, time
sys.path.insert(0, ".")
import numpy as np
from app.engine import HEIGHT, Lab, make_engine
from app import chemistry as chem

def run(force_python):
    lab = Lab(force_python=force_python)
    print("engine:", lab.eng.name, "rest density", getattr(lab.eng, 'rho0', None))
    lab.handle({"type":"add","species":0,"amount":1500})
    t=time.time()
    for k in range(120): lab.tick()
    print(" 120 ticks", round(time.time()-t,2),"s ; n=",lab.eng.count)
    p=lab.eng.positions()
    print(" y range", p[:,1].min().round(3), p[:,1].max().round(3), "mean",p[:,1].mean().round(3), "finite",np.isfinite(p).all(), "ratio", lab.eng.density_ratio())
    # acid + base
    lab.handle({"type":"add","species":1,"amount":150}); lab.handle({"type":"add","species":2,"amount":150})
    lab.handle({"type":"stir","value":0.8})
    for k in range(200): lab.tick()
    st=lab.stats(30); print(" stats", st)
    return lab

def check_bubbles(force_python):
    lab = Lab(force_python=force_python)
    lab.eng.clear_reactions()
    lab.eng.add_reaction(chem.S["hcl"], chem.S["bicarbonate"], chem.S["nacl"], chem.S["co2"], 1.0)
    lab.eng.add(chem.S["hcl"], 1, 0, 0.5, 0, 0.01, 0)
    lab.eng.add(chem.S["bicarbonate"], 1, 0, 0.5, 0, 0.01, 0)
    lab.eng.step(0.005, 0, 25)
    species = lab.eng.species()
    assert chem.S["nacl"] in species and chem.S["co2"] in species
    assert chem.solution_ph({chem.S["water"]: 1, chem.S["co2"]: 20}) == 7.0
    before = lab.eng.count
    lab.eng.add(chem.S["co2"], 1, 0, HEIGHT - 0.01, 0, 0.01, 6)
    lab.tick()
    assert lab.eng.count == before
    assert chem.S["co2"] in lab.eng.species()
    print("bubble reaction and escape passed:", lab.eng.name)

run(False)
run(True)
check_bubbles(False)
check_bubbles(True)
