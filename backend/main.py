import os
import subprocess
import uuid
import shutil
import random
import tempfile
from pathlib import Path
from typing import Optional

import yaml
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from PIL import Image

app = FastAPI(title="YOLO Annotation Platform")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── In-memory store ────────────────────────────────────────────────────────────
datasets: dict[str, dict] = {}          # dataset_id → dataset info
thumbnail_cache_dir = Path(tempfile.mkdtemp(prefix="yolo_thumbs_"))

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

# ── Pydantic models ────────────────────────────────────────────────────────────
class ImportRequest(BaseModel):
    path: str

class BBox(BaseModel):
    class_id: int
    x_center: float
    y_center: float
    width: float
    height: float

class LabelsPayload(BaseModel):
    labels: list[BBox]

class ClassDef(BaseModel):
    id: int
    name: str

class ClassesPayload(BaseModel):
    classes: list[ClassDef]

class ExportRequest(BaseModel):
    train_ratio: float = 0.8
    output_path: str
    dataset_name: str

# ── Helpers ────────────────────────────────────────────────────────────────────

def scan_dataset(base_path: Path) -> tuple[list[dict], Path, Path]:
    """Return (image_records, images_dir, labels_dir).
    Supports Structure A (images/ + labels/) and Structure B (flat folder).
    """
    images_dir = base_path / "images"
    labels_dir = base_path / "labels"

    if images_dir.exists() and images_dir.is_dir():
        # Structure A
        label_root = labels_dir if labels_dir.exists() else base_path
    else:
        # Structure B – flat
        images_dir = base_path
        label_root = base_path

    records = []
    for p in sorted(images_dir.iterdir()):
        if p.suffix.lower() in IMAGE_EXTS:
            label_file = label_root / (p.stem + ".txt")
            records.append({
                "filename": p.name,
                "image_path": str(p),
                "label_path": str(label_file),
                "has_label": label_file.exists(),
            })
    return records, images_dir, label_root


def parse_yolo_txt(label_path: str) -> list[dict]:
    path = Path(label_path)
    if not path.exists():
        return []
    labels = []
    for line in path.read_text().splitlines():
        parts = line.strip().split()
        if len(parts) == 5:
            labels.append({
                "class_id": int(parts[0]),
                "x_center": float(parts[1]),
                "y_center": float(parts[2]),
                "width": float(parts[3]),
                "height": float(parts[4]),
            })
    return labels


def write_yolo_txt(label_path: str, labels: list[BBox]) -> None:
    path = Path(label_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        f"{b.class_id} {b.x_center:.6f} {b.y_center:.6f} {b.width:.6f} {b.height:.6f}"
        for b in labels
    ]
    path.write_text("\n".join(lines) + ("\n" if lines else ""))


def ensure_thumbnail(dataset_id: str, image_path: str, filename: str) -> str:
    thumb_dir = thumbnail_cache_dir / dataset_id
    thumb_dir.mkdir(parents=True, exist_ok=True)
    thumb_path = thumb_dir / filename
    if not thumb_path.exists():
        try:
            with Image.open(image_path) as img:
                img.thumbnail((150, 150))
                img.save(str(thumb_path))
        except Exception:
            pass
    return str(thumb_path)


def count_bboxes(label_path: str) -> int:
    return len(parse_yolo_txt(label_path))


def get_dataset_or_404(dataset_id: str) -> dict:
    ds = datasets.get(dataset_id)
    if ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found")
    return ds


def find_image_record(ds: dict, image_name: str) -> dict:
    for rec in ds["images"]:
        if rec["filename"] == image_name:
            return rec
    raise HTTPException(status_code=404, detail="Image not found")


# ── Folder search ──────────────────────────────────────────────────────────────

@app.get("/api/find-folders")
def find_folders(name: str):
    home = Path.home()
    search_roots = [home / "Desktop", home / "Downloads", home / "Documents", home]
    results = []
    for root in search_roots:
        if not root.exists():
            continue
        candidate = root / name
        if candidate.exists() and candidate.is_dir():
            results.append(str(candidate))
    return {"paths": results}


# ── Native folder picker (macOS) ───────────────────────────────────────────────

@app.get("/api/pick-folder")
def pick_folder():
    try:
        result = subprocess.run(
            ["osascript", "-e", "POSIX path of (choose folder)"],
            capture_output=True, text=True, timeout=120,
        )
    except FileNotFoundError:
        raise HTTPException(status_code=501, detail="osascript not available (macOS only)")
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=408, detail="Folder picker timed out")

    if result.returncode != 0:
        # User cancelled
        raise HTTPException(status_code=204, detail="Cancelled")

    path = result.stdout.strip()
    return {"path": path}


# ── Dataset upload (drag-and-drop via HTML5 FileSystem API) ───────────────────

@app.post("/api/dataset/upload")
async def upload_dataset(
    name: str = Form(...),
    files: list[UploadFile] = File(...),
):
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")

    tmpdir = Path(tempfile.mkdtemp(prefix="yolo_upload_"))
    try:
        for f in files:
            # filename carries the relative path set by the frontend
            rel = f.filename or f.name
            dest = tmpdir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(await f.read())

        records, images_dir, labels_dir = scan_dataset(tmpdir)
        if not records:
            raise HTTPException(status_code=400, detail="No images found in uploaded folder")

        dataset_id = str(uuid.uuid4())
        image_metas = []
        for rec in records:
            ensure_thumbnail(dataset_id, rec["image_path"], rec["filename"])
            rec["bbox_count"] = count_bboxes(rec["label_path"]) if rec["has_label"] else 0
            image_metas.append(rec)

        labeled_count = sum(1 for r in image_metas if r["has_label"])

        classes: list[dict] = []
        classes_txt = tmpdir / "classes.txt"
        data_yaml  = tmpdir / "data.yaml"
        if classes_txt.exists():
            for i, line in enumerate(classes_txt.read_text().splitlines()):
                n = line.strip()
                if n:
                    classes.append({"id": i, "name": n})
        elif data_yaml.exists():
            try:
                data = yaml.safe_load(data_yaml.read_text())
                names = data.get("names", [])
                if isinstance(names, list):
                    classes = [{"id": i, "name": n} for i, n in enumerate(names)]
                elif isinstance(names, dict):
                    classes = [{"id": k, "name": v} for k, v in sorted(names.items())]
            except Exception:
                pass

        datasets[dataset_id] = {
            "id": dataset_id,
            "path": str(tmpdir),
            "name": name,
            "images": image_metas,
            "classes": classes,
            "images_dir": str(images_dir),
            "labels_dir": str(labels_dir),
        }

        return {
            "dataset_id": dataset_id,
            "images": image_metas,
            "stats": {
                "total": len(image_metas),
                "labeled": labeled_count,
                "unlabeled": len(image_metas) - labeled_count,
            },
        }
    except HTTPException:
        shutil.rmtree(tmpdir, ignore_errors=True)
        raise
    except Exception as e:
        shutil.rmtree(tmpdir, ignore_errors=True)
        raise HTTPException(status_code=500, detail=str(e))


# ── Dataset import ─────────────────────────────────────────────────────────────

@app.post("/api/dataset/import")
def import_dataset(req: ImportRequest):
    base_path = Path(req.path)
    if not base_path.exists():
        raise HTTPException(status_code=400, detail=f"Path does not exist: {req.path}")

    records, images_dir, labels_dir = scan_dataset(base_path)
    if not records:
        raise HTTPException(status_code=400, detail="No images found in the specified path")

    dataset_id = str(uuid.uuid4())

    # Build thumbnail for each image
    image_metas = []
    for rec in records:
        ensure_thumbnail(dataset_id, rec["image_path"], rec["filename"])
        bbox_count = count_bboxes(rec["label_path"]) if rec["has_label"] else 0
        rec["bbox_count"] = bbox_count
        image_metas.append(rec)

    labeled_count = sum(1 for r in image_metas if r["has_label"])

    # Try to load classes.txt / data.yaml
    classes: list[dict] = []
    classes_txt = base_path / "classes.txt"
    data_yaml = base_path / "data.yaml"
    if classes_txt.exists():
        for i, line in enumerate(classes_txt.read_text().splitlines()):
            name = line.strip()
            if name:
                classes.append({"id": i, "name": name})
    elif data_yaml.exists():
        try:
            data = yaml.safe_load(data_yaml.read_text())
            names = data.get("names", [])
            if isinstance(names, list):
                classes = [{"id": i, "name": n} for i, n in enumerate(names)]
            elif isinstance(names, dict):
                classes = [{"id": k, "name": v} for k, v in sorted(names.items())]
        except Exception:
            pass

    datasets[dataset_id] = {
        "id": dataset_id,
        "path": str(base_path),
        "name": base_path.name,
        "images": image_metas,
        "classes": classes,
        "images_dir": str(images_dir),
        "labels_dir": str(labels_dir),
    }

    return {
        "dataset_id": dataset_id,
        "images": image_metas,
        "stats": {
            "total": len(image_metas),
            "labeled": labeled_count,
            "unlabeled": len(image_metas) - labeled_count,
        },
    }


# ── Dataset list / delete ──────────────────────────────────────────────────────

@app.get("/api/datasets")
def list_datasets():
    result = []
    for ds in datasets.values():
        labeled = sum(1 for r in ds["images"] if r["has_label"])
        result.append({
            "id": ds["id"],
            "path": ds["path"],
            "name": ds["name"],
            "image_count": len(ds["images"]),
            "labeled_count": labeled,
        })
    return {"datasets": result}


@app.delete("/api/dataset/{dataset_id}")
def delete_dataset(dataset_id: str):
    get_dataset_or_404(dataset_id)
    del datasets[dataset_id]
    # clean thumbnails
    thumb_dir = thumbnail_cache_dir / dataset_id
    if thumb_dir.exists():
        shutil.rmtree(thumb_dir, ignore_errors=True)
    return {"status": "ok"}


# ── Image listing ──────────────────────────────────────────────────────────────

@app.get("/api/dataset/{dataset_id}/images")
def list_images(
    dataset_id: str,
    filter: Optional[str] = "all",
    search: Optional[str] = None,
):
    ds = get_dataset_or_404(dataset_id)
    images = ds["images"]

    if filter == "labeled":
        images = [r for r in images if r["has_label"]]
    elif filter == "unlabeled":
        images = [r for r in images if not r["has_label"]]

    if search:
        search_lower = search.lower()
        images = [r for r in images if search_lower in r["filename"].lower()]

    result = []
    for r in images:
        result.append({
            "filename": r["filename"],
            "has_label": r["has_label"],
            "bbox_count": r.get("bbox_count", 0),
            "thumbnail_url": f"/api/dataset/{dataset_id}/thumbnail/{r['filename']}",
        })
    return {"images": result}


# ── Serve image ────────────────────────────────────────────────────────────────

@app.get("/api/dataset/{dataset_id}/image/{image_name}")
def get_image(dataset_id: str, image_name: str):
    ds = get_dataset_or_404(dataset_id)
    rec = find_image_record(ds, image_name)
    path = Path(rec["image_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Image file not found on disk")
    return FileResponse(str(path))


@app.get("/api/dataset/{dataset_id}/thumbnail/{image_name}")
def get_thumbnail(dataset_id: str, image_name: str):
    ds = get_dataset_or_404(dataset_id)
    rec = find_image_record(ds, image_name)
    thumb_path = thumbnail_cache_dir / dataset_id / image_name
    if not thumb_path.exists():
        ensure_thumbnail(dataset_id, rec["image_path"], image_name)
    if not thumb_path.exists():
        # fallback: serve original
        return FileResponse(rec["image_path"])
    return FileResponse(str(thumb_path))


# ── Labels ─────────────────────────────────────────────────────────────────────

@app.get("/api/dataset/{dataset_id}/labels/{image_name}")
def get_labels(dataset_id: str, image_name: str):
    ds = get_dataset_or_404(dataset_id)
    rec = find_image_record(ds, image_name)
    labels = parse_yolo_txt(rec["label_path"])
    return {"labels": labels}


@app.post("/api/dataset/{dataset_id}/labels/{image_name}")
def save_labels(dataset_id: str, image_name: str, payload: LabelsPayload):
    ds = get_dataset_or_404(dataset_id)
    rec = find_image_record(ds, image_name)
    write_yolo_txt(rec["label_path"], payload.labels)
    # update in-memory record
    rec["has_label"] = len(payload.labels) > 0
    rec["bbox_count"] = len(payload.labels)
    return {"status": "ok", "count": len(payload.labels)}


# ── Classes ────────────────────────────────────────────────────────────────────

@app.get("/api/dataset/{dataset_id}/classes")
def get_classes(dataset_id: str):
    ds = get_dataset_or_404(dataset_id)
    return {"classes": ds["classes"]}


@app.post("/api/dataset/{dataset_id}/classes")
def update_classes(dataset_id: str, payload: ClassesPayload):
    ds = get_dataset_or_404(dataset_id)
    ds["classes"] = [c.dict() for c in payload.classes]
    return {"classes": ds["classes"]}


# ── Export ─────────────────────────────────────────────────────────────────────

@app.post("/api/dataset/{dataset_id}/export")
def export_dataset(dataset_id: str, req: ExportRequest):
    ds = get_dataset_or_404(dataset_id)
    images = ds["images"]

    output = Path(req.output_path) / req.dataset_name
    train_images_dir = output / "images" / "train"
    val_images_dir = output / "images" / "val"
    train_labels_dir = output / "labels" / "train"
    val_labels_dir = output / "labels" / "val"

    for d in [train_images_dir, val_images_dir, train_labels_dir, val_labels_dir]:
        d.mkdir(parents=True, exist_ok=True)

    # Only export images that have labels
    labeled = [r for r in images if r["has_label"]]
    random.shuffle(labeled)
    split = int(len(labeled) * req.train_ratio)
    train_set = labeled[:split]
    val_set = labeled[split:]

    def copy_pair(rec: dict, img_dir: Path, lbl_dir: Path) -> None:
        shutil.copy2(rec["image_path"], img_dir / rec["filename"])
        lbl_src = Path(rec["label_path"])
        if lbl_src.exists():
            shutil.copy2(str(lbl_src), lbl_dir / (Path(rec["filename"]).stem + ".txt"))

    for rec in train_set:
        copy_pair(rec, train_images_dir, train_labels_dir)
    for rec in val_set:
        copy_pair(rec, val_images_dir, val_labels_dir)

    # Write data.yaml
    class_names = [c["name"] for c in sorted(ds["classes"], key=lambda x: x["id"])]
    data_yaml = {
        "path": str(output),
        "train": "images/train",
        "val": "images/val",
        "nc": len(class_names),
        "names": class_names,
    }
    (output / "data.yaml").write_text(yaml.dump(data_yaml, default_flow_style=False))

    return {
        "status": "ok",
        "output_path": str(output),
        "train_count": len(train_set),
        "val_count": len(val_set),
    }


# ── Entry point ────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
