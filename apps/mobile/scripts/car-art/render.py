"""Desenha um carro no Blender (Cycles), com fundo transparente.

Uso: python render.py <carro> <pasta> [--colors preto,prata] [--width 1440] [--samples 96] [--h 0.008]
Grava também <carro>.npz (malha e câmera) para o desenho em raio-X.
"""

import argparse
import json
import math
import os
import time

import bpy
import numpy as np

from cars import CARS
from shape import Car, lamp_cover, mesh, wheel

YAW, PITCH, FOV = 0.66, 0.235, math.radians(22)
RATIO = 461 / 720

# nome: (cor linear, metálico, rugosidade do fundo)
PAINTS = {
    "branco": ((0.80, 0.80, 0.78), 0.0, 0.45),
    "prata": ((0.56, 0.58, 0.60), 0.75, 0.34),
    "cinza": ((0.115, 0.125, 0.14), 0.7, 0.32),
    "preto": ((0.004, 0.004, 0.005), 1.0, 0.25),
    "vermelho": ((0.36, 0.005, 0.008), 0.65, 0.32),
    "azul": ((0.010, 0.055, 0.26), 0.85, 0.32),
    "verde": ((0.010, 0.075, 0.042), 0.85, 0.34),
    "marrom": ((0.085, 0.040, 0.022), 0.6, 0.34),
    "bege": ((0.46, 0.38, 0.27), 0.65, 0.36),
    "amarelo": ((0.75, 0.40, 0.01), 0.0, 0.4),
}


def to_b(v):
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def add(name, v, f, n, mats, marks=None):
    me = bpy.data.meshes.new(name)
    v, n, f = to_b(v).astype(np.float32), to_b(n).astype(np.float32), f.astype(np.int32)
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(n)
    for k, d in (marks or {}).items():
        me.attributes.new(k, "FLOAT", "POINT").data.foreach_set("value", d.astype(np.float32))
    me.materials.append(mats)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def principled(nt, **kw):
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    for k, v in kw.items():
        b.inputs[k.replace("_", " ")].default_value = (*v, 1) if isinstance(v, tuple) else v
    return b


def simple(name, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    b = principled(nt, **kw)
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(b.outputs[0], o.inputs[0])
    return m


def math_node(nt, op, a, b=None):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = op
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        elif v is not None:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


# cor, metálico, rugosidade, verniz, luz própria
LOOKS = {
    "gap": ((0.004, 0.004, 0.005), 0, 0.7, 0, 0),
    "plastic": ((0.012, 0.012, 0.014), 0, 0.42, 0, 0),
    "gloss": ((0.005, 0.005, 0.006), 0, 0.12, 0.5, 0),
    "dark": ((0.005, 0.005, 0.006), 0, 0.6, 0, 0),
    "mesh": ((0.035, 0.035, 0.04), 0.5, 0.3, 0, 0),
    "chrome": ((0.85, 0.86, 0.88), 1, 0.08, 0, 0),
    "glass": ((0.003, 0.004, 0.006), 0, 0.015, 0, 0),
    "reflector": ((0.05, 0.053, 0.06), 1, 0.25, 0, 0),
    "lens": ((0.75, 0.80, 0.85), 0, 0.03, 1, 0.35),
    "led": ((1.0, 1.0, 1.0), 0, 0.2, 0, 2.2),
    "amber": ((0.42, 0.11, 0.015), 0, 0.2, 1, 0),
    "red": ((0.38, 0.004, 0.008), 0, 0.08, 1, 0.15),
    "plate": ((0.50, 0.51, 0.53), 0, 0.4, 0, 0),
}


def body_material(spec):
    """Um material só: a tinta por baixo e cada desenho por cima, cortado pela distância."""
    m = bpy.data.materials.new("lataria")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    attr = {}

    def get(name):
        if name not in attr:
            a = nt.nodes.new("ShaderNodeAttribute")
            a.attribute_name = name
            attr[name] = a.outputs["Fac"]
        return attr[name]

    color = nt.nodes.new("ShaderNodeRGB")
    values = [nt.nodes.new("ShaderNodeValue") for _ in range(4)]
    now = [color.outputs[0], *(v.outputs[0] for v in values)]
    values[2].outputs[0].default_value = 1.0
    values[3].outputs[0].default_value = 0.0

    def over(look, inside):
        for i, value in enumerate(LOOKS[look]):
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "FLOAT" if i else "RGBA"
            a, b, out = (2, 3, 0) if i else (6, 7, 2)
            nt.links.new(inside, mix.inputs[0])
            nt.links.new(now[i], mix.inputs[a])
            mix.inputs[b].default_value = value if i else (*value, 1)
            now[i] = mix.outputs[out]

    def less(name, t=0.0):
        return math_node(nt, "LESS_THAN", get(name), t)

    for i in range(len(spec["seams"]) + 1):
        over("gap", math_node(nt, "LESS_THAN", math_node(nt, "ABSOLUTE", get(f"s{i}")), 0.0032))
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Position"], sep.inputs[0])
    px, pz, py = sep.outputs
    wide = math_node(nt, "ABSOLUTE", pz)
    for ax in spec["axles"]:  # caixas de roda
        dx, dy = math_node(nt, "SUBTRACT", px, ax), math_node(nt, "SUBTRACT", py, spec["wheel_r"])
        r2 = math_node(nt, "ADD", math_node(nt, "MULTIPLY", dx, dx), math_node(nt, "MULTIPLY", dy, dy))
        if "arch_trim" in spec:  # moldura preta da caixa de roda
            lip = math_node(nt, "LESS_THAN", r2, (spec["arch"] + spec["arch_trim"]) ** 2)
            over("plastic", math_node(nt, "MULTIPLY", lip, math_node(nt, "GREATER_THAN", wide, 0.7)))
        near = math_node(nt, "LESS_THAN", r2, (spec["arch"] + 0.003) ** 2)
        over("dark", math_node(nt, "MULTIPLY", near, math_node(nt, "GREATER_THAN", wide, 0.48)))
    if "bed" in spec:
        b0, b1, bz, _ = spec["bed"]
        c = math_node(nt, "MULTIPLY", math_node(nt, "GREATER_THAN", px, b1 - 0.012), math_node(nt, "LESS_THAN", px, b0 + 0.004))
        over("plastic", math_node(nt, "MULTIPLY", c, math_node(nt, "LESS_THAN", wide, bz + 0.012)))
    if "skirt" in spec:
        over("plastic", math_node(nt, "LESS_THAN", py, spec["skirt"]))
    over("gloss", less("trim"))
    over("glass", less("glass"))
    over("dark", less("black"))
    if "chrome_ring" in spec:
        over("chrome", less("grille", spec["chrome_ring"]))
    over("dark", less("grille"))
    slat = math_node(nt, "LESS_THAN", math_node(nt, "FRACT", math_node(nt, "MULTIPLY", py, spec.get("slats", 55))), 0.45)
    over("mesh", math_node(nt, "MULTIPLY", slat, math_node(nt, "MAXIMUM", less("grille", -0.004), less("black", -0.01))))
    over("chrome", less("chrome"))
    over("reflector", less("lamp", 0.004))
    for name in ("bulb", "fog"):
        over("chrome", less(name))
        over("lens", less(name, -0.010))
    over("led", less("drl"))
    over("amber", less("turn"))
    over("red", less("tail"))
    over("plate", less("plate"))
    b = principled(nt, Coat_Roughness=0.02, Coat_IOR=1.6)
    for i, name in enumerate(("Base Color", "Metallic", "Roughness", "Coat Weight", "Emission Strength")):
        nt.links.new(now[i], b.inputs[name])
    nt.links.new(now[0], b.inputs["Emission Color"])
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(b.outputs[0], o.inputs[0])
    return m, (color.outputs[0], values[0].outputs[0], values[1].outputs[0])


def cover_material():
    m = bpy.data.materials.new("lente")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    gloss = nt.nodes.new("ShaderNodeBsdfGlossy")
    gloss.inputs["Roughness"].default_value = 0.01
    fres = nt.nodes.new("ShaderNodeFresnel")
    fres.inputs[0].default_value = 1.5
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(fres.outputs[0], mix.inputs[0])
    nt.links.new(clear.outputs[0], mix.inputs[1])
    nt.links.new(gloss.outputs[0], mix.inputs[2])
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(mix.outputs[0], o.inputs[0])
    return m


def frame_camera(points):
    """Câmera que enquadra o carro com a mesma folga em todos."""
    d = np.array([math.cos(PITCH) * math.cos(YAW), math.sin(PITCH), math.cos(PITCH) * math.sin(YAW)])
    right = np.cross([0, 1, 0], d)
    right /= np.linalg.norm(right)
    up = np.cross(d, right)
    target, dist = points.mean(0), 12.0
    tan = math.tan(FOV / 2)
    for _ in range(40):
        q = points - target
        depth = dist - q @ d
        sx, sy = (q @ right) / depth / tan * RATIO, (q @ up) / depth / tan
        cx, cy = (sx.max() + sx.min()) / 2, (sy.max() + sy.min()) / 2
        target = target + right * cx * dist * tan / RATIO + up * cy * dist * tan
        dist *= max(sx.max() - sx.min(), sy.max() - sy.min()) / 2 / 0.965
    return target + d * dist, target


def softbox(name, at, aim, size, strength, color=(1, 1, 1)):
    """Painel de luz que apaga nas bordas: o reflexo na lataria sai macio."""
    from mathutils import Vector

    bpy.ops.mesh.primitive_plane_add(size=1)
    ob = bpy.context.object
    ob.scale = (*size, 1)
    ob.location = (at[0], -at[2], at[1])
    a = Vector((aim[0], -aim[2], aim[1]))
    ob.rotation_euler = (a - ob.location).to_track_quat("Z", "Y").to_euler()
    ob.visible_camera = False
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    fade = 1.0
    for axis in (0, 1):
        edge = math_node(nt, "SUBTRACT", 1.0, math_node(nt, "POWER", math_node(nt, "MULTIPLY", math_node(nt, "ABSOLUTE", sep.outputs[axis]), 2.0), 2.5))
        fade = math_node(nt, "MULTIPLY", math_node(nt, "MAXIMUM", edge, 0.0), fade)
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*color, 1)
    nt.links.new(math_node(nt, "MULTIPLY", fade, strength), e.inputs[1])
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], o.inputs[0])
    ob.data.materials.append(m)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("car")
    ap.add_argument("out")
    ap.add_argument("--colors", default=",".join(PAINTS))
    ap.add_argument("--width", type=int, default=1440)
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--h", type=float, default=0.008)
    ap.add_argument("--view", default="")
    a = ap.parse_args()
    global YAW, PITCH
    if a.view:
        YAW, PITCH = map(float, a.view.split(","))
    os.makedirs(a.out, exist_ok=True)
    t0 = time.time()
    spec = CARS[a.car]
    car = Car(spec)
    v, f, n, marks = mesh(car, a.h)
    cover = lamp_cover(car, v, f, n, marks)
    w = wheel(spec, max(0.004, a.h / 2))
    print("malha", len(v), round(time.time() - t0, 1), "s", flush=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mat, paint = body_material(spec)
    add("corpo", v, f, n, mat, marks)
    add("lente", *cover, cover_material())
    parts = {
        "tyre": simple("pneu", Base_Color=(0.011, 0.011, 0.012), Roughness=0.62),
        "rim": simple("aro", Base_Color=(0.62, 0.63, 0.65), Metallic=1.0, Roughness=0.24, Coat_Weight=0.5),
        "disc": simple("disco", Base_Color=(0.25, 0.25, 0.26), Metallic=1.0, Roughness=0.35),
    }
    placed = {k: [] for k in parts}
    for side in (1, -1):
        for i, ax in enumerate(spec["axles"]):
            for k, (p, fc, nn) in w.items():
                q, m2, f2 = p.copy(), nn.copy(), fc
                if side < 0:
                    q[:, 2] *= -1
                    m2[:, 2] *= -1
                    f2 = fc[:, ::-1]
                q += [ax, spec["wheel_r"], side * spec["track"]]
                add(f"{k}{side}{i}", q, f2, m2, parts[k])
                placed[k].append((q, f2, m2))

    pts = np.concatenate([v[::20], *(p[::20] for p, _, _ in placed["tyre"])])
    eye, target = frame_camera(pts)
    save = {"eye": eye, "target": target, "fov": math.degrees(FOV), "v": v, "f": f, "n": n, **{f"m_{k}": d for k, d in marks.items()}}
    for k, items in placed.items():
        off = np.cumsum([0] + [len(p) for p, _, _ in items])
        save[f"{k}_v"] = np.concatenate([p for p, _, _ in items])
        save[f"{k}_n"] = np.concatenate([m for _, _, m in items])
        save[f"{k}_f"] = np.concatenate([fc + o for (_, fc, _), o in zip(items, off)])
    np.savez(os.path.join(a.out, f"{a.car}.npz"), **save)
    if a.colors == "nenhuma":  # só a malha, para o raio-X
        return

    from mathutils import Vector

    cam = bpy.data.cameras.new("cam")
    cam.sensor_fit = "VERTICAL"
    cam.angle = FOV
    ob = bpy.data.objects.new("cam", cam)
    bpy.context.collection.objects.link(ob)
    ob.location = (eye[0], -eye[2], eye[1])
    look = Vector((target[0], -target[2], target[1])) - ob.location
    ob.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
    sc.camera = ob

    # chão que só recebe a sombra
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.is_shadow_catcher = True

    softbox("teto", (0.0, 5.0, 0.3), (0, 0, 0), (7.5, 3.2), 4.5)
    softbox("lado", (0.5, 1.9, 6.5), (0, 0.7, 0), (9.0, 1.6), 7.0)
    softbox("frente", (7.5, 2.0, 0.8), (1.5, 0.7, 0), (4.5, 1.6), 6.0)
    softbox("contra", (-5.0, 3.2, -4.5), (0, 0.9, 0), (4, 2.0), 9, (0.72, 0.80, 1.0))
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    # claro em cima e escuro no horizonte: a lateral escura não fica lavada
    nt = world.node_tree
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"], sep.inputs[0])
    up = math_node(nt, "ADD", math_node(nt, "MULTIPLY", math_node(nt, "MAXIMUM", sep.outputs[2], 0.0), 0.75), 0.10)
    nt.nodes["Background"].inputs[0].default_value = (0.80, 0.86, 1.0, 1)
    nt.links.new(up, nt.nodes["Background"].inputs[1])
    sc.world = world

    sc.render.engine = "CYCLES"
    sc.cycles.samples = a.samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.render.film_transparent = True
    sc.render.resolution_x = a.width
    sc.render.resolution_y = round(a.width * RATIO)
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.render.use_persistent_data = True
    for name in a.colors.split(","):
        rgb, metal, rough = PAINTS[name]
        paint[0].default_value = (*rgb, 1)
        paint[1].default_value = metal
        paint[2].default_value = rough
        sc.render.filepath = os.path.abspath(os.path.join(a.out, f"{a.car}_{name}.png"))
        t = time.time()
        bpy.ops.render.render(write_still=True)
        print(name, round(time.time() - t, 1), "s", flush=True)


main()
