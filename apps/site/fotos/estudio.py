"""Fotos do site feitas em estúdio 3D (Blender, Cycles). Rode uma por vez:

    COMERCIAL=<pasta apps/comercial> python estudio.py <foto> <saida.png> [escala%] [amostras]

fotos: lataria, lataria-alto, scanner, conjunto

Usa os modelos do comercial (branch claude/project-thread-p1jg5w). A câmera e o fundo da lataria são
os mesmos da radiografia ao vivo (src/lib/dive3d.ts, START e buildPrint): mudou lá, mude aqui.
"""

import os
import sys
from math import radians

sys.path.insert(0, os.path.join(os.environ["COMERCIAL"], "blender"))
from estudio import CORAL, INDIGO, ROOT, area, bpy, camera, phone, render, reset, rgb, scanner, studio
from carro import car

TELAS = ROOT / "assets/telas"
# largura, altura, giro do carro, câmera, alvo, lente
LATARIA = {
    "lataria": (2400, 1350, 30, (0, -100, 6), (0, 0, 11.5), 38),
    "lataria-alto": (1080, 1920, 34, (6, -100, 8), (9, 0, 13), 72),
}


def light(at, to, size, power, color, glossy=True):
    area(at, to, size, power, color).visible_glossy = glossy


def lataria(name, pct, samples):
    w, h, yaw, at, to, lens = LATARIA[name]
    reset(w, h, samples, pct)
    scene = bpy.context.scene
    scene.view_settings.view_transform = "Standard"
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.006, 0.008, 0.03, 1)
    car(10).rotation_euler = (0, 0, radians(-yaw))
    studio(0.0, k=3.4, center=9, glow_power=1.12)
    for m in bpy.data.materials:
        nodes = m.node_tree.nodes if m.use_nodes else []
        if m.name.startswith("fundo"):
            ramp = next(n for n in nodes if n.type == "VALTORGB").color_ramp.elements
            ramp[0].color, ramp[1].color = (0.0027, 0.0036, 0.0181, 1), (0.0145, 0.0195, 0.09, 1)
        elif m.name.startswith("piso"):
            nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.0022, 0.003, 0.014, 1)
        elif m.name.startswith("pintura"):
            next(n for n in nodes if n.type == "MIX").inputs[7].default_value = rgb("#7C8194")
            nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.3
    light((0, 8, 36), (0, 0, 8), (70, 3), 30000, "#E9ECFF")
    light((14, -62, 30), (5, 0, 5), (80, 3.4), 34000, "#D5DCFF")
    light((-20, -70, 10), (0, 0, 5), (60, 10), 9000, "#A9B2E0")
    light((-46, 22, 14), (0, 0, 7), (2, 40), 9000, "#8494FF")
    light((58, -6, 12), (12, 0, 6), (3, 34), 12000, "#C6CFFF")
    camera(at, to, lens)


def produto(w, h, pct, samples, k=1.0, z=0.0, tela=False):
    """Fundo transparente. Com celular em cena, as luzes não refletem na tela."""
    reset(w, h, samples, pct)
    scene = bpy.context.scene
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    for at, size, power, color, glossy in (
        ((-5, -9, 11), (9, 4), 4200, "#EEF0FF", not tela),
        ((0, 5, 12), (8, 1.6), 2400, "#C9D0FF", True),
        ((13, 5, 4), (1.4, 11), 500, CORAL, True),
        ((-13, 6, 3), (1.4, 11), 1300, INDIGO, not tela),
        ((5, -14, 3), (3, 9), 900, "#FFFFFF", not tela),
    ):
        x, y, up = (a * k for a in at)
        light((x, y, up + z), (0, 0, z), (size[0] * k, size[1] * k), power * k * k, color, glossy)


def foto_scanner(pct, samples):
    produto(1400, 1400, pct, samples)
    scanner().rotation_euler = (0, 0, radians(-28))
    camera((0, -30, 8), (0, 0, 1.12), 92)


def conjunto(pct, samples):
    produto(1600, 1700, pct, samples, 2.8, 6, tela=True)
    a = phone(TELAS / "falha.png")
    a.location, a.rotation_euler = (-1.9, 1.5, 7.55), (radians(-6), 0, radians(16))
    s = scanner()
    s.location, s.rotation_euler = (4.1, -3.8, 1.56), (0, 0, radians(-24))
    light((24, -20, 20), (3, 0, 4), (3, 18), 5000, "#DDE2FF")
    camera((1.5, -60, 9), (0.9, 0, 7.3), 76)


if __name__ == "__main__":
    foto, saida = sys.argv[1:3]
    pct, samples = (int(a) for a in (sys.argv[3:] + ["100", "64"][len(sys.argv) - 3 :]))
    if foto in LATARIA:
        lataria(foto, pct, samples)
    else:
        {"scanner": foto_scanner, "conjunto": conjunto}[foto](pct, samples)
    render(saida)
