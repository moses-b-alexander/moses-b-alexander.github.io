"""Rebuild the public tables and SVG figures from the registered study records."""
import argparse
import hashlib
import json
import math
from pathlib import Path
from statistics import mean

import matplotlib
matplotlib.use("Agg")
from matplotlib import pyplot as plt
from matplotlib import colors
from matplotlib.ticker import PercentFormatter
import numpy as np

ARMS = {"whole":"Whole word", "elide_second":"First half", "elide_first":"Last half"}
PRODUCTS = ("Laya", "Kev", "D3", "Tev1", "Nimble")
PILOT_MODELS = dict(zip(PRODUCTS, ("laya:421m-english-bf16", "kev:0.8b-q8_0", "d3:2b", "tev1:4b-q4_K_M", "nimble:9b-q4_K_M")))
TARGETS = ("baseline", "snowdrop", "starfish")
BANK_SHA256 = "029acfb0747b8d0539885e7619069a7ef47e1e8926fc38e777b7e5ebb57d646f"
SCHEMA_SHA256 = "6c612ca3b3f23dcbdfd40d8ad0d62f8af5822355fb63c0737d3c4f6462d0afe4"
INSTRUCTION = ("A chooses a word. C receives one of these clues: all eight letters; the first four letters; "
               "the last four letters. C chooses a word from the same bank. Recovery succeeds when both choices match exactly.")
PALETTE = ("#182e4b","#127970","#ce612e")
plt.rcParams.update({"svg.fonttype":"none","svg.hashsalt":"c4-half-study","font.size":11,
                     "axes.spines.top":False,"axes.spines.right":False,"text.color":"#243548",
                     "axes.labelcolor":"#243548","xtick.color":"#243548","ytick.color":"#243548"})

def save(fig, out, name):
    path=out/name
    fig.savefig(path,format="svg",bbox_inches="tight",metadata={"Date":None})
    plt.close(fig)
    lines=path.read_bytes().splitlines()
    path.write_bytes(b"\n".join(line.rstrip() for line in lines)+b"\n")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def unique_keys(pairs):
    values = dict(pairs)
    require(len(values) == len(pairs), "Duplicate JSON field")
    return values

def choose_word(word):
    return {"action": "choose_word", "args": {"word": word}}

def same_json(left, right):
    return json.dumps(left, sort_keys=True, allow_nan=False) == json.dumps(right, sort_keys=True, allow_nan=False)

def pilot_state(role, clue=None):
    observation = {"role": role, "possible_deliveries": list(ARMS)}
    if clue is not None:
        observation["fragment"] = clue
    return {"role": role, "observation": observation,
            "objective": {"metric": "exact_recovery", "direction": "maximize", "horizon": 1}}

def check_attempt(decision, state):
    attempt, = decision["attempts"]
    request = dict(attempt["request"])
    schema = json.dumps(request.pop("schema"), sort_keys=True, separators=(",", ":")).encode()
    require(hashlib.sha256(schema).hexdigest() == SCHEMA_SHA256, "Changed pilot action schema")
    require(same_json(request, {**state, "instruction": INSTRUCTION, "attempt": 1}), "Changed participant view")
    require(json.loads(attempt["raw"], object_pairs_hook=unique_keys) == decision["action"],
            "Admitted decision differs from the raw command")

def receiver_reply(wire, model, clue):
    body = wire["body"]
    bank = list(body["questions"]["decision"]["criteria"])
    encoded = json.dumps(bank, separators=(",", ":")).encode()
    require(hashlib.sha256(encoded).hexdigest() == BANK_SHA256, "Changed pilot menu or order")
    expected = {
        "model": model,
        "state": pilot_state("C", clue),
        "questions": {"decision": {"type": "choice", "instructions": INSTRUCTION, "criteria": dict.fromkeys(bank)}},
    }
    require(same_json(body, expected) and wire["status"] == 200, "Receiver request or status differs from the pilot design")
    reply = json.loads(wire["response"], object_pairs_hook=unique_keys)
    require(reply["model"] == model and set(reply["answers"]) == {"decision"} and "error" not in reply,
            "Wrong native model or answer")
    answer = reply["answers"]["decision"]
    probs = answer["probabilities"]
    require(answer["type"] == "choice" and isinstance(probs, dict) and set(probs) == set(bank), "Incomplete choice menu")
    require(all(type(p) in (int, float) and 0 <= p <= 1 for p in (*probs.values(), answer["confidence"])),
            "Invalid native probability or confidence")
    require(math.isclose(math.fsum(probs.values()), 1, rel_tol=0, abs_tol=1e-6), "Probability mass differs from one")
    selected = answer["choice"]
    require(selected in probs and probs[selected] == max(probs.values()), "Choice differs from the reported maximum")
    require(selected == wire["selected_option"] == wire["reported_choice"] and model == wire["resolved_model"],
            "Choice or model differs from the receipt")
    require(same_json(probs, wire["probabilities"]) and same_json(answer["confidence"], wire["confidence"]),
            "Stored weights or confidence differ from the native reply")
    return bank, probs, selected

def rows_from(product, path):
    record = json.loads(path.read_bytes(), object_pairs_hook=unique_keys)
    receiver = record["config"]["entry"]["agents"]["C"]
    model = PILOT_MODELS[product]
    require(receiver["model"] == model and receiver["kind"] == "systemone" and receiver["selection"] == "argmax",
            "Product, checkpoint or selection differs from the pilot")
    trials = record["trials"]
    require([t["id"] for t in trials] == [f"half_pilot/{n}" for n in range(1, 4)], "Changed trial schedule")
    rows=[]
    for index, (trial, target) in enumerate(zip(trials, TARGETS)):
        decisions = trial["decisions"]
        require([d["id"] for d in decisions] == ["C4/A", *("C4/C/" + arm for arm in ARMS)], "Changed decision schedule")
        require(all(d["status"] == "accepted" for d in decisions), "Pilot decision was not accepted")
        require(trial["result"]["word"] == target and decisions[0]["action"] == choose_word(target), "Changed assigned target")
        require(set(trial["result"]["arms"]) == set(ARMS) and set(trial["receipts"]) == {"shared", *ARMS},
                "Changed pilot conditions")
        check_attempt(decisions[0], pilot_state("A"))
        shared = trial["receipts"]["shared"]
        require(set(shared) == {"A"}, "Unexpected participant in shared stream")
        sender, = shared["A"]
        require(same_json(sender["binding"], {"kind": "callable", "seed": index, "factory": "scheduled_sender"}) and
                same_json({"request": sender["request"], "raw": sender["raw"]}, decisions[0]["attempts"][0]),
                "Sender receipt differs from scheduled decision")
        for arm, decision in zip(ARMS, decisions[1:]):
            stream = trial["receipts"][arm]
            require(set(stream) == {"C"}, "Unexpected participant in receiver stream")
            wire, = stream["C"]
            clue = {"whole": target, "elide_second": target[:4], "elide_first": target[4:]}[arm]
            check_attempt(decision, pilot_state("C", clue))
            bank, probs, selected = receiver_reply(wire, model, clue)
            result = trial["result"]["arms"][arm]
            require(decision["action"] == choose_word(selected) and result["guess"] == selected and
                    result["fragment"] == clue and result["score"] is (selected == target), "Recorded outcome disagrees with reply")
            ordered=sorted(bank,key=lambda w:(-probs[w],w!=selected))
            p=probs[target]
            rows.append({"product":product,"tag":wire["body"]["model"],"trial":trial["id"],
                         "target":target,"arm":arm,"clue":clue,"choice":selected,"correct":selected==target,
                         "rank":ordered.index(target)+1,"target_weight":p,
                         "target_surprisal_bits":-math.log2(p) if p else None,
                         "brier":sum((probs[w]-int(w==target))**2 for w in bank),
                         "probabilities":dict((w,probs[w]) for w in bank)})
    return rows

def curves(rows):
    ranks=[row["rank"] for row in rows]
    cumulative=[np.cumsum(sorted(row["probabilities"].values(),reverse=True)) for row in rows]
    return {"target_cdf":[sum(r<=k for r in ranks)/len(rows) for k in range(1,65)],
            "top_k_mass":np.mean(cumulative,axis=0).tolist()}

def axis_style(ax):
    ax.set_axisbelow(True)
    ax.grid(axis="y",color="#dde5e7")
    ax.tick_params(length=0,pad=6)

def render(records,out):
    out.mkdir(parents=True,exist_ok=True)
    rows=[row for name,path in records.items() for row in rows_from(name,path)]
    products=list(records)
    summaries=[]
    for name in products:
        for arm in ARMS:
            cells=[r for r in rows if r["product"]==name and r["arm"]==arm]
            summaries.append({"product":name,"arm":arm,"n":len(cells),
                "hits":sum(r["correct"] for r in cells),"mean_target_weight":mean(r["target_weight"] for r in cells),
                "mean_brier":mean(r["brier"] for r in cells)})

    fig,ax=plt.subplots(figsize=(6.6,1.2+.66*len(products)))
    values=np.array([c["mean_target_weight"]*100 for c in summaries]).reshape(len(products),3)
    cmap=colors.LinearSegmentedColormap.from_list("indigo-coral",["#222449","#733465","#bd4658","#ef875b","#ffe3c3"])
    ax.imshow(values,cmap=cmap,vmin=0,vmax=100,aspect="auto")
    ax.set_xticks(range(3),ARMS.values());ax.xaxis.tick_top()
    ax.set_yticks(range(len(products)),products)
    for y,line in enumerate(values):
        for x,value in enumerate(line):
            label="<0.1%" if 0<value<.1 else (">99.9%" if 99.9<value<100 else f"{value:.1f}%")
            ax.text(x,y,label,ha="center",va="center",color="white" if value<51 else "#172331",weight="bold")
    for spine in ax.spines.values(): spine.set_visible(False)
    ax.tick_params(length=0,pad=8)
    save(fig,out,"target-heatmap.svg")

    series={}
    for key in ["All"]+products:
        by_arm={}
        for arm in ARMS:
            by_arm[arm]=curves([r for r in rows if (key=="All" or r["product"]==key) and r["arm"]==arm])
        series[key]=by_arm
        for metric,ylabel in [("target_cdf","Targets recovered by rank k"),("top_k_mass","Mean probability retained")]:
            fig,ax=plt.subplots(figsize=(7.6,3.35))
            for (arm,label),color,style in zip(ARMS.items(),PALETTE,["-","--",":"]):
                ax.step(range(65),[0]+by_arm[arm][metric],where="post",label=label,color=color,linestyle=style,linewidth=2.6)
            ax.set(xlim=(0,64),ylim=(0,1.025),xlabel="Number of menu words retained (k)",ylabel=ylabel)
            ax.set_xticks([1,8,16,32,48,64]);ax.yaxis.set_major_formatter(PercentFormatter(1))
            axis_style(ax);ax.legend(ncols=3,loc="lower right",fontsize=9,framealpha=.94)
            save(fig,out,f"{metric}-{key}.svg")

    by_arm=[]
    for arm in ARMS:
        cells=[r for r in rows if r["arm"]==arm]
        bits=[r["target_surprisal_bits"] for r in cells]
        by_arm.append(mean(bits) if None not in bits else None)
    fig,ax=plt.subplots(figsize=(7.6,2.85))
    xmax=max([6]+[v for v in by_arm if v is not None])*1.21
    ax.barh(list(ARMS.values()),[v if v is not None else xmax*.92 for v in by_arm],color=PALETTE,height=.53)
    ax.invert_yaxis();ax.set_xlabel("Mean target surprisal (bits; lower is better)")
    ax.set_xlim(0,xmax)
    ax.axvline(6,color="#707782",linestyle="--",linewidth=1.3)
    for i,v in enumerate(by_arm):
        ax.text((v if v is not None else xmax*.92)+xmax*.01,i,f"{v:.2f}" if v is not None else "∞",va="center")
    fig.tight_layout()
    save(fig,out,"target-bits.svg")
    report={"arms":ARMS,"products":products,"bank":list(rows[0]["probabilities"]),"summary":summaries,
            "mean_target_surprisal_bits":dict(zip(ARMS,by_arm)), "null_surprisal":"positive infinity for target probability zero",
            "rank_ties":"Reported argmax first among tied maxima, then original bank order.",
            "series":series,"decisions":rows,
            "record_sha256":{n:hashlib.sha256(p.read_bytes()).hexdigest() for n,p in records.items()}}
    (out/"results.json").write_text(json.dumps(report,allow_nan=False,indent=1)+"\n",encoding="utf8")
    display={k:report[k] for k in ("arms","products","bank","decisions","summary","mean_target_surprisal_bits")}
    display["curve_points"]={model:{arm:{metric:{str(k):values[k-1] for k in (1,3,5,10,20,32,64)}
                    for metric,values in metrics.items()} for arm,metrics in curves_by_arm.items()}
                    for model,curves_by_arm in series.items()}
    (out/"results.js").write_text("window.C4_PILOT = "+json.dumps(display,allow_nan=False)+";\n",encoding="utf8")
    return report

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("records",type=Path)
    parser.add_argument("out",type=Path)
    args=parser.parse_args()
    if args.records.is_file():
        model = json.loads(args.records.read_bytes())["config"]["entry"]["agents"]["C"]["model"]
        name = next((name for name, tag in PILOT_MODELS.items() if tag == model), None)
        if name is None:
            parser.error("checkpoint is outside the registered pilot")
        records = {name: args.records}
    else:
        records = {name: args.records/(name+".json") for name in PRODUCTS}
    render(records,args.out)
