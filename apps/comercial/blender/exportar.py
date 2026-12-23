"""Salva os modelos 3D em .blend (com texturas dentro) e .glb. Uso: python exportar.py <pasta>"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from estudio import *
from carro import *

out = Path(sys.argv[1]).resolve(); out.mkdir(parents=True, exist_ok=True)
T = ROOT / "assets/telas"
for name, make in {"scanner-conceitual": scanner, "celular-generico": lambda: phone(T / "inicio.png"), "carro-raio-x": lambda: xray(3.7), "carro": lambda: car(3.7), "painel": cluster, "porta-obd2": port}.items():
    reset(); make(); bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(out / f"{name}.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(out / f"{name}.glb"), export_apply=True)
    print("ok", name, flush=True)
