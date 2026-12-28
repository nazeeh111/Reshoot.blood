"""Package only committed files plus the offline build. Does not publish."""
from pathlib import Path
from hashlib import sha256
from subprocess import check_output, run
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from datetime import datetime, timezone
import json
import shutil
import sys

ROOT = Path(__file__).resolve().parent.parent

def git(*cmd):
    return check_output(["git",*cmd],cwd=ROOT).decode().strip()

def archive(path, members, stamp, prefix):
    with ZipFile(path,"x",compression=ZIP_DEFLATED,compresslevel=6) as out:
        for name,file in sorted(members.items()):
            entry=ZipInfo(prefix+"/"+name,stamp)
            entry.create_system=3
            entry.external_attr=(0o100755 if file.stat().st_mode&0o111 else 0o100644)<<16
            out.writestr(entry,file.read_bytes(),ZIP_DEFLATED,6)
    with ZipFile(path) as check:
        assert check.testzip() is None
        assert set(check.namelist())=={prefix+"/"+k for k in members}

def main():
    if git("status","--porcelain"):
        raise SystemExit("Commit or set aside all project changes before packaging.")
    version=json.loads((ROOT/"package.json").read_text())["version"]
    folder=ROOT/"build"/("v"+version)
    if len(sys.argv)>1:
        folder=Path(sys.argv[1]).resolve()
    folder.mkdir(parents=True,exist_ok=False)
    files={name:ROOT/name for name in git("ls-files","-z").strip("\x00").split("\x00")}
    for name,path in files.items():
        if path.is_symlink() or not path.is_file() or name.startswith((".local/", "build/",".venv/")):
            raise SystemExit("Unexpected package member "+name)
    date=datetime.fromtimestamp(int(git("show","-s","--format=%ct","HEAD")),timezone.utc)
    stamp=date.timetuple()[:6]
    html=folder/"Reshoot.blood.html"
    run(["node","tools/standalone.mjs",html],cwd=ROOT,check=True)
    archive(folder/("Reshoot.blood-"+version+".zip"),{**files,html.name:html},stamp,"Reshoot.blood-"+version)
    # The portable kit includes the dry controller, its ABI and example input.
    essentials=["LICENSE","studio/core.mjs","studio/engine.wasm","studio/reference.json",
                "notices/blood-LICENSE.txt","benchmark/io.mjs","benchmark/protocol.json",
                "experiments/grazing-contact/rerun.take.json","experiments/grazing-contact/portable.json",
                "tests/runtime.test.mjs","experiments/grazing-contact/experiment.json"]
    hardware={k:v for k,v in files.items() if k.startswith(("hardware/","src/")) or k in essentials}
    archive(folder/("Reshoot-M1-"+version+".zip"),hardware,stamp,"Reshoot-M1")
    for source,title in (("grazing-contact","continuous-replay"),("hidden-contact","twin-replay")):
        for ext in ("mp4","vtt"):
            name=title+"."+ext
            shutil.copyfile(ROOT/"experiments"/source/name,folder/name)
    if len(list(folder.iterdir()))!=7:
        raise ValueError("Expected seven downloadable files")
    manifest="".join(sha256(p.read_bytes()).hexdigest()+"  "+p.name+"\n" for p in sorted(folder.iterdir()))
    (folder/"SHA256SUMS.txt").write_text(manifest)
    # The downloads page lives in a versioned folder directly under the studio.
    page=(ROOT/"tools/downloads.html").read_text().replace("@version@",version)
    assets={"studio":html.name,"project":"Reshoot.blood-"+version+".zip",
            "rig":"Reshoot-M1-"+version+".zip","video":"continuous-replay.mp4",
            "captions":"continuous-replay.vtt","twin":"twin-replay.mp4",
            "transcript":"twin-replay.vtt","sums":"SHA256SUMS.txt"}
    for key,name in assets.items():
        size=(folder/name).stat().st_size
        amount=(f"{size/1e6:.1f} MB" if size>=1e6 else
                f"{size/1e3:.0f} KB" if size>=1e3 else f"{size} B")
        page=page.replace("@"+key+"@",amount)
        if f'href="{name}"' not in page:
            raise ValueError("Missing download link for "+name)
    if any("@"+name+"@" in page for name in ("version",*assets)):
        raise ValueError("Unresolved template field")
    (folder/"index.html").write_text(page)
    for image in ["replay.png","twins.png"]:
        shutil.copyfile(ROOT/"docs"/image,folder/image)
    for line in manifest.splitlines():
        fingerprint,name=line.split("  ",1)
        if sha256((folder/name).read_bytes()).hexdigest()!=fingerprint:
            raise ValueError("Packaged file changed "+name)
    print("Source",git("rev-parse","HEAD"))
    print(manifest,end="")

if __name__=="__main__":
    main()
