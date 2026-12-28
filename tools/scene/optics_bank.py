"""Produce paired camera encodings without overlays, one FFmpeg thread per pass."""
from pathlib import Path
from film import camera, ROWS, TAKES
from imageio_ffmpeg import get_ffmpeg_exe, read_frames
import subprocess
import sys
import json
import hashlib

work = Path(sys.argv[1])
dest = Path(sys.argv[2])
dest.mkdir(exist_ok=True)
manifest = json.loads((work/"manifest.json").read_bytes())
assert len(manifest)==48
ffmpeg = get_ffmpeg_exe()

def finish(path, size):
    gen = read_frames(str(path), output_params=["-threads", "1"])
    meta = next(gen)
    assert meta["size"] == size and meta["fps"] == 60
    gen.close()
    return hashlib.sha256(path.read_bytes()).hexdigest()

def raw(path, row):
    key = "bench"
    TAKES[key] = row["take"]
    tr = row["trace"]
    ROWS[key] = [[i,0,tr[2*i],tr[2*i+1]] for i in range(2401)]
    args = [ffmpeg,"-nostdin","-loglevel","error","-n","-f","rawvideo","-pixel_format","rgb24",
        "-video_size","1052x544","-framerate","60","-i","-","-an","-threads","1",
        "-c:v","libx264","-pix_fmt","yuv420p","-crf","28","-preset","veryfast","-g","30",
        "-movflags","+faststart",str(path)]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as proc:
        for i in range(144):
            frame = camera(key,round(i*1000/60),2).convert("RGB")
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait()!=0:
            raise RuntimeError(path)

def stress(path, target):
    subprocess.run([ffmpeg,"-nostdin","-n","-v","error","-threads","1","-i",str(path),
        "-vf","scale=526:272:flags=area,eq=contrast=0.96:brightness=-0.05","-an","-threads","1",
        "-c:v","libx264","-pix_fmt","yuv420p","-crf","30","-preset","veryfast","-g","30",
        "-movflags","+faststart",str(target)],check=True)

for item in manifest:
    name=item["id"]
    row=json.loads((work/(name+".json")).read_bytes())
    assert row["take"]["frozen"]["doc"]["splitY"]==item["split"]
    first=dest/(name+"-native.mp4")
    second=dest/(name+"-stress.mp4")
    recorded=dest/(name+".json")
    if not first.exists():
        raw(first, row)
    x=finish(first,(1052,544))
    if not second.exists():
        stress(first,second)
    y=finish(second,(526,272))
    record=dict(item,native=x,stress=y)
    if recorded.exists():
        assert json.loads(recorded.read_bytes())==record
    else:
        with recorded.open("x") as f:
            json.dump(record,f,sort_keys=True)
    print(name,first.stat().st_size,second.stat().st_size,flush=True)
