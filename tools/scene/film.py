"""Render two unannotated simulated camera streams and one continuous replay.

All scene samples, event times and model outputs come from the public take
files. No webcam, real apparatus, network or system volume is involved.
"""
import csv
import json
import math
from pathlib import Path
import subprocess
import sys
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
from imageio_ffmpeg import get_ffmpeg_exe

REEL = Path("experiments/grazing-contact")
MEDIA = Path("studio/media")
SHEET = json.loads((REEL/"reel.json").read_text())
TAKES = {name: item["receipt"] for name,item in SHEET["shots"].items()}
ROWS = {}
for name in TAKES:
    with (REEL/(name+".csv")).open() as f:
        reader = csv.reader(f)
        next(reader)
        ROWS[name] = [list(map(float,row)) for row in reader]
COS, SIN = .92050485345244, .39073112848927
DIM, INK, MUTED = "#cccdd3", "#f4f5f6", "#a4a5ad"
RED, GOLD, ICE = "#ff6556", "#ffc573", "#71deeb"
MEDIA_FILES = ["plate","post","pin","chute","ball"]


@lru_cache(maxsize=20)
def films(scale):
    films={}
    for name in MEDIA_FILES:
        src=Image.open(MEDIA/(name+".webp")).convert("RGBA")
        w,h=(526,272) if name=="plate" else ((128,80) if name=="chute" else (80,80))
        films[name]=src.resize((round(w*scale),round(h*scale)), Image.Resampling.LANCZOS)
    return films


def xy(x,y,z=9,sc=2):
    return (round(sc*(x+33)),round(sc*(136+y*COS-z*SIN)))


def point(p,coord,r,color):
    x,y=coord
    p.ellipse((x-r,y-r,x+r,y+r),fill=color)


def camera(name,ms,sc,preview=None,lines=False,trail=False):
    t=TAKES[name]
    f=t["frozen"]
    d,p,v=f["doc"],f["plan"],t["values"]
    ms=max(0,min(round(ms),d["durationMs"]))
    assets=films(sc)
    frame=assets["plate"].copy()
    pen=ImageDraw.Draw(frame)

    def place(part,x,y):
        obj=assets[part]
        cx,cy=xy(x,y,0,sc)
        frame.alpha_composite(obj,(cx-obj.width//2,cy-obj.height//2))

    def path(data,until,offset,color,width,pattern=0):
        coords=[xy(row[offset],row[offset+1],9,sc) for row in data[600:round(until)+1:3]]
        if len(coords)<2:
            return
        if pattern:
            for j in range(0,len(coords),pattern):
                pen.line(coords[j:j+max(2,pattern//2)],color,width)
        else:
            pen.line(coords,color,width)
        point(pen,coords[-1],4,color)

    place("chute",0,d["chuteY"])
    # The command requests closure. The gate returns only after the
    # entry beam has confirmed clearance of the release pin.
    if ms<v["launch"] or (v["entry"] and ms>=max(p["closeMs"],v["entry"]+10)):
        place("pin",43.6,d["chuteY"])
    u=min(1,max(0,(ms-40)/p["slewMs"]))
    y=d["startY"]+u*(v["post"]-d["startY"]) if preview is None else preview
    place("post",d["postX"],y)
    if lines:
        for j,model in enumerate(TAKES["rerun"]["frozen"]["models"]):
            path(ROWS["rerun"],model["edit"]["gate"],4+2*j,[GOLD,ICE][j],3,8-j*4)
        x0,y0=xy(410,d["splitY"],9,sc)
        pen.line((x0-12,y0,x0+67,y0),DIM,2)
    if trail and ms>600:
        path(ROWS[name],min(ms,v["gate"]),2,INK,3)
    if preview is not None:
        cx,cy=xy(d["postX"],y,16,sc)
        pen.ellipse((cx-44,cy-44,cx+44,cy+44),outline="white",width=2)
    row=ROWS[name][ms]
    place("ball",row[2],row[3])
    if any(flash<=ms<flash+42 for flash in [p["flashMs"],p["tailMs"]]):
        point(pen,(26*sc,53*sc),round(3.2*sc),"white")
    if ms>=v["gate"]:
        point(pen,xy(414,-109 if v["choice"]==1 else 109,19,sc),round(1.85*sc),"#92ffbc")
    return frame


def encode(path,width,height,rate,frames,crf):
    cmd=[get_ffmpeg_exe(),"-nostdin","-loglevel","error","-y","-f","rawvideo",
         "-pixel_format","rgb24","-video_size",f"{width}x{height}","-framerate",str(rate),"-i","-",
         "-an","-c:v","libx264","-pix_fmt","yuv420p","-threads","2","-preset","veryfast",
         "-crf",str(crf),"-g",str(rate//2),"-movflags","+faststart","-metadata",
         "comment=Reshoot.blood | rendered simulation",str(path)]
    print("Encoding",path,flush=True)
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
        for index,frame in enumerate(frames):
            assert frame.size==(width,height)
            proc.stdin.write(frame.convert("RGB").tobytes())
        proc.stdin.close()
        if proc.wait()!=0:
            raise RuntimeError(path)
    print(index+1,"frames",path.stat().st_size,"bytes",flush=True)


def raw(name):
    receipt=TAKES[name]
    doc=receipt["frozen"]["doc"]
    (a,b),(c,d)=receipt["clock"]["anchors"]
    rate=doc["fps"]
    rows=[]
    for n in range(receipt["frozen"]["plan"]["frames"]):
        pts=math.ceil(n*1e6/rate)
        tick=round(pts*(c-a)/(d-b)/1000)
        rows.append((n,pts,tick))
    with (REEL/(name+".frames.csv")).open("w",newline="") as f:
        writer=csv.writer(f,lineterminator="\n")
        writer.writerow(["frame","video_us","nearest_controller_ms"])
        writer.writerows(rows)
    encode(REEL/(name+".mp4"),1578,816,rate,(camera(name,t,3) for _,_,t in rows),12)


@lru_cache(maxsize=80)
def font(size,style):
    path="IBMPlexMono.ttf" if style=="mono" else "PublicSans.ttf"
    f=ImageFont.truetype("studio/fonts/"+path,size)
    if style!="mono":
        f.set_variation_by_axes([600 if style=="medium" else 400])
    return f


def movie_frame(n):
    t=n/30
    image=Image.new("RGB",(1536,864),"#161618")
    pen=ImageDraw.Draw(image)
    def txt(x,y,s,size=20,color=INK,style="",anchor="lm"):
        pen.text((x,y),s,fill=color,font=font(size,style),anchor=anchor)
    def bar(x,y,u,v,c="#38383c",w=1):
        pen.line((x,y,u,v),c,w)
    def field(y,label,value,color=INK):
        txt(1168,y,label,18,MUTED)
        txt(1488,y,str(value),19,color,"mono","rm")
    def tag(y,label):
        txt(1168,y,label,22,INK,"medium")
    def lerp(a,b,w):
        return a+(b-a)*min(1,max(0,w))
    f=TAKES["rerun"]["frozen"]
    d=f["doc"]
    predicted=f["predicted"]
    chosen=TAKES["rerun"]["values"]
    key=TAKES["rerun"]["id"]
    fresh=json.loads((REEL/"repeat-A.json").read_text())
    assert predicted==1 and chosen["choice"]==2
    subtitle=""
    name="source"
    preview=None
    if t<3.6:
        ms=min(2399,t*800)
        caption="The original marble reaches gate A."
        subtitle="Source take"
    elif t<5.2:
        ms=lerp(2399,1120,(t-3.6)/.85)
        caption="Pause before contact."
        subtitle="Scrub to the edit"
    elif t<9.6:
        ms=1120
        preview=lerp(d["startY"],d["targetY"],(t-5.2)/.9)
        caption="Move the deflector +1.25 mm." if t<7 else "Lock both forecasts. Both still predict A."
        subtitle="Draft edit" if t<7 else "Prediction lock"
    elif t<10.6:
        ms=lerp(1120,0,(t-9.6)/.9)
        caption="Reset the simulation and replay the calibrated move."
        subtitle="Reset"
    else:
        name="rerun"
        ms=min(2399,(t-10.6)*333.33333333)
        caption="Rerun at one-third speed. Watch the gap at the post."
        subtitle="Edited take"
        if ms>=chosen["gate"]:
            caption="The marble misses the post. Gate B fires."
        if t>=18:
            caption="Check fresh pairs in random order." if t<21.4 else "All 20 fresh pairs flip on rig A."
            subtitle="Independent draws"
        if t>=22.3:
            caption="On both simulated builds, +1.75 mm passes a fresh test."
            subtitle="Transfer"
    val=TAKES[name]["values"]
    pen.line([(53,58),(53,31),(66,31),(72,34),(72,42),(66,45),(60,45),(75,58)],RED,5,joint="curve")
    point(pen,(82,36),4,RED)
    txt(96,45,"Reshoot.blood",27,INK,"medium")
    txt(324,45,"/   Grazing contact",22,MUTED)
    txt(1488,45,"Rig A    /    Simulation",18,DIM,"mono","rm")
    bar(48,84,1488,84)
    txt(48,130,subtitle,27,INK,"medium")
    txt(1100,130,f"{ms/1000:05.3f} s",21,DIM,"mono","rm")
    frame=camera(name,ms,2,preview,t>=7,t>=10.6 or t<3.6)
    image.paste(frame,(48,168))
    bar(1134,108,1134,732)
    tag(132,"Deflector")
    field(187,"Source",f"{d['startY']:.2f} mm")
    field(225,"Target",f"{(preview if preview is not None else (d['targetY'] if t>=7 else d['startY'])):.2f} mm")
    bar(1168,267,1488,267)
    tag(310,"Frozen forecasts")
    for i,m in enumerate(f["models"]):
        y=363+42*i
        point(pen,(1175,y),5,[GOLD,ICE][i])
        txt(1192,y,m["name"],18,DIM)
        txt(1488,y,("A   "+f"{m['same']*100:.1f}%" if m["same"]<.999 else "A   >99.9%") if t>=7 else "—",18,INK,"mono","rm")
    txt(1168,451,"No-change lower bounds",16,MUTED)
    txt(1168,489,("SHA-256   "+key[:14]) if t>=7 else "Awaiting lock",16,DIM,"mono")
    bar(1168,527,1488,527)
    if t<18:
        tag(569,"Gate reading")
        if ms>=val["gate"] and (t<3.6 or t>=10.6):
            txt(1168,647,"A" if name=="source" else "B",72,INK,"medium")
            txt(1488,652,f"{val['gate']} ms",22,DIM,"mono","rm")
        else:
            txt(1168,631,"Waiting",24,MUTED)
    elif t<22.3:
        tag(569,"Fresh pairs")
        cnt=min(20,1+int((t-18)*6.2))
        n_good=0
        for j,pair in enumerate(fresh["pairs"]):
            passed=pair==[1,2]
            n_good+=int(j<cnt and passed)
            x=1168+16*j
            bar(x,617,x,655,("#90dbb0" if passed else RED) if j<cnt else "#39393b",9)
        txt(1168,693,f"{n_good} / 20 reversals",18,DIM,"mono")
    else:
        tag(569,"Fresh pairs at +1.75 mm")
        for j,r in enumerate("AB"):
            data=SHEET["portableRepeats"][r]
            field(623+45*j,"Rig "+r,f"{data['forward']} / {data['n']}")
    bar(48,745,1488,745)
    bar(48,745,48+1440*t/26,745,RED,3)
    txt(48,799,caption,30,INK,"medium")
    txt(1488,801,f"00:{int(t):02d} / 00:26",19,MUTED,"mono","rm")
    return image


if __name__=="__main__":
    if "--frames" in sys.argv:
        for frame in [0,232,485,581,720]:
            movie_frame(frame).save(f".local/renders/reel-{frame}.png")
    else:
        if "--movie-only" not in sys.argv:
            for scene in TAKES:
                raw(scene)
        if "--raw-only" not in sys.argv:
            encode(REEL/"continuous-replay.mp4",1536,864,30,(movie_frame(n) for n in range(780)),16)
