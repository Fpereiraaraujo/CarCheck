"""Um quadro 9:16 por cena. Uso: python storyboard.py <saida> <escala%> <amostras> [nomes]"""
import random, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from estudio import *
from carro import *
from folha import key_light, T, R

OUT, PCT, SPP, ONLY = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]


def start():
    reset(1080, 1920, SPP, PCT)


def c1():
    start(); cluster(1.7)
    bpy.context.scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.05
    w = wheel(); w.location = (0, -17, -9)
    area((0, -3, 0.4), (0, -20, -4), (5, 3), 420, "#FF8A00")
    area((-24, -6, 26), (0, 0, 6), (3, 26), 22000, INDIGO); area((20, -10, 26), (4, 0, 6), (16, 3), 14000, "#AEB8FF")
    camera((9, -36, 9), (0.2, 0, -0.6), 62, 1.6, (0, 0, 0.2))


def c2():
    start(); s = scanner(); s.rotation_euler = (R(-6), R(5), R(-26)); s.location = (0, 0, 0.6)
    studio(-1.9, center=1.5); key_light(1)
    rnd = random.Random(7); m = pbr("faisca", "#000000", emit="#FF9A2E", power=14)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); b = bpy.context.object; b.data.materials.append(m); b.location = (0, 0, -90)
    for _ in range(420):
        t = rnd.random() ** 0.7; a = -2.4 + t * 6.2; r = 1.6 + 3.6 * t + rnd.gauss(0, 0.35)
        o = b.copy(); bpy.context.collection.objects.link(o)
        o.location = (r * math.cos(a), r * math.sin(a) * 0.8, 0.9 + (t - 0.4) * 4.2 + rnd.gauss(0, 0.45)); o.scale = [rnd.uniform(0.008, 0.032)] * 3
    camera((0, -33, 5.5), (0, 0, 0.7), 82, 1.8, (0, -1.4, 0.8))


def c3():
    start(); p = port(); p.rotation_euler = (0, R(180), 0)
    s = scanner(2); s.rotation_euler = (R(-90), 0, 0); s.location = (0, -2.9, 0)
    f = phone(T / "conexao1.png", 1.25); f.location = (1.3, -13.5, -2.7); f.rotation_euler = (R(-30), 0, R(8)); f.scale = [0.62] * 3
    area((-7, -3, 15), (0, -3, 0), (9, 4), 5200, "#EEF0FF"); area((14, -6, 4), (0, -3, 0), (1.4, 9), 1500, CORAL); area((-13, -10, 2), (0, -2, 0), (2, 9), 2600, INDIGO)
    area((-14, -26, 4), (0, -12, -4), (3, 12), 1600, INDIGO).visible_glossy = False
    camera((5, -38, 24), (0.7, -6.5, -1.5), 88, 8, (1.0, -9.5, -1))


def one(shot, yaw, pitch, cam, to, lens, f=None):
    def go():
        start(); a = phone(T / f"{shot}.png", 1.25); a.location = (0, 0, 8.4); a.rotation_euler = (R(pitch), 0, R(yaw))
        studio(0, k=2.8, center=8); key_light(7, 2.8, False)
        camera(cam, to, lens, f, (0, -1, 9))
    return go


def c6():
    start(); a = phone(T / "raiox.png", 1.1); a.rotation_euler = (R(-90), 0, R(16)); a.location = (0, 0, 0.41)
    c = xray(3.7); c.location = (0, 0.5, 4.2); c.rotation_euler = (0, 0, R(-38))
    studio(0, k=2.6, center=6); key_light(5, 2.4, False, floor_shine=False)
    area((0, 0, 0.9), (0, 0, 9), (6, 12), 160, INDIGO).visible_glossy = False
    camera((0, -50, 22), (0.3, 0, 4.2), 76, 8, (0, -2, 5))


def c7():
    start()
    for n, x, y, yaw in (("historico", -5.2, 5, 20), ("manutencao", 5.2, 5, -20), ("alertas", 0, -2, 0)):
        a = phone(T / f"{n}.png", 1.25, n); a.location = (x, y, 8.2 - (0 if y < 0 else 0.4)); a.rotation_euler = (R(-4), 0, R(yaw))
    studio(0, k=3, center=8); key_light(7, 3, False)
    camera((0, -70, 11), (0, 0, 7.0), 92)


def c8():
    start(); a = phone(T / "inicio.png", 1.25); a.location = (-1.9, 1.5, 7.55); a.rotation_euler = (R(-6), 0, R(14))
    s = scanner(); s.scale = [1.25] * 3; s.location = (3.7, -4.2, 1.95); s.rotation_euler = (0, 0, R(-22))
    studio(0, k=2.8, center=8); key_light(6, 2.8, False)
    area((24, -20, 20), (3, 0, 4), (3, 18), 5000, "#DDE2FF").visible_glossy = False
    camera((1.5, -66, 10), (0.8, 0, 5.0), 84, 5, (1, -2, 6))


J = {"c1": c1, "c2": c2, "c3": c3, "c4": one("falha", 22, -10, (0, -54, 12), (0, 0, 10.6), 116, 5.6), "c5": one("aovivo2", -20, -8, (0, -54, 11), (0, 0, 10.4), 114, 5.6), "c6": c6, "c7": c7, "c8": c8}
for n, f in J.items():
    if ONLY and n not in ONLY:
        continue
    f()
    if n == "c6":
        from bpy_extras.object_utils import world_to_camera_view as w2c
        bpy.context.view_layer.update(); s = bpy.context.scene
        o = next(o for o in bpy.data.objects if o.name.startswith("mec#FF9A10")); q = w2c(s, s.camera, o.matrix_world @ (sum((Vector(b) for b in o.bound_box), Vector()) / 8)); print("ok falha em", round(q.x * 1080), round((1 - q.y) * 1920))
    render(OUT / f"{n}.png"); print("ok", n, flush=True)
