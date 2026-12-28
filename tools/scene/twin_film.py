"""Continuous two-view replay. Each pixel of motion follows an exported sample."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops, ImageStat
from imageio_ffmpeg import read_frames
from film import camera, font, encode, ROWS, TAKES, xy, INK, DIM, MUTED, RED, GOLD, ICE
import json
import csv
import sys

ROOT = Path("experiments/hidden-contact")
RECORD = json.loads((ROOT/"twin.json").read_bytes())
META = json.loads((ROOT/"cameras.json").read_bytes())
D = RECORD["test"]["frozen"]["doc"]
W, H, RATE = 1600, 900, 30
N = RATE * 30
names = ["source-1","source-2","probe-1","probe-2","test-1","test-2"]
with (ROOT/"motion.csv").open() as handle:
    rows = list(csv.reader(handle))[1:]
assert len(rows)==2401
for k,name in enumerate(names):
    TAKES[name]=META[k]
    ROWS[name]=[[int(r[0]),0,float(r[1+2*k]),float(r[2+2*k])] for r in rows]
    assert TAKES[name]["control"]["ok"]
assert ROWS[names[0]]==ROWS[names[1]]
assert TAKES[names[0]]==TAKES[names[1]]
assert [TAKES[n]["values"]["choice"] for n in names]==[2,2,2,1,2,1]
assert RECORD["test"]["frozen"]["index"]==28
assert all(p[2]>.998 for p in RECORD["test"]["frozen"]["original"])
assert RECORD["test"]["frozen"]["target"]==27
assert RECORD["probe"]["frozen"]["target"]==26.25

def plot_view(stage, j, t, preview, future):
    name=names[2*stage+j]
    ref=TAKES[name]
    sm=1.4
    shot=camera(name,t,sm,preview=preview,trail=True)
    draw=ImageDraw.Draw(shot)
    x0,y0=xy(410,D["splitY"],9,sm)
    draw.line((x0-12,y0,x0+34,y0),INK,2)
    if future:
        color=[GOLD,ICE][j]
        points=[xy(D["postX"]+(410-D["postX"])*k/5,y,9,sm)
            for k,y in enumerate(RECORD["test"]["frozen"]["predictions"][j]["path"])]
        for (x,y),(a,b) in zip(points,points[1:]):
            for k in range(0,8,2):
                draw.line((x+(a-x)*k/8,y+(b-y)*k/8,x+(a-x)*(k+1)/8,y+(b-y)*(k+1)/8),color,2)
        for x,y in points:draw.ellipse((x-4,y-4,x+4,y+4),color,"#171719")
    return shot.convert("RGB")

def film(i):
    seconds=i/RATE
    art=Image.new("RGB",(W,H),"#151517")
    pen=ImageDraw.Draw(art)
    def label(x,y,value,sz=20,color=INK,style="",anchor="lm"):
        pen.text((x,y),str(value),font=font(sz,style),fill=color,anchor=anchor)
    def line(x,y,u,v,color="#38383c",width=1):
        pen.line((x,y,u,v),fill=color,width=width)
    preview=None
    stage=0
    future=False
    title="Eight controls, one identical source"
    detail="The post is clear of the marble. Its response to impact is still unknown."
    ms=min(2399,round(seconds*600))
    if 4.8<=seconds<7.6:
        title="Choose a diagnostic move"
        detail="The probe at Y = 26.25 mm should separate the possible contact responses."
        ms=1130
        preview=D["startY"]+(26.25-D["startY"])*min(1,(seconds-4.8)/1.0)
    elif 7.6<=seconds<13.2:
        stage=1
        ms=min(2399,round((seconds-7.6)*500))
        title="One probe on each twin"
        detail="Same command. Same release variation. Only the hidden impact response differs."
    elif 13.2<=seconds<17.6:
        stage=2
        ms=0
        preview=27
        future=True
        title="Lock a prediction for a different move"
        detail="Both original models call gate B. The calibrated model now predicts different exits."
    elif seconds>=17.6:
        stage=2
        future=True
        ms=min(2399,round((seconds-17.6)*300))
        title="Run the unseen command"
        detail="Colored dots show the prediction at six stations. The white line follows the measured motion."
        if seconds>=25.6:
            title="One source, two different outcomes"
            detail="The same 27.00 mm setting reached B on the first twin and A on the second."
    line(52,72,1548,72)
    label(52,37,"Reshoot.blood",25,INK,"medium")
    label(243,37,"/   Twin lab",20,MUTED)
    label(1548,37,"C2   /   Layout 029   /   Simulation",18,DIM,"mono","rm")
    label(52,119,title,37,INK,"medium")
    label(52,164,detail,22,DIM)
    for j in range(2):
        x=[52,812][j]
        name=names[stage*2+j]
        value=TAKES[name]["values"]
        color=[GOLD,ICE][j]
        label(x,221,"Twin "+str(j+1),23,color,"medium")
        phase=["Source","Probe","Test"][stage]
        if preview is not None and not future:phase="Proposed probe"
        y=preview if preview is not None else TAKES[name]["frozen"]["doc"]["targetY"]
        label(x+736,221,f"{phase}    {y:.2f} mm",18,INK,"mono","rm")
        art.paste(plot_view(stage,j,ms,preview,future),(x,248))
        label(x,663,"Predicted flip" if future else "Contact",18,MUTED)
        label(x+252,663,"Exit measurement",18,MUTED)
        label(x+546,663,"Recorded gate",18,MUTED)
        arrived=ms>=value["gate"] and preview is None
        if future:
            p=RECORD["test"]["frozen"]["predictions"][j]["p"]
            left=f"{p*100:.2f}%"
        elif value["contact"] and ms>=value["contact"]:left=f'{value["contact"]:.0f} ms'
        else:left="None" if arrived else "—"
        label(x,700,left,25,color,"mono")
        measured=TAKES[name]["readout"]["exitY"]
        label(x+252,700,f"{measured:+.2f} mm" if arrived else "—",25,INK,"mono")
        label(x+546,700," AB"[value["choice"]] if arrived else "—",27,INK,"medium")
    line(52,744,1548,744)
    cap="Forecast lock   "+RECORD["test"]["id"][:16] if future else "Observed control   1 / 8" if stage==0 else "Probe lock   "+RECORD["probe"]["id"][:16]
    label(52,783,cap,18,DIM,"mono")
    label(1548,783,f"Take time   {ms:04d} ms",18,DIM,"mono","rm")
    for left,right,txt in [(0,4.8,"01   Source"),(4.8,13.2,"02   Probe"),(13.2,17.6,"03   Lock"),(17.6,30,"04   Test")]:
        x=52+left*1496/30; end=52+right*1496/30-4
        line(x,826,end,826,"#4a4a50",4)
        if seconds>=left:line(x,826,min(end,52+seconds*1496/30),826,RED,4)
        label(x,858,txt,17,INK if left<=seconds<right else MUTED)
    return art

def validate():
    info={}
    for name in names+["twin-replay"]:
        demo=name=="twin-replay"
        size=(W,H) if demo else (1052,544)
        feed=read_frames(str(ROOT/(name+".mp4")),output_params=["-threads","1"])
        head=next(feed)
        assert head["size"]==size and head["fps"]==(30 if demo else 60)
        errors=[]
        for i,buf in enumerate(feed):
            if (demo and i in [0,116,155,213,278,319,342,391,402,501,570,637,662,686,700,754,899]) or (not demo and i in [0,35,42,61,72,75,78,87,91,99,137,143]):
                f=Image.frombytes("RGB",size,buf)
                ref=film(i) if demo else camera(name,round(i*1000/60),2).convert("RGB")
                err=ImageStat.Stat(ImageChops.difference(f,ref)).mean
                errors.append(round(sum(err)/3,3))
        assert i+1==(N if demo else 144)
        assert max(errors)<6
        info[name]={"frames":i+1,"checked":len(errors),"worst_rgb_mae":max(errors)}
    assert (ROOT/"source-1.mp4").read_bytes()==(ROOT/"source-2.mp4").read_bytes()
    print(json.dumps(info,indent=2))

if __name__=="__main__":
    if "--check" in sys.argv:validate()
    elif "--preview" in sys.argv:
        for f in (90,191,337,458,717,846):
            film(f).save(".local/v2/frame-"+str(f)+".png")
    else:
        for name in names:
            encode(ROOT/(name+".mp4"),1052,544,60,(camera(name,round(i*1000/60),2) for i in range(144)),14)
        encode(ROOT/"twin-replay.mp4",W,H,RATE,(film(i) for i in range(N)),16)
        film(846).save("docs/twins.png")
