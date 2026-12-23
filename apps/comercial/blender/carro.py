"""Carro genérico (o mesmo sedã do Raio-X do app), painel e porta OBD2."""
import json
from PIL import Image, ImageDraw
from estudio import *
from estudio import _obj
from mathutils import Euler

C = ROOT / "assets/carro"
WHEELS, WHEEL_Y = (1.36, -1.29), 0.315


def _mesh(name, d, mat, k):
    p, i = d["p"], d["i"] or list(range(len(d["p"]) // 3))
    v = [(p[j] * k, -p[j + 2] * k, p[j + 1] * k) for j in range(0, len(p), 3)]
    f = [tuple(i[j : j + 3]) for j in range(0, len(i), 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    if d["uv"]:
        L = me.uv_layers.new(name="uv")
        for lp in me.loops:
            a = lp.vertex_index * 2
            L.data[lp.index].uv = d["uv"][a : a + 2]
    me.validate()
    o = _obj(name, me, mat, None, 0, 0)
    return o


def paint(kind, lamps=1.0, k=1.0):
    m = bpy.data.materials.new("pintura-" + kind)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    def tex(k, cs):
        t = n.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(str(C / f"{kind}-{k}.png")); t.image.colorspace_settings.name = cs; return t
    mul = n.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs[0].default_value = 1
    l.new(tex("map", "sRGB").outputs[0], mul.inputs[6]); mul.inputs[7].default_value = rgb("#5A6296")
    l.new(mul.outputs[2], b.inputs["Base Color"])
    l.new(tex("emissiveMap", "sRGB").outputs[0], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 6 * lamps
    b.inputs["Metallic"].default_value = 0.75
    b.inputs["Roughness"].default_value = 0.34
    b.inputs["Coat Weight"].default_value = 1
    b.inputs["Coat Roughness"].default_value = 0.03
    if kind == "lower":
        # Caixa de roda: recorta a lataria em volta de cada eixo.
        def op(o, x, y, z=0.0):
            q = n.new("ShaderNodeMath"); q.operation = o
            for i, v in enumerate((x, y)):
                if isinstance(v, (int, float)): q.inputs[i].default_value = v
                else: l.new(v, q.inputs[i])
            return q.outputs[0]
        xyz = n.new("ShaderNodeSeparateXYZ"); l.new(n.new("ShaderNodeTexCoord").outputs["Object"], xyz.inputs[0])
        side = op("GREATER_THAN", op("ABSOLUTE", xyz.outputs[1], 0), 0.45 * k)
        cut = None
        for ax in WHEELS:
            dx, dz = op("SUBTRACT", xyz.outputs[0], ax * k), op("SUBTRACT", xyz.outputs[2], WHEEL_Y * k)
            r = op("POWER", op("ADD", op("MULTIPLY", dx, dx), op("MULTIPLY", dz, dz)), 0.5)
            c = op("LESS_THAN", r, 0.365 * k)
            cut = op("ADD", cut, c) if cut else c
        l.new(op("SUBTRACT", 1, op("MULTIPLY", cut, side)), b.inputs["Alpha"])
    return m


def car(k=1.0, lamps=1.0):
    d = json.loads((C / "sedan.json").read_text())
    root = empty("carro")
    parts = [_mesh("lataria", d["lower"], paint("lower", lamps, k), k), _mesh("cabine", d["upper"], paint("upper", 0), k)]
    parts.append(box("miolo", (3.9 * k, 1.1 * k, 0.5 * k), (0, 0, 0.45 * k), pbr("preto-fosco", "#07080F", 0.6)))
    tyre, rim = pbr("pneu", "#0A0A0E", 0.7), pbr("roda", "#8A90B0", 0.25, metal=1)
    for i, w in enumerate(d["wheels"]):
        parts.append(_mesh(f"roda{i}", w, tyre if i % (len(d["wheels"]) // 4) == 0 else rim, k))
    for o in parts:
        o.parent = root
    return root


def mil_png():
    """Símbolo ISO da luz da injeção, traço próprio."""
    f = ROOT / "assets/marca/luz-injecao.png"
    k, o = 14, (1024, 1024)
    im = Image.new("L", (2048, 2048), 0); g = ImageDraw.Draw(im)
    P = lambda pts: [(o[0] + (x - 5) * k, o[1] + y * k) for x, y in pts]
    def line(pts, close=False):
        q = P(pts + ([pts[0]] if close else [])); g.line(q, fill=255, width=7 * k, joint="curve")
        for x, y in q: g.ellipse((x - 3.5 * k, y - 3.5 * k, x + 3.5 * k, y + 3.5 * k), fill=255)
    line([(-38, -22), (-16, -22), (-8, -30), (18, -30), (26, -20), (38, -20), (44, -12), (44, -2), (56, -2), (56, -14), (66, -14), (66, 28), (56, 28), (56, 16), (44, 16), (44, 24), (34, 36), (-10, 36), (-24, 22), (-38, 22)], True)
    line([(-38, 0), (-56, 0)]); line([(-56, -16), (-56, 18)]); line([(5, -30), (5, -44)]); line([(-14, -44), (24, -44)])
    im = im.resize((1024, 1024), Image.LANCZOS)
    out = Image.new("RGBA", im.size, (255, 255, 255, 0)); out.putalpha(im); out.save(f)
    return f


def glow_decal(name, path, color, power):
    m = decal(name, path, "#000000")
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Color"].default_value = rgb(color); b.inputs["Emission Strength"].default_value = power
    return m


def cluster(power=4.0):
    """Painel digital genérico, sem ponteiros: vidro preto, cobertura e a luz da injeção."""
    root = empty("painel")
    glass, soft = pbr("vidro-painel", "#04050C", 0.12, coat=1, coat_rough=0.05), pbr("vinil", "#15182C", 0.62, bump=0.5, scale=1400)
    g = prism("vidro", rrect(30, 11, 3, 16), 0.3, glass, root, 0.1, 3); g.rotation_euler = FRONT
    hood = prism("cobertura", rrect(36, 16, 5.5, 20), 13, soft, root, 0.8, 6, hole=rrect(31, 12, 3.4, 20)); hood.rotation_euler = FRONT; hood.location = (0, 1.5, 0.3)
    q = prism("luz-injecao", [(1.5, 1.5), (-1.5, 1.5), (-1.5, -1.5), (1.5, -1.5)], 0.001, glow_decal("mil", mil_png(), "#FF8A00", power), root, uv=True)
    q.rotation_euler, q.location = FRONT, (0, -0.33, 0.2)
    # Marcas neutras do mostrador digital, apagadas.
    for i in range(-14, 15):
        if abs(i) > 3:
            box("marca", (0.07, 0.01, 0.9 if i % 5 else 1.6), (i * 0.95, -0.32, -3.6), pbr("marca", "#000000", 0.5, emit="#6D78D8", power=0.35), root)
    return root


def wheel(root=None):
    r = empty("volante", root); m = pbr("couro", "#0C0E1C", 0.5, bump=0.4, scale=1800)
    bpy.ops.mesh.primitive_torus_add(major_radius=18.5, minor_radius=1.5, major_segments=96, minor_segments=24); o = bpy.context.object
    o.data.materials.append(m); o.parent = r; o.rotation_euler = FRONT; bpy.ops.object.shade_smooth()
    return r


def port():
    """Porta OBD2 do carro (J1962 fêmea) sob o painel. Boca voltada para -Y."""
    root = empty("porta"); vin = pbr("vinil", "#15182C", 0.62, bump=0.5, scale=1400); dk = pbr("preto-fosco", "#07080F", 0.6)
    def trap(k):
        t, b, h = 4.0 / 2 + k, 3.5 / 2 + k, 1.78 / 2 + k
        return round_poly([(t, h), (-t, h), (-b, -h), (b, -h)], 0.26 + max(k, 0) * 0.5, 10)
    def outer(w, h):  # retângulo com o mesmo número de pontos do contorno
        return rrect(w, h, 1.2, 10)
    p = prism("placa", outer(26, 13), 0.5, vin, root, 0.12, 4, hole=trap(0.5)); p.rotation_euler = FRONT; p.location = (0, 0.5, 0)
    s = prism("boca", trap(0.42), 1.9, pbr("plastico-porta", "#1D2140", 0.45), root, 0.06, 3, hole=trap(0.02)); s.rotation_euler = FRONT; s.location = (0, 1.6, 0)
    f = prism("fundo", trap(0.3), 0.2, dk, root); f.rotation_euler = FRONT; f.location = (0, 1.7, 0)
    t = prism("lingua", rrect(3.1, 1.0, 0.12, 6), 1.3, pbr("plastico-porta", "#1D2140", 0.45), root, 0.04, 3); t.rotation_euler = FRONT; t.location = (0, 1.5, 0)
    for z in (0.28, -0.28):
        for i in range(8):
            box("fenda", (0.2, 0.02, 0.1), ((i - 3.5) * 0.37, 0.2, z), dk, root)
    return root


def xray(k=1.0, fault="cyl1", shell=1.0):
    """Raio-X do app: carroceria de vidro e mecânica à mostra; `fault` acende em âmbar."""
    d = json.loads((C / "sedan.json").read_text())
    root = empty("raio-x")
    m = bpy.data.materials.new("fantasma"); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    lw, ra, em, tr, mx, ou = (n.new(x) for x in ("ShaderNodeLayerWeight", "ShaderNodeValToRGB", "ShaderNodeEmission", "ShaderNodeBsdfTransparent", "ShaderNodeMixShader", "ShaderNodeOutputMaterial"))
    lw.inputs[0].default_value = 0.22
    ra.color_ramp.elements[0].color = (0.02 * shell,) * 3 + (1,); ra.color_ramp.elements[1].color = (0.7 * shell,) * 3 + (1,)
    em.inputs[0].default_value = rgb("#5B86FF"); em.inputs[1].default_value = 1.5
    l.new(lw.outputs[1], ra.inputs[0]); l.new(ra.outputs[0], mx.inputs[0]); l.new(tr.outputs[0], mx.inputs[1]); l.new(em.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], ou.inputs[0])
    for a in ("lower", "upper"):
        o = _mesh("casca", d[a], m, k); o.parent = root; o.visible_shadow = False
    groups = {}
    for q in json.loads((C / "raiox.json").read_text()):
        if q["a"] < 0.9 or q["ty"] == "ShaderMaterial" or q["n"] in ("exhaustPipe-x",):
            continue
        groups.setdefault("#FF9A10" if q["n"] == fault else q["c"], []).append(q)
    for c, qs in groups.items():
        p, i, off = [], [], 0
        for q in qs:
            j = q["i"] or range(len(q["p"]) // 3); i += [v + off for v in j]; p += q["p"]; off += len(q["p"]) // 3
        hot = c == "#FF9A10"
        o = _mesh("mec" + c, {"p": p, "i": i, "uv": None}, pbr("mec" + c, c, 0.35, metal=0.4, emit=c, power=14 if hot else 0.3), k); o.parent = root
    return root
