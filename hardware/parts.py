"""Regenerate metric drawings and printable meshes with Python 3 only."""
import math
from pathlib import Path
import struct
from collections import Counter

OUT=Path(__file__).resolve().parent
POST_X=222
POST_Y=21.5
CHUTE_Y=0
RAIL_HOLES=(12,116,234,352,432)
POINTS=[(x,y,3.3,"Rail") for x in RAIL_HOLES for y in (-110,110)]
POINTS += [(x,CHUTE_Y+y,3.3,"Guide") for x in (7,35) for y in (-12.5,12.5)]
POINTS += [(454,y,3.3,"End stop") for y in (-75,75)]
POINTS += [(43.6,CHUTE_Y,6.4,"Release bushing")]


def stl(name, triangles):
    """Binary STL, millimetres. Every edge has two opposite incidents."""
    edges=Counter()
    data=bytearray(("Reshoot.blood M1 / "+name+" / mm").encode().ljust(80,b' '))
    data.extend(struct.pack("<I",len(triangles)))
    for a,b,c in triangles:
        for e in ((a,b),(b,c),(c,a)):
            edges[e]+=1
        u,v=([q-p for q,p in zip(x,a)] for x in (b,c))
        normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
        length=math.sqrt(sum(k*k for k in normal))
        assert length>1e-9
        data.extend(struct.pack("<12fH",*(k/length for k in normal),*a,*b,*c,0))
    assert all(n==1 and edges[(b,a)]==1 for (a,b),n in edges.items())
    (OUT/(name+".stl")).write_bytes(data)


def lathe(name,profile):
    def ring(r,z):
        return [(r*math.cos(i*math.pi/64),r*math.sin(i*math.pi/64),z) for i in range(128)]
    rings=[ring(*q) for q in profile]
    faces=[]
    for a,b in zip(rings,rings[1:]+rings[:1]):
        for i in range(128):
            j=(i+1)%128
            faces.extend(((a[i],a[j],b[j]),(a[i],b[j],b[i])))
    stl(name,faces)


def plan():
    points=[]
    for i,(x,y,diam,label) in enumerate(POINTS):
        assert 0<x<460 and -126<y<126
        for u,v,d,_ in POINTS[:i]:
            assert math.hypot(x-u,y-v)>(diam+d)/2+1
        y+=126
        points.append(f'<circle cx="{x}" cy="{y}" r="{diam/2}" fill="none" stroke="#141414" stroke-width=".18"/>')
        points.append(f'<path d="M{x-2.5} {y}h5M{x} {y-2.5}v5" stroke="#222" stroke-width=".12"/>')
    outline=f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 252" width="460mm" height="252mm">
<title>M1 full-size base template, dimensions in mm</title>
<rect x="0.15" y="0.15" width="459.7" height="251.7" fill="white" stroke="#17171a" stroke-width=".3"/>
<g font-family="sans-serif" font-size="3.5" fill="#151519">
<text x="7" y="7">Reshoot.blood   /   M1      460 × 252 mm     ·     Print actual size     ·     Check the 100 mm scale</text>
<text x="8" y="247">17 bores     ·     16 × Ø3.3     ·     Release bushing Ø6.4     ·     All dashed lines are references</text>
<path d="M0 22h460M0 230h460M0 126h460M73 22v208M419 22v208M448 22v208M{POST_X} 22v208" fill="none" stroke="#8c9097" stroke-width=".25" stroke-dasharray="2 2"/>
<path d="M0 10h460v12H0zM0 230h460v12H0zM448 22v208h12V22Z" fill="#e7e8e9"/>
<path d="M0 {111+CHUTE_Y}h46v5H0zM0 {136+CHUTE_Y}h46v5H0z" fill="#e8e8e9"/>
<circle cx="32" cy="{126+CHUTE_Y}" r="9" stroke="#586573" fill="none" stroke-width=".3"/>
<circle cx="{POST_X}" cy="{126+POST_Y}" r="17" stroke="#e14532" fill="none" stroke-width=".4" stroke-dasharray="2 1"/>
<text x="{POST_X+21}" y="{127+POST_Y}">Ø34 movable post · do not drill</text>
<text x="76" y="33">Entry beam · 73</text><text x="416" y="33" text-anchor="end">Exit beam · 419</text>
<text x="13" y="105">Release · 43.6</text>
<text x="228" y="57">Station · {POST_X}</text>
<path d="M179 205h100m-100 -3v6m100 -6v6" stroke="#17171a" stroke-width=".3"/>
<text x="229" y="201" text-anchor="middle">100 mm</text>
{''.join(points)}</g></svg>"""
    (OUT/"drill-template.svg").write_text(outline+"\n")
    (OUT/"drill.csv").write_text("part,x_mm,y_from_center_mm,y_from_top_mm,diameter_mm\n"+
        "".join(f"{label},{x},{y},{y+126},{d}\n" for x,y,d,label in POINTS))


if __name__=="__main__":
    plan()
    lathe("deflector",[(16.5,0),(17,.5),(17,17.5),(16.5,18),(1.7,18),(1.7,0)])
    lathe("pin-bushing",[(4.8,0),(4.8,1.5),(3.1,1.5),(3.1,10.5),(2.8,10.5),(2.8,0)])
    assert 200*8/(20*2)==40 and 200*16/(20*2)==80
    assert 10+18/2<21 and math.isclose(43.6-2.6-9,32)
    print(f"{len(POINTS)} drill centers and two closed meshes in {OUT.name}")
