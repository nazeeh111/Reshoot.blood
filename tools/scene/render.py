"""Generate calibrated camera films. Run from the project root with Pillow."""
from pathlib import Path
import subprocess
import sys
from PIL import Image, ImageDraw, ImageFont

CACHE = Path(".local/renders")
CACHE.mkdir(parents=True, exist_ok=True)
MEDIA = Path("studio/media")
MEDIA.mkdir(parents=True, exist_ok=True)
marks = Image.new("L", (3712, 1696))
pen = ImageDraw.Draw(marks)

def xy(x, y):
    return (round((x+2)*8), round((y+106)*8))

def line(x, y, u, v, f=126, w=.24):
    pen.line([xy(x, y), xy(u, v)], f, width=round(w*8))

def rect(x, y, w, h, f=180):
    pen.rectangle([xy(x, y), xy(x+w, y+h)], f)

def text(x, y, message, size=3.6, ink=128, anchor="mm", bold=False):
    face = "PublicSans" if bold else "IBMPlexMono"
    f = ImageFont.truetype(f"studio/fonts/{face}.ttf", round(size*8))
    if bold:
        f.set_variation_by_axes([740])
    pen.text(xy(x, y), message, fill=ink, anchor=anchor, font=f)

# Silkscreen is defined in board coordinates so the raw plate is also a
# dimensional calibration target. No trajectory, outcome or UI is baked in.
for x in range(20, 405, 10):
    for y in range(-80, 81, 10):
        if x % 40 == 0 and y % 40 == 0:
            line(x-.96, y, x+.96, y, 69, .21)
            line(x, y-.96, x, y+.96, 69, .21)
        else:
            rect(x-.15, y-.15, .41, .41, 46)
for x in range(20, 421, 2):
    big, med = x%20==0, x%10==0
    size = 3.5 if big else 2.3 if med else 1.38
    for side in [-1, 1]:
        line(x, side*98, x, side*(98-size), 154 if big else 104, .3 if big else .18)
    if big:
        text(x, -90.5, str(x), 3.6, 132)
        if x >= 140 and x <= 360:
            text(x, 91, str(x), 3.6, 132)
line(20, -98.5, 420, -98.5, 129)
line(20, 98.5, 420, 98.5, 129)
for y in range(-80, 81, 2):
    line(396,y,396+(3 if y%10==0 else 1.45),y,122 if y%10==0 else 56,.21)
    if y%20==0:
        text(393.6,y,str(y),3.3,108,"rm")
for y in range(-92, 93, 4):
    line(410, y, 410, y+1.9, 135, .36)
for y, label in [(-74, 'A'), (74, 'B')]:
    text(429, y, label, 16, 177, bold=True)
    for i in [0,4,8]:
        line(422+i,y+11,424+i,y+11,128,.5)
for x in [16, 440]:
    for y in [-94,94]:
        rect(x-4,y-4,8,8,215)
        rect(x-3,y-3,6,6,0)
        rect(x-1.4,y-1.4,2.8,2.8,215)
        if x<30: rect(x-3,y-3,2,2,215)
for x in [62,141,407]:
    for y in [-82,82]:
        s=1 if y<0 else -1
        pen.polygon([xy(x-1.65,y),xy(x+1.65,y),xy(x,y+2.35*s)],132)
for x in [78, 86, 94]:
    line(x,-2.6,x+3,0,90,.6)
    line(x,2.6,x+3,0,90,.6)
text(26, 90.9, "RESHOOT  /  M1", 4.7, 172, 'lm', True)
text(90, 90.9, "460 × 208 MM", 3.5, 124)
text(384, 90.9, "OPTICAL", 3.65, 142)
(CACHE/"marks.raw").write_bytes(marks.tobytes())

preview = "--preview" in sys.argv
objects = {}
for name, w, h in [("plate",526,272),("chute",128,80),("post",80,80),("pin",80,80),("ball",80,80)]:
    scale = (2 if preview else 4) if name=="plate" else (4 if preview else 8)
    samples = (3 if preview else 20) if name=="plate" else (6 if preview else 32)
    path = CACHE/(name+".rgba")
    print("Render",name,scale,samples,flush=True)
    subprocess.run([".local/rig-render",name,str(scale),str(samples),str(path)],check=True)
    image = Image.frombytes("RGBA",(w*scale,h*scale),path.read_bytes())
    if not preview:
        if name=="plate":
            image.convert('RGB').save(MEDIA/(name+".webp"),quality=95,method=6)
        else:
            image.save(MEDIA/(name+".webp"),quality=97,method=6)
    objects[name] = image
im = objects["plate"]
for name,x,y in [("chute",0,0),("pin",43.6,0),("post",222,24.5),("ball",145,-2.4)]:
    obj = objects[name]
    obj = obj.resize((obj.width//2,obj.height//2),Image.Resampling.LANCZOS)
    a = im.width/526
    im.alpha_composite(obj,(round((x+33)*a-obj.width/2),round((136+y*.92050485345)*a-obj.height/2)))
im.save(CACHE/"preview.png")
