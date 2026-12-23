"""Imagens da folha de direção de arte. Uso: python folha.py <saida> <escala%> <amostras> [nomes]"""
import math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from estudio import *
from carro import *

OUT, PCT, SPP, ONLY = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
T = ROOT / "assets/telas"
R = math.radians


def key_light(z=0, k=1.0, fill=True, floor_shine=True):
    """Principal macia no alto à esquerda, contraluz coral à direita e índigo à esquerda."""
    def L(at, size, p, c):
        o = area((at[0] * k, at[1] * k, at[2] * k + z), (0, 0, z), (size[0] * k, size[1] * k), p * k * k, c)
        o.visible_glossy = floor_shine or at[0] != 0
    L((-5, -9, 11), (9, 4), 4200, "#EEF0FF")
    L((0, 5, 12), (8, 1.6), 1900, "#C9D0FF")
    L((13, 5, 4), (1.4, 11), 620, CORAL)
    L((-13, 6, 3), (1.4, 11), 1300, INDIGO)
    if fill:
        L((5, -14, 3), (3, 9), 1100, "#FFFFFF")


def view(name, rot, cam_at, to=(0, 0, 0.75), lens=68, f=None, w=1400, h=1050, floor=-1.56):
    def go():
        reset(w, h, SPP, PCT)
        s = scanner()
        s.rotation_euler = [R(a) for a in rot]
        studio(floor)
        key_light()
        camera(cam_at, to, lens, f)
    return go


def heroi():
    reset(1080, 1350, SPP, PCT)
    s = scanner(); s.rotation_euler = (0, 0, R(-24))
    studio(-1.56); key_light()
    camera((0, -30, 6.5), (0, 0, 0.75), 88, 2.0, (0, -1.4, 0.3))


def celular():
    reset(1080, 1350, SPP, PCT)
    a = phone(T / "inicio.png"); a.location = (-2.4, 0, 7.6); a.rotation_euler = (R(-4), 0, R(20))
    b = phone(T / "falha.png", name="b"); b.location = (4.6, 6, 7.6); b.rotation_euler = (R(-4), 0, R(-158))
    studio(0, k=2.8, center=8); key_light(7, 2.8, False)
    area((22, -26, 26), (4.6, 6, 8), (4, 22), 26000, "#DDE2FF").visible_glossy = False
    camera((0, -62, 10), (1.0, 0, 7.2), 84)


def dupla():
    reset(1080, 1350, SPP, PCT)
    a = phone(T / "inicio.png"); a.location = (-1.7, 1.5, 7.55); a.rotation_euler = (R(-6), 0, R(14))
    s = scanner(); s.location = (4.0, -3.4, 1.56); s.rotation_euler = (0, 0, R(-22))
    studio(0, k=2.8, center=8); key_light(6, 2.8, False)
    area((24, -20, 20), (3, 0, 4), (3, 18), 5000, "#DDE2FF")
    camera((1.5, -60, 9), (0.9, 0, 6.4), 82, 2.8, (1, -2, 6))


def painel():
    reset(1080, 1350, SPP, PCT)
    bpy.context.scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.03
    cluster(1.5)
    w = wheel(); w.location = (0, -17, -9)
    area((0, -3, 0.4), (0, -20, -4), (5, 3), 260, "#FF8A00")
    area((-24, -6, 26), (0, 0, 6), (3, 26), 16000, INDIGO); area((20, -10, 26), (4, 0, 6), (16, 3), 9000, "#AEB8FF")
    camera((10, -34, 8), (0.3, 0, 0.4), 84, 1.4, (0, 0, 0.2))


def encaixe():
    reset(1080, 1350, SPP, PCT)
    p = port(); p.rotation_euler = (0, R(180), 0)
    s = scanner(); s.rotation_euler = (R(-90), 0, 0); s.location = (0, -5.0, 0)
    area((-7, -3, 15), (0, -3, 0), (9, 4), 5200, "#EEF0FF"); area((14, -6, 4), (0, -3, 0), (1.4, 9), 1500, CORAL); area((-13, -10, 2), (0, -2, 0), (2, 9), 2600, INDIGO)
    area((0, -9, 9), (0, 1, 2), (10, 2), 1500, "#8FA0FF")
    camera((12, -22, 21), (0.2, -2.8, 0.1), 62, 2.4, (0, -4, 1.3))


def carro():
    reset(1080, 1350, SPP, PCT)
    c = car(10); c.rotation_euler = (0, 0, R(-58))
    studio(0.0, k=3.4, center=9, glow_power=0.7)
    for at, to, sz, p, co in (((0, 10, 36), (0, 0, 8), (60, 1.6), 24000, "#DDE2FF"), ((46, 16, 12), (0, 0, 7), (2, 34), 9000, CORAL), ((-46, 22, 14), (0, 0, 7), (2, 40), 9000, INDIGO)):
        area(at, to, sz, p, co)
    camera((0, -100, 9), (0, 0, 7.5), 58)


J = {
    "painel": painel, "encaixe": encaixe, "carro": carro,
    "heroi": heroi,
    "v-frente": view("frente", (0, 0, 0), (0, -30, 1.2)),
    "v-34": view("34", (0, 0, 38), (0, -30, 8)),
    "v-lado": view("lado", (0, 0, 90), (0, -30, 1.2)),
    "v-costas": view("costas", (0, 0, 180), (0, -30, 1.2)),
    "v-conector": view("conector", (62, 0, 0), (0, -30, 3), (0, 0, 0.6), 84, floor=-3.2),
    "macro": view("macro", (58, 0, 24), (2, -17, 5), (0.3, -1.6, 1.6), 100, 1.6, floor=-4),
    "celular": celular,
    "dupla": dupla,
}
for n, f in (J.items() if __name__ == "__main__" else ()):
    if ONLY and n not in ONLY:
        continue
    f()
    render(OUT / f"{n}.png")
    print("ok", n, flush=True)
