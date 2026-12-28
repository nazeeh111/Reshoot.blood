"""Independent Python check of the two published deployment comparisons.

Use only Python's standard library. This verifier consumes the saved forecasts
and target gates. It never calls the simulator, selectors, learner or JS scorer.
"""
from hashlib import sha256
from itertools import product
from pathlib import Path
from statistics import fmean
import gzip
import json
import math

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"adapt/results"
NAMES=("C2","B")

def check(ok,detail):
    if not ok:
        raise ValueError(detail)

def close(a,b):
    check(math.isclose(a,b,rel_tol=0,abs_tol=1.1e-8),f"score mismatch {a!r} vs {b!r}")

def fingerprint(value):
    return sha256(value).hexdigest()

def locked(stage):
    meta=json.loads((DATA/(stage+"-publication.json")).read_bytes())
    name="model.json" if stage=="model" else "predictions.json.gz"
    check(meta["file"]=="adapt/results/"+name,"wrong published file")
    file=(DATA/name).read_bytes()
    check(fingerprint(file)==meta["bytes"],"different published envelope")
    contents=file if stage=="model" else gzip.decompress(file)
    # Retain the exact JS decimal spelling of all frozen numbers.
    envelope=json.loads(contents)
    marker=b',"frozen":'
    prefix=b'{"id":"'+meta["id"].encode("ascii")+b'"'+marker
    check(contents.startswith(prefix) and contents.endswith(b'}\n'),"bad envelope")
    check(fingerprint(contents[len(prefix):-2]+b'\n')==envelope["id"]==meta["id"],"bad commitment")
    return envelope

def archive(name,field,report):
    raw=gzip.decompress((DATA/name).read_bytes())
    check(fingerprint(raw)==report[field],"changed "+name)
    return json.loads(raw)

def sign_test(values):
    # Chunk paired layout losses, then enumerate both signs for every block.
    blocks=[fmean(values[j:j+20]) for j in range(0,len(values),20)]
    check(len(blocks)==16,"expected sixteen blocks")
    cutoff=abs(math.fsum(blocks))-1e-12
    hits=0
    for signs in product((-1,1),repeat=len(blocks)):
        hits+=abs(math.fsum(s*x for s,x in zip(signs,blocks)))>=cutoff
    return hits/(2**len(blocks))

def audit():
    model=locked("model")
    predictions=locked("predictions")
    scores=json.loads((DATA/"summary.json").read_bytes())
    check(predictions["frozen"]["plan"]==model["id"],"different plan")
    check(scores["forecast"]==predictions["id"],"different forecast")
    for p,digest in model["frozen"]["inputs"].items():
        path=Path(p)
        check(not path.is_absolute() and '..' not in path.parts,"unexpected source path")
        check(fingerprint((ROOT/path).read_bytes())==digest,"changed input "+p)
    outcomes=archive("outcomes.json.gz","outcomeDigest",scores)
    layouts=archive("layouts.json.gz","layoutDigest",scores)
    used=set()
    paid=0
    directions=[]
    geometry=[]
    for rig in NAMES:
        group=predictions["frozen"]["observations"][rig]
        rows=group["rows"]
        check(len(rows)==384 and len(group["forecasts"])==len(outcomes[rig])==len(layouts[rig])==320,"coverage")
        for i,row in enumerate(rows):
            check(row["role"]==("test" if i>=64 else "calibration") and row["index"]==i,"wrong role")
            check(len(row["controls"])==8 and all(x["readout"]["gate"]==row["predicted"] for x in row["controls"]),"unexpected source outcome")
            check(len(row["map"])==7 and set(row["map"].values())==set(range(len(row["probes"]))),"diagnostic map")
            check(len(row["targets"])==12,"wrong number of commands")
            check(all(all(m[2]>=.9 for m in c["confidence"]) for c in row["targets"]),"ineligible model agreement")
            check(all(len(c["confidence"])==2 for c in row["targets"]),"both forecasts required")
            for obs in row["controls"]+row["probes"]:
                check(obs["key"] not in used,"unexpected release reuse")
                used.add(obs["key"])
        geometry.append([r["doc"] for r in rows])
        losses={m:[] for m in scores["metrics"][rig]}
        hits={m:0 for m in losses}
        misses={m:0 for m in losses}
        for j,test in enumerate(outcomes[rig]):
            idx=j+64
            check(test["index"]==idx==layouts[rig][j]["index"],"changed layout")
            table={x["target"]:x["p"] for x in group["forecasts"][j]}
            check(set(table)=={r["y"] for r in rows[idx]["targets"]},"forecast set")
            check(set(table).isdisjoint({p["target"] for p in rows[idx]["probes"]}),"probe reused as test")
            expected=set(product(table,range(3)))
            local={k:[] for k in losses}
            for obs in test["outcomes"]:
                paid+=1
                check(obs["key"] not in used and obs["gate"] in (1,2),"reused or censored target")
                used.add(obs["key"])
                expected.remove((obs["y"],obs["rep"]))
                y=int(obs["gate"]!=rows[idx]["predicted"])
                for m,p in table[obs["y"]].items():
                    check(0<=p<=1 and math.isfinite(p),"invalid probability")
                    local[m].append((p-y)**2)
                    hits[m]+=int((p>=.5)==bool(y))
                    misses[m]+=int((p<=.10 and y==1) or (p>=.90 and y==0))
            check(not expected,"missing scored release")
            for m,values in local.items():
                check(len(values)==36,"different prediction count")
                losses[m].append(fmean(values))
                close(losses[m][-1],layouts[rig][j]["loss"][m]["brier"])
        for m,values in losses.items():
            row=scores["metrics"][rig][m]
            close(fmean(values),row["brier"])
            close(hits[m]/11520,row["accuracy"])
            check(row["confidentMisses"]==misses[m],"wrong confident error count")
        for baseline in ("random","uncertainty","disagreement"):
            diff=[x-y for x,y in zip(losses[baseline],losses["contrast"])]
            report=next(t for t in scores["contrasts"] if t["installation"]==rig and t["control"]==baseline)
            close(fmean(diff),report["meanGain"])
            probability=sign_test(diff)
            close(probability,report["p"])
            directions.append((probability,report))
    check(geometry[0]==geometry[1],"two installations have different geometry")
    check(len(used)==sum(c["uniqueTotal"] for c in scores["counts"].values()),"release accounting")
    check(len(directions)==len(scores["contrasts"])==6,"incomplete comparison family")
    running=0
    for rank,(p,report) in enumerate(sorted(directions,key=lambda x:x[0])):
        running=max(running,min(1,p*(6-rank)))
        close(running,report["adjusted"])
    check(paid==23040,"target budget")
    print(json.dumps({"verified":True,"scored":paid,"uniqueRolls":len(used),"contrasts":len(directions),
                      "commitment":predictions["id"]},indent=2))

if __name__=="__main__":
    audit()
