"""Decode all streams, measure timing, marble centroid and exit LED agreement."""
from film import REEL, ROWS, TAKES, camera, xy, movie_frame
from PIL import Image, ImageChops, ImageStat
from imageio_ffmpeg import read_frames
import json
import math
import csv


def error(a,b):
    return sum(ImageStat.Stat(ImageChops.difference(a.convert('RGB'),b.convert('RGB'))).mean)/3


def stream(name,w,h,frame_rate):
    decoder=read_frames(str(REEL/(name+".mp4")),output_params=["-threads","1"])
    meta=next(decoder)
    assert meta["fps"]==frame_rate and meta["size"]==(w,h),meta
    for frame in decoder:
        yield Image.frombytes("RGB",(w,h),frame)


def inspect_raw(name):
    count=0
    errors=[]
    center_errors=[]
    led=[]
    step=3
    with (REEL/(name+".frames.csv")).open() as f:
        rows=list(csv.DictReader(f))
    for i,im in enumerate(stream(name,1578,816,60)):
        count+=1
        ms=int(rows[i]["nearest_controller_ms"])
        assert int(rows[i]["frame"])==i
        assert int(rows[i]["video_us"])==math.ceil(i*1e6/60)
        data=ROWS[name][ms]
        cx,cy=xy(data[2],data[3],9,step)
        if 70<=data[2]<=405:
            # Estimate the bearing center from its outer ring of reflected
            # highlights. Registration is checked locally even on a mostly
            # static plate. No trajectory ink is present in this stream.
            bbox=(cx-33,cy-33,cx+33,cy+33)
            ref=camera(name,ms,step).convert('RGB')
            template=ref.crop((cx-26,cy-26,cx+26,cy+26))
            best=min((error(template,im.crop((cx-26+x,cy-26+y,cx+26+x,cy+26+y))),x,y)
                     for x in range(-2,3) for y in range(-2,3))
            center_errors.append(math.hypot(best[1],best[2]))
            errors.append(error(im.crop(bbox),ref.crop(bbox)))
        beam=TAKES[name]["values"]["choice"]
        lit=[]
        for j in [1,2]:
            x,y=xy(414,-109 if j==1 else 109,19,step)
            r,g,b=im.getpixel((x,y))
            if g>170 and g>r+25:lit.append(j)
        if lit:
            assert lit==[beam]
            led.append(ms)
    assert count==len(rows)==144
    assert led and 0<=led[0]-TAKES[name]["values"]["gate"]<18
    assert max(errors)<15 and max(center_errors)<=1.5,(max(errors),max(center_errors))
    return {"frames":count,"checked_marble_frames":len(errors),"max_center_error_px":max(center_errors),
        "max_marble_crop_rgb_mae":round(max(errors),3),"first_lit_controller_ms":led[0]}


result={name:inspect_raw(name) for name in TAKES}
indices=[0,103,145,178,260,320,391,465,500,550,670,773,779]
movie_errors=[]
for i,im in enumerate(stream("continuous-replay",1536,864,30)):
    if i in indices:
        movie_errors.append(error(im,movie_frame(i)))
assert i==779 and len(movie_errors)==len(indices)
assert max(movie_errors)<8
result['continuous-replay']={"frames":i+1,"seconds":(i+1)/30,"checked":indices,
                             "max_frame_rgb_mae":round(max(movie_errors),3)}
print(json.dumps(result,indent=2))
