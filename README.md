# mini_robo — YOLO Annotation Tool

A lightweight, local bounding box annotation tool for YOLO object detection datasets.

![screenshot placeholder](docs/screenshot.png)

---

## Features

- **Drag & drop import** — drop a dataset folder from Finder to import
- **Draw bounding boxes** — click and drag to create bounding boxes on images
- **Select & edit** — move and resize boxes with 8-handle resize controls
- **Delete boxes** — click the ✕ button or press `Delete` / `Backspace`
- **Multiple classes** — assign classes with number keys, add/edit/delete classes
- **Zoom & pan** — scroll to zoom, hold `Space` + drag to pan
- **YOLO export** — export labeled dataset with train/val split

---

## Requirements

- Python 3.10+
- Node.js 18+

---

## Getting Started

```bash
git clone https://github.com/henryliang3027/mini_robo.git
cd mini_robo
bash start.sh
```

Then open http://localhost:3000 in your browser.

`start.sh` will automatically:
1. Create a Python virtualenv and install backend dependencies
2. Install frontend npm packages
3. Start both servers

---

## Dataset Format

Supports two folder structures:

**Structure A — images/labels subfolders**
```
dataset/
├── images/
│   ├── 001.jpg
│   └── 002.jpg
└── labels/
    ├── 001.txt
    └── 002.txt
```

**Structure B — flat folder**
```
dataset/
├── 001.jpg
├── 001.txt
├── 002.jpg
└── 002.txt
```

Label files follow the YOLO format (one box per line):
```
<class_id> <x_center> <y_center> <width> <height>
```
All values are normalized to [0, 1].

---

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `W` | Draw tool |
| `Esc` | Select tool |
| `Delete` / `Backspace` | Delete selected box |
| `A` | Previous image |
| `D` | Next image |
| `1` – `9` | Select class |
| `Ctrl+S` / `Cmd+S` | Save labels |
| `Space` + drag | Pan canvas |
| Scroll | Zoom in/out |

---

## Tech Stack

| | |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Konva.js |
| Backend | FastAPI, Uvicorn, Pillow, PyYAML |
