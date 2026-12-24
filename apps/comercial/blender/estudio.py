"""Modelos, materiais e luz do comercial. Unidade: centímetro. Z para cima, frente em -Y."""
import math
import os
from pathlib import Path

import bpy  # precisa vir antes do bmesh
import bmesh
from mathutils import Vector

ROOT = Path(__file__).parent.parent
CORAL, CORAL2, INDIGO = "#FF4E63", "#FF8A5B", "#5B6CFF"


def rgb(h, k=1.0):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) * k for x in c) + (1.0,)


def gpu():
    """Liga a placa de vídeo, se houver. CARCHECK_CPU=1 força o processador."""
    if not os.environ.get("CARCHECK_CPU"):
        p = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
            try:
                p.compute_device_type = kind
            except TypeError:
                continue
            p.refresh_devices()
            found = [d for d in p.devices if d.type == kind]
            if found:
                for d in p.devices:
                    d.use = d.type == kind
                print("placa:", kind, ", ".join(d.name for d in found), flush=True)
                return "GPU"
    print("placa: nenhuma, usando o processador", flush=True)
    return "CPU"


def reset(w=1080, h=1920, samples=64, pct=100):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device, c.samples, c.use_denoising, c.denoiser = gpu(), samples, True, "OPENIMAGEDENOISE"
    c.denoising_use_gpu = c.device == "GPU"
    c.use_adaptive_sampling, c.adaptive_threshold = True, 0.03
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 6, 2, 4, 4
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    c.seed = 7
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, pct
    s.render.use_persistent_data = True
    s.view_settings.view_transform = "Khronos PBR Neutral"
    s.world = bpy.data.worlds.new("mundo")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = rgb("#0A0D2A", 0.35)
    return s


# ---------- materiais ----------
def pbr(name, color, rough=0.5, metal=0.0, coat=0.0, coat_rough=0.1, bump=0.0, scale=900, emit=None, power=0.0, ior=1.5):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_rough
    b.inputs["IOR"].default_value = ior
    if emit:
        b.inputs["Emission Color"].default_value = rgb(emit)
        b.inputs["Emission Strength"].default_value = power
    if bump:
        co, no, bp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeTexNoise"), n.new("ShaderNodeBump")
        no.inputs["Scale"].default_value = scale / 100
        no.inputs["Detail"].default_value = 3
        bp.inputs["Strength"].default_value = bump
        bp.inputs["Distance"].default_value = 0.01
        l.new(co.outputs["Object"], no.inputs["Vector"])
        l.new(no.outputs["Fac"], bp.inputs["Height"])
        l.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m


def decal(name, path, color="#F3F4FF", rough=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgb(color)
    b.inputs["Roughness"].default_value = rough
    t = n.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(str(path))
    l.new(t.outputs["Alpha"], b.inputs["Alpha"])
    l.new(t.outputs["Color"], b.inputs["Base Color"])
    return m


def screen_mat(path, power=1.0):
    """Tela ligada: emite a captura real e ainda reflete o estúdio como vidro."""
    m = bpy.data.materials.new("tela")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    b.inputs["Roughness"].default_value = 0.08
    b.inputs["IOR"].default_value = 1.33
    t = n.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(str(path))
    t.interpolation = "Cubic"
    l.new(t.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = power
    return m


# ---------- malhas ----------
def rrect(w, h, r, seg=14):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def round_poly(corners, r, seg=10):
    """Arredonda um polígono convexo (anti-horário)."""
    pts, n = [], len(corners)
    for i, c in enumerate(corners):
        c = Vector(c)
        p, q = (Vector(corners[i - 1]) - c).normalized(), (Vector(corners[(i + 1) % n]) - c).normalized()
        a, b = c + p * r, c + q * r
        for k in range(seg + 1):
            t = k / seg
            pts.append(tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b))
    return pts


def _obj(name, me, mat, parent, bevel, segs):
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new("borda", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, segs, "ANGLE", math.radians(50)
        b.harden_normals = True
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(35))
    if parent:
        o.parent = parent
    return o


def prism(name, pts, d, mat, parent=None, bevel=0.0, segs=6, hole=None, uv=False):
    """Contorno no plano XY local, extrudado de z=0 a z=d. `hole` abre um furo passante."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, 0)) for x, y in pts]
    hi = [bm.verts.new((x, y, d)) for x, y in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    if hole:
        a = [bm.verts.new((x, y, 0)) for x, y in hole]
        b = [bm.verts.new((x, y, d)) for x, y in hole]
        assert len(hole) == n
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[j], a[i], b[i], b[j]))
            bm.faces.new((lo[j], lo[i], a[i], a[j]))
            bm.faces.new((hi[i], hi[j], b[j], b[i]))
    else:
        bm.faces.new(reversed(lo))
        bm.faces.new(hi)
    if uv:
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        x0, y0, w, h = min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
        L = bm.loops.layers.uv.new("uv")
        for f in bm.faces:
            for lp in f.loops:
                lp[L].uv = ((lp.vert.co.x - x0) / w, (lp.vert.co.y - y0) / h)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _obj(name, me, mat, parent, bevel, segs)


def box(name, size, at, mat, parent=None, bevel=0.0, segs=3):
    w, h, d = size
    o = prism(name, [(w / 2, h / 2), (-w / 2, h / 2), (-w / 2, -h / 2), (w / 2, -h / 2)], d, mat, parent, bevel, segs)
    o.location = (at[0], at[1], at[2] - d / 2)
    return o


def empty(name, parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


FRONT = (math.radians(90), 0, 0)  # contorno XY vira XZ; extrusão vai para -Y


# ---------- scanner (conceitual) ----------
def scanner(led=1.0):
    root = empty("scanner")
    shell = pbr("plastico", "#1B2042", 0.4, bump=0.10, scale=4500)
    satin = pbr("plastico-acetinado", "#0D1024", 0.32, coat=0.25, coat_rough=0.25)
    dark = pbr("preto-fosco", "#07080F", 0.6)
    gold = pbr("contato", "#E3B75E", 0.22, metal=1)
    W, H, D = 5.2, 3.1, 2.6
    # Corpo em duas metades com junta fina entre elas.
    half = D / 2 - 0.02
    for i, s in enumerate((-1, 1)):
        o = prism(f"corpo-{i}", rrect(W, H, 0.72, 18), half, shell, root, 0.3, 8)
        o.rotation_euler = FRONT if s < 0 else (math.radians(90), 0, math.radians(180))
        o.location = (0, s * 0.02, 0)
    core = prism("nucleo", rrect(W - 0.12, H - 0.12, 0.66, 18), D * 0.5, dark, root)
    core.rotation_euler, core.location = FRONT, (0, D * 0.25, 0)
    # Moldura rebaixada da face frontal.
    face = prism("face", rrect(W - 1.0, H - 1.0, 0.36, 14), 0.02, satin, root, 0.008, 2)
    face.rotation_euler, face.location = FRONT, (0, -D / 2 + 0.005, -0.02)
    logo = prism("logo", rrect(3.5, 1.75, 0.01, 1), 0.001, decal("serigrafia", ROOT / "assets/marca/serigrafia.png"), root, uv=True)
    logo.rotation_euler, logo.location = FRONT, (0, -D / 2 - 0.0165, -0.02)
    # Frisos laterais para segurar.
    for sx in (-1, 1):
        for k in range(5):
            r = box("friso", (0.05, 0.07, 1.1), (sx * (W / 2 + 0.005), -0.62 + 0.16 * k + (0.6 if k > 2 else 0), 0), satin, root, 0.02)
    # Pescoço.
    nz = H / 2 - 0.05
    neck = prism("pescoco", rrect(4.55, 2.12, 0.42, 14), 1.02, shell, root, 0.16, 6)
    neck.location = (0, 0, nz)
    # Dois LEDs na linha do ombro (coral e índigo).
    for sx, c, nm in ((-1, CORAL, "coral"), (1, INDIGO, "indigo")):
        rec = prism("led-berco", rrect(1.24, 0.2, 0.099, 10), 0.02, dark, root)
        rec.rotation_euler, rec.location = FRONT, (sx * 1.18, -1.05, nz + 0.42)
        g = prism(f"led-{nm}", rrect(1.12, 0.11, 0.054, 10), 0.03, pbr(f"led-{nm}", "#000000", 0.4, emit=c, power=3.2 * led), root)
        g.rotation_euler, g.location = FRONT, (sx * 1.18, -1.05, nz + 0.42)
    # Conector OBD2 (J1962 macho): capa trapezoidal, 16 contatos, chaveta central.
    def trap(k):
        t, b, h = 3.95 / 2 - k, 3.45 / 2 - k, 1.7 / 2 - k
        return round_poly([(t, h), (-t, h), (-b, -h), (b, -h)], 0.24 - k * 0.6, 10)

    pz = nz + 1.0
    plug = prism("capa", trap(0), 1.38, satin, root, 0.045, 4, hole=trap(0.17))
    plug.location = (0, 0, pz)
    base = prism("fundo", trap(0.1), 0.35, dark, root)
    base.location = (0, 0, pz)
    for sx in (-1, 1):
        box("chaveta", (1.28, 0.13, 1.0), (sx * 0.86, 0, pz + 0.66), dark, root, 0.02)
    for row in (0.36, -0.36):
        for i in range(8):
            box("pino", (0.17, 0.065, 0.95), ((i - 3.5) * 0.4, row, pz + 0.66), gold, root, 0.022)
    return root


# ---------- smartphone Android genérico ----------
def phone(shot, power=1.0, name="celular"):
    root = empty(name)
    frame = pbr("aluminio", "#2A2F52", 0.28, metal=1)
    glass = pbr("vidro-preto", "#020308", 0.05, coat=1, coat_rough=0.02)
    back = pbr("traseira", "#2B3166", 0.34, coat=0.6, coat_rough=0.2)
    W, H, T, R = 7.1, 15.03, 0.8, 0.98
    b = prism("aro", rrect(W, H, R, 20), T, frame, root, 0.09, 5)
    b.rotation_euler, b.location = FRONT, (0, T / 2, 0)
    g = prism("vidro", rrect(W - 0.1, H - 0.1, R - 0.05, 20), 0.05, glass, root, 0.03, 4)
    g.rotation_euler, g.location = FRONT, (0, -T / 2 + 0.02, 0)
    k = prism("costas", rrect(W - 0.12, H - 0.12, R - 0.06, 20), 0.05, back, root, 0.03, 4)
    k.rotation_euler, k.location = (math.radians(90), 0, math.radians(180)), (0, T / 2 - 0.02, 0)
    s = prism("tela", rrect(W - 0.34, H - 0.34, R - 0.17, 20), 0.001, screen_mat(shot, power), root, uv=True)
    s.rotation_euler, s.location = FRONT, (0, -T / 2 - 0.0315, 0)
    for dz, h in ((2.6, 1.7), (0.7, 0.9)):
        box("botao", (0.1, 0.26, h), (W / 2 + 0.01, 0, dz), frame, root, 0.04)
    for i in range(3):
        ring = prism("lente-aro", rrect(1.36, 1.36, 0.679, 14), 0.14, frame, root, 0.04, 3)
        ring.rotation_euler, ring.location = (math.radians(90), 0, math.radians(180)), (W / 2 - 1.2, T / 2 + 0.01, H / 2 - 1.35 - i * 1.65)
        ln = prism("lente", rrect(1.12, 1.12, 0.559, 14), 0.15, glass, root, 0.02, 2)
        ln.rotation_euler, ln.location = ring.rotation_euler, ring.location
    return root


# ---------- luz e câmera ----------
def area(at, to, size, power, color="#FFFFFF", vis=False):
    d = bpy.data.lights.new("luz", "AREA")
    d.shape, d.size, d.size_y = "RECTANGLE", size[0], size[1]
    d.energy, d.color = power, rgb(color)[:3]
    o = bpy.data.objects.new("luz", d)
    bpy.context.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = vis
    return o


def studio(floor=-1.6, glow="#333A78", glow_power=1.0, k=1.0, center=2.0):
    """Fundo marinho com brilho índigo atrás do produto. O piso acetinado some no fundo, sem horizonte.
    `k` aumenta o cenário junto com o produto (1 = scanner; 3 = celular)."""
    if floor is not None:
        m = pbr(f"piso{k}", "#0B0E2A", 0.2, coat=0.3, coat_rough=0.12)
        n, l = m.node_tree.nodes, m.node_tree.links
        co, mp, gr, ra = (n.new(x) for x in ("ShaderNodeTexCoord", "ShaderNodeMapping", "ShaderNodeTexGradient", "ShaderNodeValToRGB"))
        gr.gradient_type = "SPHERICAL"
        mp.inputs["Scale"].default_value = (1 / (13 * k), 1 / (13 * k), 1)
        ra.color_ramp.interpolation = "EASE"
        ra.color_ramp.elements[1].position = 0.75
        l.new(co.outputs["Object"], mp.inputs[0]); l.new(mp.outputs[0], gr.inputs[0]); l.new(gr.outputs[1], ra.inputs[0])
        l.new(ra.outputs[0], n["Principled BSDF"].inputs["Alpha"])
        prism("piso", [(300, 300), (-300, 300), (-300, -300), (300, -300)], 0.01, m).location = (0, 0, floor - 0.01)
    w = bpy.data.materials.new("fundo")
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    n.clear()
    co, mp, gr, ra, em, ou = (n.new(x) for x in ("ShaderNodeTexCoord", "ShaderNodeMapping", "ShaderNodeTexGradient", "ShaderNodeValToRGB", "ShaderNodeEmission", "ShaderNodeOutputMaterial"))
    gr.gradient_type = "SPHERICAL"
    r = 1 / (11.5 * k)
    mp.inputs["Scale"].default_value = (r, r * 0.85, 0)
    ra.color_ramp.interpolation = "EASE"
    ra.color_ramp.elements[0].color = rgb("#0A0C1C")
    ra.color_ramp.elements[1].color = rgb(glow)
    em.inputs[1].default_value = glow_power
    l.new(co.outputs["Object"], mp.inputs[0]); l.new(mp.outputs[0], gr.inputs[0]); l.new(gr.outputs[1], ra.inputs[0])
    l.new(ra.outputs[0], em.inputs[0]); l.new(em.outputs[0], ou.inputs[0])
    b = prism("fundo", [(300, 300), (-300, 300), (-300, -300), (300, -300)], 0.01, w)
    b.rotation_euler, b.location = FRONT, (0, 24 * k, center)
    return b


def camera(at, to, lens=85, fstop=None, focus=None):
    s = bpy.context.scene
    d = bpy.data.cameras.new("cam")
    d.lens, d.sensor_fit, d.sensor_height, d.sensor_width = lens, "HORIZONTAL", 24, 24
    o = bpy.data.objects.new("cam", d)
    bpy.context.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    if fstop:
        d.dof.use_dof = True
        d.dof.focus_distance = (Vector(focus or to) - Vector(at)).length
        d.dof.aperture_fstop = fstop
    s.camera = o
    return o


def render(path):
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
