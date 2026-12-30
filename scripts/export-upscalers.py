# SPDX-License-Identifier: MIT
# SPDX-FileCopyrightText: 2026 Lucas Van De Weerd
# /// script
# requires-python = ">=3.11"
# dependencies = ["torch", "spandrel", "onnx", "onnxruntime", "numpy"]
# ///
"""The upscaling models of src/handlers/upscaleOnnx.ts as ONNX files.
Usage: uv run scripts/export-upscalers.py <folder with the published weights> <output folder>

Each file is compared with PyTorch at two picture sizes, neither the one it was traced at, and
the script stops when any value differs by more than half a step of 8-bit colour."""

import pathlib, sys
import numpy as np
import onnxruntime as ort
import torch
from spandrel import ModelLoader

MODELS = {
    "general-4x.onnx": "realesr-general-x4v3.pth",
    "web-photo-4x.onnx": "4xNomosWebPhoto_RealPLKSR.safetensors",
    "art-4x.onnx": "realesr-animevideov3.pth",
    "text-2x.onnx": "2x_Text2HD_v.1-RealPLKSR.pth",
}
source, target = map(pathlib.Path, sys.argv[1:3])
target.mkdir(parents=True, exist_ok=True)

for name, weights in MODELS.items():
    model = ModelLoader(device="cpu").load_from_file(source / weights).model.eval()
    torch.onnx.export(
        model, torch.rand(1, 3, 64, 64), target / name, opset_version=17, dynamo=False,
        input_names=["image"], output_names=["enlarged"],
        dynamic_axes={"image": {2: "h", 3: "w"}, "enlarged": {2: "H", 3: "W"}},
    )
    session = ort.InferenceSession(target / name, providers=["CPUExecutionProvider"])
    for h, w in [(48, 80), (120, 72)]:
        image = torch.rand(1, 3, h, w)
        with torch.no_grad():
            expected = model(image).numpy()
        got = session.run(None, {"image": image.numpy()})[0]
        assert got.shape == expected.shape, (name, got.shape, expected.shape)
        worst = float(np.abs(got - expected).max())
        assert worst < 0.5 / 255, (name, worst)
        print(name, (h, w), "->", got.shape[2:], f"largest difference {worst:.1e}")
