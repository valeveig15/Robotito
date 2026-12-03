"""Opt-in public benchmark download; never uploads recordings or user content.

ESC-50: Karol J. Piczak, CC BY-NC 3.0 (noncommercial evaluation only).
MASSIVE 1.0: Amazon Science / SLURP, CC BY 4.0.
FLEURS: Google, CC BY 4.0; first ten WAV members of each pinned test archive.
Audio and utterances stay in the ignored test-results directory by default.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import json
from pathlib import Path
import tarfile
import urllib.request

ESC_REVISION = "33c8ce9eb2cf0b1c2f8bcf322eb349b6be34dbb6"
ESC_URL = f"https://raw.githubusercontent.com/karolpiczak/ESC-50/{ESC_REVISION}/"
MASSIVE_URL = "https://amazon-massive-nlu-dataset.s3.amazonaws.com/amazon-massive-dataset-1.0.tar.gz"
FLEURS_REVISION = "ec530e4925be650ff805e8863741d4ad80749e74"
FLEURS_URL = f"https://huggingface.co/datasets/google/fleurs/resolve/{FLEURS_REVISION}/"
CATEGORIES = {"crying_baby", "sneezing", "coughing", "laughing", "clapping",
              "door_wood_knock", "glass_breaking", "mouse_click", "fireworks",
              "vacuum_cleaner", "washing_machine", "clock_tick", "breathing", "wind", "rain"}
LOCALES = {"es-ES", "en-US", "pt-PT", "fr-FR", "it-IT", "de-DE"}


def download(url, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        return
    error = None
    for _ in range(3):
        try:
            with urllib.request.urlopen(url, timeout=45) as response:
                content = response.read()
            temporary = target.with_name(target.name + ".part")
            temporary.write_bytes(content)
            temporary.replace(target)
            return
        except Exception as caught:
            error = caught
    raise error


def esc50(root):
    root = root / "esc50"
    for name in ["meta/esc50.csv", "LICENSE", "README.md"]:
        download(ESC_URL + name, root / name)
    rows = [row for row in csv.DictReader((root / "meta/esc50.csv").read_text().splitlines())
            if row["category"] in CATEGORIES]
    assert len(rows) == 600, "Pinned corpus selection changed"

    def one(row):
        name = row["filename"]
        assert Path(name).name == name and name.endswith(".wav")
        target = root / "audio" / name
        download(ESC_URL + "audio/" + name, target)
        return {"path": "audio/" + name, "sha256": hashlib.sha256(target.read_bytes()).hexdigest()}

    hashes = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        for i, row in enumerate(pool.map(one, rows), 1):
            hashes.append(row)
            if i % 25 == 0:
                print(f"ESC-50: {i}/{len(rows)}", flush=True)
    (root / "download-provenance.json").write_text(json.dumps({
        "source": ESC_URL, "revision": ESC_REVISION, "license": "CC-BY-NC-3.0",
        "selection": "all five original folds, all 40 clips of each of 15 preselected categories",
        "modelThresholdsChanged": False, "files": hashes}, indent=2))


def massive(root):
    root = root / "massive"
    archive = root / "amazon-massive-dataset-1.0.tar.gz"
    download(MASSIVE_URL, archive)
    counts = {}
    with tarfile.open(archive, "r:gz") as source:
        for member in source:
            name = Path(member.name).name
            if not member.isfile() or name not in {"LICENSE"} | {lang + ".jsonl" for lang in LOCALES}:
                continue
            content = source.extractfile(member).read()
            if name == "LICENSE":
                (root / "LICENSE").write_bytes(content)
                continue
            rows = [json.loads(line) for line in content.decode().splitlines()]
            # Store test text and declared intent only; worker metadata is not needed.
            rows = [{key: row[key] for key in ["id", "locale", "partition", "intent", "utt", "annot_utt"]}
                    for row in rows if row["partition"] == "test"]
            counts[name] = len(rows)
            (root / name).write_text("\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n")
    assert len(counts) == 6 and (root / "LICENSE").exists()
    (root / "download-provenance.json").write_text(json.dumps({
        "source": MASSIVE_URL, "license": "CC-BY-4.0",
        "archiveSha256": hashlib.sha256(archive.read_bytes()).hexdigest(),
        "selection": "all test-partition rows of the six supported locales", "counts": counts}, indent=2))
    print("MASSIVE:", counts, flush=True)


def fleurs(root):
    root = root / "fleurs"
    root.mkdir(parents=True, exist_ok=True)
    download(FLEURS_URL + "README.md", root / "README.md")

    def language(config):
        target = root / config
        target.mkdir(parents=True, exist_ok=True)
        download(FLEURS_URL + f"data/{config}/test.tsv", target / "test.tsv")
        metadata = {}
        for line in (target / "test.tsv").read_text().splitlines():
            row = line.split("\t")
            metadata[row[1]] = {"id": row[0], "rawReference": row[2], "reference": row[3], "samples": int(row[5])}
        url = FLEURS_URL + f"data/{config}/audio/test.tar.gz"
        results = []
        # Iterate the immutable archive order, with no selection by model score.
        with urllib.request.urlopen(url, timeout=60) as response, tarfile.open(fileobj=response, mode="r|gz") as archive:
            for member in archive:
                name = Path(member.name).name
                if not member.isfile() or not name.endswith(".wav"):
                    continue
                assert name in metadata and member.size < 20 * 1024 * 1024
                content = archive.extractfile(member).read()
                (target / name).write_bytes(content)
                results.append({**metadata[name], "language": config.split("_")[0],
                                "path": config + "/" + name, "sha256": hashlib.sha256(content).hexdigest()})
                if len(results) == 10:
                    break
        assert len(results) == 10
        print("FLEURS:", config, len(results), flush=True)
        return results

    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = [row for result in pool.map(language, ["es_419", "en_us", "pt_br", "fr_fr", "it_it", "de_de"]) for row in result]
    (root / "manifest.json").write_text(json.dumps({"source": FLEURS_URL, "license": "CC-BY-4.0",
        "revision": FLEURS_REVISION, "selection": "first ten WAV archive members per language; original test split",
        "physicalMicrophone": False, "clips": rows}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", choices=["esc50", "massive", "fleurs"])
    parser.add_argument("--output", type=Path, default=Path("test-results/public-corpora"))
    args = parser.parse_args()
    {"esc50": esc50, "massive": massive, "fleurs": fleurs}[args.dataset](args.output)
