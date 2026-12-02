"""Smoke check: load MobileFaceNet and run one random 112x112 face through it."""

import os

import numpy as np
import onnxruntime as ort

MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "MobileFaceNet.onnx")

session = ort.InferenceSession(MODEL_PATH)
print("Inputs:", [i.name for i in session.get_inputs()])
print("Outputs:", [o.name for o in session.get_outputs()])
dummy_input = np.random.rand(1, 3, 112, 112).astype(np.float32)
output = session.run(None, {"input0": dummy_input})
print("Output shape:", np.array(output[0]).shape)
