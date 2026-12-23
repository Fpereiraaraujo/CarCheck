"""Animação das 8 cenas, quadro a quadro e sempre igual para o mesmo quadro.
Uso: python animacao.py <saida> <escala%> <amostras> <passo> <cena> [quadros separados por vírgula]
`passo` 1 = 30 quadros por segundo; 2 = 15 (prévia). Quadros já prontos são pulados, então dá para retomar."""
import json, random, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from estudio import *
from bpy_extras.object_utils import world_to_camera_view
from carro import *
from folha import key_light, T, R
import tempo

OUT, PCT, SPP, STEP, ONLY = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
FPS, SEQ = tempo.FPS, T / "seq"


# ---------- curvas ----------
def u(t, a, d):
    return min(1.0, max(0.0, (t - a) / d))


def out3(x):
    return 1 - (1 - x) ** 3


def in25(x):
    return x ** 2.5


def expo(t, k=3.0):
    """Aproximação exponencial, usada na câmera."""
    return 1 - math.exp(-k * max(t, 0))


def spring(t, w=11.0, z=0.62):
    """Mola: passa cerca de 8% do alvo e assenta."""
    if t <= 0:
        return 0.0
    d = w * math.sqrt(1 - z * z)
    return 1 - math.exp(-z * w * t) * (math.cos(d * t) + z * w / d * math.sin(d * t))


def soft(x):
    return x * x * (3 - 2 * x)


def mix(a, b, x):
    return tuple(p + (q - p) * x for p, q in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * x


def shake(t, at, amp):
    if t < at:
        return (0, 0, 0)
    e = amp * math.exp(-9 * (t - at))
    return (e * math.sin(71 * (t - at)), 0, e * math.sin(93 * (t - at) + 1.1))


def add(a, b):
    return tuple(p + q for p, q in zip(a, b))


# ---------- câmera e telas ----------
class Cam:
    def __init__(self, fstop):
        self.o = camera((0, -50, 10), (0, 0, 0), 80, fstop, (0, 0, 0))

    def set(self, at, to, lens, focus=None):
        at, to = Vector(at), Vector(to)
        self.o.location = at
        self.o.rotation_euler = (to - at).to_track_quat("-Z", "Y").to_euler("XYZ", self.o.rotation_euler)
        self.o.data.lens = lens
        self.o.data.dof.focus_distance = (Vector(focus or to) - at).length


def tela(root):
    m = next(o for o in root.children if o.name.startswith("tela")).data.materials[0]
    return m, next(n for n in m.node_tree.nodes if n.type == "TEX_IMAGE")


def sequence(root, name, count):
    """Troca a captura do app a cada quadro. Devolve a função que escolhe a imagem."""
    _, tex = tela(root)
    imgs = [bpy.data.images.load(str(SEQ / f"{name}-{i:02d}.jpg")) for i in range(count)]
    def show(i):
        tex.image = imgs[max(0, min(count - 1, int(i)))]
    return show


def emission(name):
    return bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]


# ---------- cenas: cada uma devolve (função do tempo, objetos animados, valores animados, troca de imagem) ----------
def c1(D):
    cluster(1.0)
    bpy.context.scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.05
    w = wheel(); w.location = (0, -17, -9)
    glow = area((0, -3, 0.4), (0, -20, -4), (5, 3), 420, "#FF8A00")
    area((-24, -6, 26), (0, 0, 6), (3, 26), 22000, INDIGO)
    b = area((20, -10, 26), (4, 0, 6), (16, 3), 14000, "#AEB8FF")
    cam, lamp = Cam(1.6), emission("mil")

    def at(t):
        on = 0.0 if t < 0.1 else (1.0 if t < 0.24 else 0.18 if t < 0.34 else 1.0)
        on *= 1 + 0.12 * math.sin(t * 7.5) * u(t, 0.5, 0.4)
        dive = in25(u(t, D - 0.62, 0.62))
        lamp.default_value = 1.8 * on * (1 + 2.2 * dive); glow.data.energy = 460 * on * (1 + 3 * dive)
        b.location = (20 - 3.5 * t, -10, 26)
        p = expo(t, 0.75)
        pos = mix(mix((13.5, -43, 12.5), (6.2, -30, 6.2), p), (0.1, -5.2, 0.3), dive)
        to = mix(mix((0.6, 0, -1.6), (0.1, 0, -0.1), p), (0, 0, 0.2), dive)
        cam.set(add(pos, shake(t, 0.1, 0.28)), to, 62, (0, 0, 0.2))
    return at, [cam.o, b], [(lamp, "default_value"), (glow.data, "energy")], None


def c2(D):
    s = scanner(); studio(-1.9, center=1.5); key_light(1)
    rnd = random.Random(7); m = pbr("faisca", "#000000", emit="#FF9A2E", power=14)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); b = bpy.context.object; b.data.materials.append(m); b.location = (0, 0, -90)
    sp = []
    for _ in range(280):
        o = b.copy(); bpy.context.collection.objects.link(o)
        sp.append((o, rnd.uniform(0, 6.283), rnd.uniform(2.2, 5.6), rnd.uniform(-1.6, 3.4), rnd.uniform(0.012, 0.042), rnd.uniform(0, 0.42), rnd.uniform(2.6, 4.6), (rnd.uniform(-2.3, 2.3), rnd.uniform(-1.2, 1.2), rnd.uniform(-1.4, 2.6))))
    flash = area((0, -7, 2), (0, 0, 0.8), (3, 3), 0, "#FF9A2E"); flash.visible_glossy = False
    cam = Cam(2.2); eL, eR = emission("led-coral"), emission("led-indigo")

    def at(t):
        g = spring(t - 0.42, 9.5, 0.66)
        s.scale = [max(0.001, g)] * 3
        turn = out3(u(t, 0.4, 2.9))
        s.rotation_euler = (R(mix(-24, -5, turn)), R(mix(14, 0, turn)), R(-26 - 334 * turn + 24 * soft(u(t, 1.7, 2.3))))
        s.location = (0, 0, 0.62 + 0.09 * math.sin(t * 2.2))
        e = 1.0 if t > 1.5 else 0.0 if t < 1.3 else 0.5
        eL.default_value = 3.6 * e * (1 + 0.2 * math.sin(t * 5)); eR.default_value = 3.6 * e * (1 + 0.2 * math.sin(t * 5 + 1.5))
        flash.data.energy = 5200 * math.exp(-((t - 0.5) / 0.2) ** 2)
        for o, a, r, z, k, d, w, to in sp:
            q = out3(u(t, d * 0.25, 0.5)); back = in25(u(t, 0.32 + d, 0.62))
            ang = a + w * t; rr = r * q
            orb = (rr * math.cos(ang), rr * math.sin(ang) * 0.8, 0.9 + z * q)
            o.location = mix(orb, add(to, (0, 0, 0.6)), back)
            o.scale = [max(1e-4, k * (1 - back ** 3) * (1 + 2.4 * math.exp(-t * 7)))] * 3
        p = expo(t, 1.25); leave = in25(u(t, D - 0.32, 0.32))
        pos = mix(mix((0, -22, 2.4), (1.6 * math.sin(t * 0.7), -34.5 + 5.5 * soft(u(t, 1.5, 2.4)), 5.6 - 1.4 * u(t, 1.5, 2.4)), p), (0, -30, 19), leave)
        cam.set(add(pos, shake(t, 0.52, 0.16)), mix((0, 0, 0.8), (0, 0, 6.5), leave), 82, (0, -1.4, 0.8))
    return at, [cam.o, s] + [x[0] for x in sp], [(flash.data, "energy"), (eL, "default_value"), (eR, "default_value")], None


CLICK = 1.12


def c3(D):
    p = port(); p.rotation_euler = (0, R(180), 0)
    s = scanner(); s.rotation_euler = (R(-90), 0, 0)
    f = phone(T / "conexao1.png", 1.25); f.scale = [0.62] * 3
    show = sequence(f, "conexao", 26)
    area((-7, -3, 15), (0, -3, 0), (9, 4), 5200, "#EEF0FF"); area((14, -6, 4), (0, -3, 0), (1.4, 9), 1500, CORAL); area((-13, -10, 2), (0, -2, 0), (2, 9), 2600, INDIGO)
    area((-14, -26, 4), (0, -12, -4), (3, 12), 1600, INDIGO).visible_glossy = False
    cam = Cam(8); eL, eR = emission("led-coral"), emission("led-indigo")

    def at(t):
        far = out3(u(t, 0.0, 0.62)); push = in25(u(t, 0.62, CLICK - 0.62))
        y = mix(mix(-13.0, -5.6, far), -2.9, push)
        if t > CLICK:
            y -= 0.16 * math.exp(-13 * (t - CLICK)) * math.sin(38 * (t - CLICK))
        s.location = (0, y, 0.25 * (1 - push) * math.sin(t * 6))
        s.rotation_euler = (R(-90), R(9 * (1 - far)), R(5 * (1 - push) * math.cos(t * 4)))
        on = spring(t - CLICK - 0.06, 16, 0.5)
        eL.default_value = 6.5 * on * (1 + 0.25 * math.sin(t * 9)); eR.default_value = 6.5 * on * (1 + 0.25 * math.sin(t * 9 + 1.6))
        g = spring(t - 1.45, 8.5, 0.68)
        f.location = mix((3.6, -25, -7.5), (1.1, -13.5, -2.7 + 0.08 * math.sin(t * 2)), g)
        f.rotation_euler = (R(mix(-64, -34, g)), 0, R(mix(34, 6, g) + 1.2 * math.sin(t * 1.4)))
        d = soft(u(t, 1.35, 1.25)); leave = in25(u(t, D - 0.36, 0.36)); w = out3(u(t, 0, 0.5))
        a = mix((9.5, -27, 24), (7.5, -21, 21.5), expo(t, 1.6)); pos = mix(a, (3.2 - 0.5 * (t - 2.6), -36.5 + 1.0 * (t - 2.6), 21), d)
        to = mix(mix((-7, -2, 1), (0.1, -2.8, 0.2), w), (0.9, -11.2 - 0.9 * soft(u(t, 2.3, 2.1)), -2.3), d)
        lens = mix(66, 84 + 17 * soft(u(t, 2.3, 2.1)), d) * (1 + 0.075 * math.exp(-7 * max(0, t - CLICK)) * (t >= CLICK))
        cam.set(add(mix(pos, (1.6, -27, 8), leave), shake(t, CLICK, 0.22)), to, lens, mix((0, -4, 1), (1.1, -12.5, -2), d))
    return at, [cam.o, s, f], [(eL, "default_value"), (eR, "default_value")], lambda t: show((t - 1.75) * 11.0)


def c4(D):
    a = phone(T / "falha.png", 1.25)
    m, tex = tela(a); n, l = m.node_tree.nodes, m.node_tree.links
    tex.image = bpy.data.images.load(str(SEQ / "falha.jpg")); co, mp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping")
    l.new(co.outputs["UV"], mp.inputs[0]); l.new(mp.outputs[0], tex.inputs[0])
    H = 1950 / 3800; mp.inputs["Scale"].default_value = (1, H, 1); off = mp.inputs["Location"]
    studio(0, k=2.8, center=8); key_light(7, 2.8, False); cam = Cam(5.6)
    w1, w2 = tempo.when(3, 3), tempo.when(3, 7)  # "entenda", "significam"

    def at(t):
        g = spring(t, 7.6, 0.7); out = in25(u(t, D - 0.4, 0.4))
        a.location = (0, 0, mix(5.4, 8.4, g) + 0.1 * math.sin(t * 1.9))
        a.rotation_euler = (R(mix(-34, -8, g) + 0.8 * math.sin(t * 1.3)), 0, R(mix(-78, 17, g) - 31 * soft(u(t, 0.9, 3.3)) + 102 * out))
        roll = 330 * out3(u(t, w1 - 0.1, 0.8)) + 250 * out3(u(t, w2 + 0.25, 0.85))
        off.default_value = (0, 1 - H - roll / 3800, 0)
        z = soft(u(t, 0.5, 1.3)); k = expo(t, 1.4)
        cam.set((2.2 * math.sin(t * 0.6), mix(-66, -49.5, k) + 1.0 * t * 0.5, mix(17, 12, k)), (0, 0, mix(9.4, 10.3 - 1.3 * soft(u(t, 2.3, 1.9)), z)), mix(104, 121 + 13 * soft(u(t, 2.3, 1.9)), z), (0, -1, 9))
    return at, [cam.o, a], [(off, "default_value")], None


def c5(D):
    a = phone(T / "aovivo2.png", 1.25); show = sequence(a, "aovivo", 40)
    studio(0, k=2.8, center=8); key_light(7, 2.8, False); cam = Cam(5.6)
    next(o for o in bpy.data.objects if o.type == "LIGHT").visible_glossy = False  # sem clarão quando a tela deita

    def at(t):
        g = spring(t, 7.6, 0.7); fall = in25(u(t, D - 0.5, 0.5))
        a.location = (0, 0, mix(8.0, 8.4, g) + 0.1 * math.sin(t * 1.9 + 1) - 3.2 * fall)
        a.rotation_euler = (R(mix(-8, -7, g) - 58 * fall), 0, R(mix(88, -19, g) + 30 * soft(u(t, 0.9, 3.4))))
        z = soft(u(t, 0.5, 1.6)); k = expo(t, 1.4)
        cam.set((-2.4 + 1.4 * t, mix(-58, -50, k), mix(9, 12.5, k) + 9 * fall), (0, 0, mix(9.6, 10.9, z) + 0.7 * soft(u(t, 1.9, 2.2)) - 5 * fall), mix(108, 128, z) + 20 * soft(u(t, 1.9, 2.2)) - 46 * fall, (0, -1, 9))
    return at, [cam.o, a], [], lambda t: show((t - 0.35) * 11.0)


def c6(D):
    a = phone(T / "raiox.png", 1.1)
    c = xray(3.7); c2 = c
    studio(0, k=2.6, center=6); key_light(5, 2.4, False, floor_shine=False)
    up = area((0, 0, 0.9), (0, 0, 9), (6, 12), 160, INDIGO); up.visible_glossy = False
    cam, hot = Cam(8), emission("mec#FF9A10"); w = tempo.when(5, 7)  # "região"
    glass = next(n for n in bpy.data.materials["fantasma"].node_tree.nodes if n.type == "VALTORGB").color_ramp.elements
    rest = [m.node_tree.nodes["Principled BSDF"].inputs for m in bpy.data.materials if m.name.startswith("mec#") and m.name != "mec#FF9A10"]
    rest = [(q["Base Color"], tuple(q["Base Color"].default_value), q["Emission Strength"], q["Emission Strength"].default_value) for q in rest]
    bpy.data.materials["mec#FF9A10"].node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = rgb("#FF8200")
    lit = bpy.data.objects.new("brasa", bpy.data.lights.new("brasa", "POINT")); bpy.context.collection.objects.link(lit); lit.visible_glossy = False; lit.data.color, lit.data.shadow_soft_size = rgb("#FF9A2E")[:3], 0.3
    o = next(o for o in bpy.data.objects if o.name.startswith("mec#FF9A10")); mid = sum((Vector(b) for b in o.bound_box), Vector()) / 8

    def at(t):
        g = spring(t - 0.12, 6.4, 0.72); down = out3(u(t, 0, 0.45))
        a.rotation_euler = (R(-90), 0, R(mix(-6, 16, down) + 1.5 * t)); a.location = (0, 0, mix(2.4, 0.41, down))
        c.scale = [max(0.001, g)] * 3; c.location = (0, 0.5, mix(0.6, 4.1, g) + 0.1 * math.sin(t * 2))
        c.rotation_euler = (0, 0, R(-250 + 206 * expo(t, 1.15) / expo(w, 1.15) if t < w else -44 + 26 * soft(u(t, w - 0.6, D - w + 0.6)) - 26 * soft(0.6 / (D - w + 0.6))))
        on = spring(t - w, 12, 0.5) * (1 + 0.22 * math.sin((t - w) * 7))
        hot.default_value = 0.4 + 5.5 * on; lit.data.energy = 420 * max(0, on)
        dim = soft(u(t, w - 0.2, 0.6))  # o resto do motor escurece e só o cilindro 1 fica aceso
        for base, c0, e, e0 in rest:
            base.default_value = mix(c0, (0.03 + 0.10 * c0[0], 0.045 + 0.10 * c0[1], 0.14 + 0.16 * c0[2], 1.0), dim); e.default_value = e0 * (1 - 0.8 * dim)
        clear = 1 - 0.62 * soft(u(t, w - 0.35, 0.7))  # a lataria some um pouco para mostrar o motor
        glass[0].color = (0.02 * clear,) * 3 + (1,); glass[1].color = (0.7 * clear,) * 3 + (1,)
        up.data.energy = 160 + 1500 * math.exp(-((t - 0.35) / 0.28) ** 2)
        k = expo(t, 1.3); z = soft(u(t, w - 0.55, 1.2)); leave = in25(u(t, D - 0.35, 0.35))
        bpy.context.view_layer.update(); hit = o.matrix_world @ mid; lit.location = hit + Vector((0, 0, 0.9)); near = soft(u(t, w - 0.3, 1.9))
        pos = mix(mix((0, -38, 33), (2.2 * math.sin(t * 0.5), -50, 21), k), (hit.x * 0.7, -45, 19), z)
        to = mix(mix((0, 0, 1.5), (0.2, 0, 3.9), k), tuple(hit * (0.3 + 0.45 * near) + Vector((0, 0, 2.4 - 1.5 * near))), z)
        cam.set(add(add(pos, (0, -8 * leave, 9 * leave)), shake(t, w, 0.1)), to, mix(76, 80, z) + 46 * near, mix((0, -2, 5), tuple(hit), z))
    at.mark = lambda: world_to_camera_view(bpy.context.scene, cam.o, o.matrix_world @ mid)
    return at, [cam.o, a, c, lit], [(hot, "default_value"), (up.data, "energy"), (lit.data, "energy"), (glass[0], "color"), (glass[1], "color")] + [(x[j], "default_value") for x in rest for j in (0, 2)], None


def c7(D):
    # Os três celulares abrem em leque e giram como um carrossel: cada tela passa pela frente uma vez.
    ph = [(phone(T / f"{n}.png", 1.25, n), k * 120) for n, k in (("alertas", 0), ("manutencao", 1), ("historico", -1))]
    studio(0, k=3, center=8); key_light(7, 3, False); cam = Cam(9)
    t1, t2 = tempo.when(6, 3) - 0.12, tempo.when(6, 8) - 0.05  # "cuidar" e "tomar"

    def at(t):
        out = in25(u(t, D - 0.4, 0.4)); turn = 120 * (spring(t - t1, 6.6, 0.74) + spring(t - t2, 6.6, 0.74))
        for i, (a, k) in enumerate(ph):
            g = spring(t - (0, 0.30, 0.42)[i], 7.4, 0.7); ang = R((k * min(g, 1.04) if i else 0) - turn - 5 * math.sin(t * 1.3))
            x, y = 6.1 * math.sin(ang), 2.6 - 4.7 * math.cos(ang); fl = 0.1 * math.sin(t * 1.8 + i * 1.7)
            if i == 0:
                y, z, pitch = mix(-22, y, g), mix(1.5, 8.2, g), mix(-70, -4, g)
            else:
                z, pitch = 8.0, -4; a.scale = [max(0.001, min(1.0, 1.25 * g))] * 3
            a.location = (x * (1 + 1.4 * out), y, z + fl); a.rotation_euler = (R(pitch), 0, R(-23 * math.sin(ang) * (1 + out)))
        k = expo(t, 1.3)
        cam.set((3.0 * math.sin(t * 0.55 - 0.6), mix(-56, -71, k) + 1.6 * t, mix(16, 11, k)), (0, 0, 7.5), 87 + 6 * out, (0, -2.5, 8))
    return at, [cam.o] + [p[0] for p in ph], [], None


def c8(D):
    a = phone(T / "inicio.png", 1.25); s = scanner()
    studio(0, k=2.8, center=8); key_light(6, 2.8, False)
    area((24, -20, 20), (3, 0, 4), (3, 18), 5000, "#DDE2FF").visible_glossy = False
    cam = Cam(5); eL, eR = emission("led-coral"), emission("led-indigo")
    LAND = 0.62

    def at(t):
        g = out3(u(t, 0, 0.7))
        a.location = (-1.9, mix(-1.5, 1.5, g), 7.55); a.rotation_euler = (R(-6), 0, R(mix(8, 14, g) + 1.0 * math.sin(t * 0.9)))
        fall = in25(u(t, 0.1, LAND - 0.1)); hop = 0
        if t > LAND:
            hop = 0.75 * math.exp(-6 * (t - LAND)) * abs(math.sin(10.5 * (t - LAND)))
        s.scale = [1.25] * 3; s.location = (3.7, -4.2, mix(17, 1.95, fall) + hop)
        s.rotation_euler = (R(12 * (1 - fall)), R(-16 * (1 - fall) + 5 * hop), R(mix(-200, -22, out3(u(t, 0.1, 1.2))) + 1.2 * math.sin(t * 0.9)))
        on = spring(t - LAND - 0.1, 14, 0.5)
        eL.default_value = 3.6 * on * (1 + 0.18 * math.sin(t * 4)); eR.default_value = 3.6 * on * (1 + 0.18 * math.sin(t * 4 + 1.5))
        k = expo(t, 1.5)
        cam.set(add(mix((-2.4, -56, 13), (1.5, -66, 10), k), shake(t, LAND, 0.3)), mix((0, 0, 7), (0.8, 0, 5.0), k), 78 * (1 + 0.012 * t), (1, -2, 6))
    return at, [cam.o, a, s], [(eL, "default_value"), (eR, "default_value")], None


if __name__ == "__main__":
    i = int(ONLY[1:]) - 1
    F0, F1 = round(tempo.CUTS[i] * FPS), round(tempo.CUTS[i + 1] * FPS)
    n, D = F1 - F0, (F1 - F0) / FPS
    sc = reset(1080, 1920, SPP, PCT)
    sc.render.fps = FPS
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5  # obturador de 180 graus
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    at, objs, vals, swap = globals()[ONLY](D)
    marks = {}
    for f in range(-1, n + 1):  # grava um quadro-chave por quadro: o borrão sai do movimento real
        at(f / FPS)
        for o in objs:
            for p in ("location", "rotation_euler", "scale"):
                o.keyframe_insert(p, frame=f)
        cam = objs[0].data
        cam.keyframe_insert("lens", frame=f); cam.dof.keyframe_insert("focus_distance", frame=f)
        for b, p in vals:
            b.keyframe_insert(p, frame=f)
        if hasattr(at, "mark") and 0 <= f < n:
            bpy.context.view_layer.update(); q = at.mark(); marks[F0 + f] = [round(q.x * 1080, 1), round((1 - q.y) * 1920, 1)]
    OUT.mkdir(parents=True, exist_ok=True)
    if marks:
        (OUT / "marcador.json").write_text(json.dumps(marks))
    want = [int(x) for x in sys.argv[6].split(",")] if len(sys.argv) > 6 else [f for f in range(F0, F1) if f % STEP == 0]
    sc.render.image_settings.file_format = "PNG"
    for f in want:
        p = OUT / f"q-{f:04d}.png"
        if p.exists():
            continue
        sc.frame_set(f - F0)
        if swap:
            swap((f - F0) / FPS)
        render(p); print("ok", f, flush=True)
