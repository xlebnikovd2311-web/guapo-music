"""Run only after checking the license of the chosen pretrained weights."""
from pathlib import Path
import torch
from openunmix import umx
Path("public").mkdir(exist_ok=True)
net=umx(targets=["vocals"],pretrained=True).target_models["vocals"].cpu().eval()
example=torch.rand(1,2,2049,64)
with torch.no_grad():
    assert net(example).shape==example.shape
    torch.onnx.export(net,example,"public/vocals.onnx",input_names=["input"],output_names=["vocals"],opset_version=17,dynamo=False)