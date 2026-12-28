"""Check download integrity, project completeness and behavior in new folders."""
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
import re
import sys

ROOT = Path(__file__).resolve().parent.parent

class Index(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=set()
        self.tracks=set()
        self.movies=set()
        self.images=set()

    def handle_starttag(self,tag,attrs):
        row=dict(attrs)
        if tag=="a" and "download" in row:
            self.links.add(row["href"])
        if tag=="source":
            self.movies.add(row["src"])
        if tag=="track":
            self.tracks.add(row["src"])
        if tag=="video":
            self.images.add(row["poster"])

def require(ok,problem):
    if not ok:
        raise ValueError(problem)

def extract(path,prefix,dest):
    with ZipFile(path) as archive:
        require(archive.testzip() is None,"Broken ZIP member")
        files=archive.namelist()
        require(len(files)==len(set(files)),"Repeated archive path")
        for entry in files:
            p=Path(entry)
            require(len(p.parts)>1 and p.parts[0]==prefix and ".." not in p.parts,"Unexpected member")
        archive.extractall(dest)
        return {str(Path(k).relative_to(prefix)) for k in files}

def run(project,*args):
    return check_output(["node",*args],cwd=project).decode().strip()

def main():
    version=json.loads((ROOT/"package.json").read_bytes())["version"]
    folder=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/"build"/("v"+version)
    index=Index()
    html=(folder/"index.html").read_text()
    require(not re.search(r"@[a-z]+@",html),"Unfilled download name or size")
    index.feed(html)
    checksum="SHA256SUMS.txt"
    verified=set()
    for line in (folder/checksum).read_text().splitlines():
        digest,name=line.split("  ",1)
        require(name==Path(name).name and name not in verified,"Invalid package filename")
        require(sha256((folder/name).read_bytes()).hexdigest()==digest,"Changed file "+name)
        verified.add(name)
    require(len(verified)==7 and verified|{checksum}==index.links,"Unexpected download set")
    require(index.tracks=={"twin-replay.vtt","continuous-replay.vtt"},"Missing caption link")
    require(index.movies=={"twin-replay.mp4","continuous-replay.mp4"},"Missing film")
    require(index.images=={"twins.png","replay.png"},"Missing poster")
    for image in index.images:
        require((ROOT/"docs"/image).read_bytes()==(folder/image).read_bytes(),"Wrong poster")
    for name in index.tracks|index.movies:
        base="hidden-contact" if name.startswith("twin") else "grazing-contact"
        require((ROOT/"experiments"/base/name).read_bytes()==(folder/name).read_bytes(),"Changed media")
    files=check_output(["git","ls-files","-z"],cwd=ROOT).decode().rstrip("\0").split("\0")
    with TemporaryDirectory(prefix="reshoot-check-") as stage:
        scratch=Path(stage)
        prefix="Reshoot.blood-"+version
        full=extract(folder/(prefix+".zip"),prefix,scratch)
        project=scratch/prefix
        standalone="Reshoot.blood.html"
        require(full==set(files)|{standalone},"Project archive differs from the tracked set")
        for name in files:
            require((project/name).read_bytes()==(ROOT/name).read_bytes(),"Archive drift at "+name)
        built=scratch/"offline.html"
        run(project,"tools/standalone.mjs",str(built))
        require(built.read_bytes()==(project/standalone).read_bytes()==(folder/standalone).read_bytes(),
                "Standalone differs from source rebuild")
        evidence=json.loads(run(project,"tools/prove.mjs","--json"))
        require(evidence["version"]==version and evidence["twin"]["verified"],"Example verification failed")
        command=["tools/reshoot.mjs","run","--seed","2026","--out","build/released"]
        run(project,*command)
        require(json.loads(run(project,*command))["reused"],"Second call repeated a release")
        require(json.loads(run(project,"tools/reshoot.mjs","verify","build/released/record.take.json"))["verified"],
                "Saved take failed replay")
        kit="Reshoot-M1"
        hardware=extract(folder/(kit+"-"+version+".zip"),kit,scratch)
        run(scratch/kit,"hardware/check.mjs")
        run(scratch/kit,"--test","tests/runtime.test.mjs")
        print(json.dumps(dict(version=version,files=len(full),hardware=len(hardware),downloads=len(verified),
            studioBytes=built.stat().st_size,twin=evidence["twin"]["receipt"],kitReplay=True,
            equalRebuild=True,verifiedResume=True),indent=2))

if __name__=="__main__":
    main()
