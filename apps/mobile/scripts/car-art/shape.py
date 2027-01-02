"""Modela um carro a partir de perfis (lado, frente e largura) como campo de distância.

Eixos em metros: x para a frente, y para cima, z para o lado direito; chão em y = 0 e eixo
dianteiro em x = 1,36, como em packages/car-xray, para a mecânica do Raio-X caber por dentro.
"""

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, map_coordinates
from skimage.measure import marching_cubes

STEP = 0.004


def curve(points, soft=0.045):
    """Curva suave pelos pontos, com derivada: devolve f(t) e f'(t)."""
    p = np.array(sorted(points), float)
    t = np.arange(p[0, 0] - 0.6, p[-1, 0] + 0.6, STEP)
    v = PchipInterpolator(p[:, 0], p[:, 1])(np.clip(t, p[0, 0], p[-1, 0]))
    if soft:
        v = gaussian_filter1d(v, soft / STEP, mode="nearest")
    d = np.gradient(v, STEP)
    return (lambda q: np.interp(q, t, v)), (lambda q: np.interp(q, t, d))


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * h * k / 6


def smin(a, b, k):
    return -smax(-a, -b, k)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def poly(points, x, y, r=0.0):
    """Distância com sinal a um polígono (negativa dentro), cantos arredondados em `r`."""
    p = np.array(points, float)
    n = len(p)
    d = np.full(x.shape, 1e9)
    inside = np.zeros(x.shape, bool)
    for i in range(n):
        ax, ay = p[i]
        bx, by = p[(i + 1) % n]
        ex, ey = bx - ax, by - ay
        wx, wy = x - ax, y - ay
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(wx - ex * t, wy - ey * t))
        cross = ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / ((by - ay) or 1e-12) + ax)
        inside ^= cross
    return np.where(inside, -d, d) - r


class Car:
    def __init__(self, spec):
        s = self.s = spec
        self.top, self.dtop = curve(s["top"], s.get("top_soft", 0.05))
        self.bottom, _ = curve(s["bottom"])
        self.half, _ = curve(s["half"], 0.08)
        self.crease, _ = curve(s["crease"], 0.1)
        self.roof, self.droof = curve(s["roof"], s.get("roof_soft", 0.05))
        self.cabin, _ = curve(s["cabin"], 0.08)
        self.nose, self.dnose = curve(s["nose"], 0.03)
        self.tail, self.dtail = curve(s["tail"], 0.03)
        self.plan_f, self.dplan_f = curve(s["plan_front"], 0.03)
        self.plan_r, self.dplan_r = curve(s["plan_rear"], 0.03)

    # ---- superfície lisa -------------------------------------------------------------
    def width(self, x, y):
        s = self.s
        c = self.crease(x)
        up = s.get("above", 0.5) * np.logaddexp(0, (y - c) / 0.008) * 0.008
        down = np.maximum(c - y, 0)
        w = self.half(x) - up - s.get("tuck", 0.2) * down**2 - s.get("below", 0.05) * down
        r0 = s["arch"]
        for ax in s["axles"]:
            r = np.hypot(x - ax, y - s["wheel_r"])
            w = w + s.get("flare", 0.012) * step(r0 + s.get("flare_w", 0.1), r0 + 0.015, r)
        if "rocker" in s:  # vinco baixo das portas
            rx0, rx1, ry, amount = s["rocker"]
            lane = step(rx0, rx0 + 0.25, x) * (1 - step(rx1 - 0.25, rx1, x))
            w = w - amount * lane * step(ry - 0.005, ry + 0.035, y) * (1 - step(ry + 0.03, ry + 0.2, y))
        return w

    def smooth(self, x, y, z):
        s = self.s
        t = self.top(x) - s.get("crown", 0.05) * (z / 0.8) ** 2
        if "hood" in s:  # ressalto do capô
            h0, h1, hz, amount = s["hood"]
            t = t + amount * step(h0, h0 + 0.25, x) * step(h1, h1 - 0.3, x) * step(hz + 0.05, hz - 0.05, z)
        f = (y - t) / np.sqrt(1 + self.dtop(x) ** 2)
        f = smax(f, z - self.width(x, y), s.get("k_shoulder", 0.06))
        f = smax(f, self.bottom(x) - y, 0.08)
        fr = (x + self.plan_f(z) - self.nose(y)) / np.sqrt(1 + self.dplan_f(z) ** 2 + self.dnose(y) ** 2)
        f = smax(f, fr, s.get("k_nose", 0.07))
        re = (self.tail(y) + self.plan_r(z) - x) / np.sqrt(1 + self.dplan_r(z) ** 2 + self.dtail(y) ** 2)
        f = smax(f, re, s.get("k_tail", 0.07))
        # cabine
        mid = s.get("mid", -0.3)
        xb = np.where(x > mid, x + s.get("bend", 0.28) * z * z, x - s.get("bend_r", 0.2) * z * z)
        g = (y - self.roof(xb) + s.get("roof_crown", 0.05) * (z / 0.6) ** 2) / np.sqrt(1 + self.droof(xb) ** 2)
        tum = s.get("tumble", 0.42)
        g = smax(g, (z - self.cabin(x) + tum * (y - s["belt"])) / np.hypot(1, tum), s.get("k_roof", 0.13))
        ends = [p[0] for p in s["roof"]]
        g = np.maximum(g, np.maximum(self.bottom(x) + 0.3 - y, np.maximum(min(ends) + 0.02 - x, x - max(ends) + 0.02)))
        g = smax(g, re + 0.02, 0.06)  # a cabine não passa da traseira
        return smin(f, g, s.get("k_belt", 0.025))

    # ---- desenhos sobre a lataria ----------------------------------------------------
    def marks(self, x, y, z):
        """Distância com sinal de cada desenho, no lugar certo do carro; longe dele, +0,2."""
        s = self.s
        nose = self.nose(y)
        u = z + np.maximum(nose - x, 0)
        ur = z + np.maximum(x - self.tail(y), 0)
        front, rear = x > 1.05, x < s["axles"][1] - 0.15
        off = lambda ok, d: np.where(ok, d, 0.2)
        out = {}

        def group(name, where, a, b, r=0.006):
            d = np.full(x.shape, 0.2)
            for pts in s.get(name, []):
                d = np.minimum(d, off(where, poly(pts, a, b, r)))
            return d

        above = y > s["belt"] - 0.16
        # só na lateral da cabine: corte contínuo, para a borda sair lisa
        wall = self.cabin(x) - s.get("tumble", 0.42) * (y - s["belt"])
        flank = np.maximum(wall - s.get("flank", 0.05) - z, z - wall - 0.03)
        glass = np.maximum(group("windows", above, x, y, 0.012), flank)
        # para-brisa e vidro de trás: contorno visto de frente
        edge = z - wall + s.get("pillar", 0.085)
        back = s.get("mid", -0.3)
        t0, t1 = s["windshield"]
        pane = smax(np.maximum(t0 - y, y - t1 + 0.05 * (z / 0.6) ** 2), edge, 0.05)
        glass = np.minimum(glass, off((x > back + 0.3) & above, pane))
        if "backglass" in s:
            t0, t1 = s["backglass"]
            pane = smax(np.maximum(t0 - y, y - t1), edge, 0.05)
            glass = np.minimum(glass, off((x < back) & above & (x > s["rear_glass_x"]), pane))
        out["glass"] = glass
        out["trim"] = np.minimum(np.maximum(group("frames", above, x, y, 0.02), flank), group("side_trim", z > 0.6, x, y))
        out["black"] = np.minimum(group("intakes", front, u, y, 0.012), group("rear_black", rear, ur, y))
        out["grille"] = group("grille", front, u, y, 0.01)
        out["chrome"] = group("chrome", front, u, y, 0.002)
        # o capô corta o farol por cima
        hood = poly(s["hood_line"], x, z, 0.03)
        out["lamp"] = smax(group("headlight", front, u, y, 0.012), 0.012 - hood, 0.02)
        out["fog"] = np.full(x.shape, 0.2)
        for cu, cy, r in s.get("fogs", []):
            out["fog"] = np.minimum(out["fog"], off(front, np.hypot(u - cu, y - cy) - r))
        out["bulb"] = np.full(x.shape, 0.2)
        for cu, cy, r in s.get("bulbs", []):
            out["bulb"] = np.minimum(out["bulb"], off(front, np.hypot(u - cu, y - cy) - r))
        out["drl"] = group("drl", front, u, y, 0.004)
        out["turn"] = group("turn", front, u, y, 0.004)
        out["tail"] = group("taillight", rear, ur, y, 0.012)
        out["plate"] = group("plate", front, u, y, 0.008)
        for i in range(6):
            lines = [("top", s["hood_line"]), *s["seams"]]
            out[f"s{i}"] = np.full(x.shape, 0.2)
            if i < len(lines):
                where, pts = lines[i]
                if where == "side":
                    out[f"s{i}"] = off((z > 0.5) & (z < self.half(x) + 0.01), poly(pts, x, y, 0.02))
                elif where == "top":
                    ok = (y > self.top(x) - 0.14) & (x > 0.7)
                    out[f"s{i}"] = off(ok, poly(pts, x, z, 0.03))
                else:
                    out[f"s{i}"] = off(front, poly(pts, u, y, 0.01))
        return out

    def field(self, x, y, z):
        """Campo final: a lataria lisa com recortes, rebaixos, retrovisores e maçanetas."""
        f = self.smooth(x, y, z).astype(np.float32)
        near = np.abs(f) < 0.07  # os desenhos só importam perto da superfície
        f[near] = self.detail(f[near], x[near], y[near], z[near])
        return self.add_ons(f, x, y, z)

    def detail(self, f, x, y, z):
        s = self.s
        m = self.marks(x, y, z)
        cut = lambda d, depth, ramp=0.012: depth * step(ramp * 0.4, -ramp * 0.6, d)
        f = f + cut(m["glass"], 0.007) + cut(m["lamp"], s.get("lamp_depth", 0.03))
        f = f + cut(m["grille"], 0.03) + cut(m["black"], 0.035) - cut(m["chrome"], 0.008, 0.008)
        f = f - cut(m["plate"], 0.012, 0.006) - cut(m["fog"], 0.012) + cut(m["tail"], 0.003)
        for i in range(6):
            f = f + 0.004 * np.exp(-((m[f"s{i}"] / 0.006) ** 2))
        for x0, x1, hy, slope in s["handles"]:
            d = poly([(x0, hy), (x1, hy + slope), (x1, hy + slope + 0.016), (x0, hy + 0.016)], x, y, 0.008)
            d = np.where(z > 0.5, d, 0.2)
            f = smin(f, np.maximum(d, f - 0.03), 0.01)
        return f

    def add_ons(self, f, x, y, z):
        s = self.s
        for ax in s["axles"]:
            a = np.minimum(s["arch"] - np.hypot(x - ax, y - s["wheel_r"]), z - 0.5)
            f = smax(f, a, 0.012)
        if "bed" in s:
            b0, b1, bz, by = s["bed"]
            box = np.minimum(np.minimum(b0 - x, x - b1), np.minimum(bz - z, y - by))
            f = smax(f, box, 0.02)
        mx, my, mz, ml, mh, mw = s["mirror"]
        px, py, pz = (x - mx) + 0.25 * (z - mz), y - my, z - mz
        q = (np.abs(px / ml) ** 2.6 + np.abs(py / mh) ** 3.2 + np.abs(pz / mw) ** 3.2) ** (1 / 3) - 1
        mirror = np.maximum(q * min(ml, mh, mw), -(px + ml * 0.45))
        arm = np.maximum(np.hypot(px * 0.6, py + mh * 0.8) - 0.022, np.abs(pz + mw * 0.9) - 0.1)
        return np.minimum(f, smin(mirror, arm, 0.02))


def grid(car, h):
    s = car.s
    x = np.arange(s["x"][0] - 0.06, s["x"][1] + 0.06, h, dtype=np.float32)
    y = np.arange(0.08, s["height"] + 0.06, h, dtype=np.float32)
    z = np.arange(0, 1.16, h, dtype=np.float32)
    return x, y, z


def mesh(car, h=0.008):
    """Malha do carro inteiro: vértices, faces, normais e os desenhos em cada vértice."""
    x, y, z = grid(car, h)
    f = np.empty((len(x), len(y), len(z)), np.float32)
    Y, Z = np.meshgrid(y, z, indexing="ij")
    for i in range(0, len(x), 24):
        b = x[i : i + 24]
        X = np.broadcast_to(b[:, None, None], (len(b), *Y.shape))
        f[i : i + 24] = car.field(X, Y[None].repeat(len(b), 0), Z[None].repeat(len(b), 0))
    full = np.concatenate([f[:, :, :0:-1], f], axis=2)
    v, faces, _, _ = marching_cubes(full, 0.0, method="lewiner")
    c = v.T
    n = np.stack([map_coordinates(np.gradient(full, axis=a), c, order=1) for a in range(3)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    v = np.stack([x[0] + v[:, 0] * h, y[0] + v[:, 1] * h, (v[:, 2] - (len(z) - 1)) * h], 1)
    e = np.cross(v[faces[:, 1]] - v[faces[:, 0]], v[faces[:, 2]] - v[faces[:, 0]])
    if (e * n[faces[:, 0]]).sum() < 0:
        faces = faces[:, ::-1]
    marks = car.marks(v[:, 0], v[:, 1], np.abs(v[:, 2]))
    return v, faces, n, marks


def lamp_cover(car, v, faces, n, marks, lift=0.0):
    """Lente do farol: a superfície lisa por cima do rebaixo."""
    d = marks["lamp"]
    keep = (d[faces] < 0.006).all(1) & (v[faces][:, :, 0] > 1.0).all(1)
    used, idx = np.unique(faces[keep], return_inverse=True)
    p, q = v[used].copy(), n[used]
    for _ in range(12):  # volta à lataria lisa
        a = np.abs(p[:, 2])
        g = np.stack([(car.smooth(p[:, 0] + dx, p[:, 1] + dy, a + dz) - car.smooth(p[:, 0] - dx, p[:, 1] - dy, a - dz)) / 0.008
                      for dx, dy, dz in np.eye(3) * 0.004], 1)
        g[:, 2] *= np.sign(p[:, 2])
        L = np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
        p -= np.clip(car.smooth(p[:, 0], p[:, 1], a) - lift, -0.01, 0.01)[:, None] * g / L**2
        q = g / L
    return p, idx.reshape(-1, 3), q


def wheel(s, h=0.004):
    """Roda com pneu no centro (0, 0, 0), face para +z: malhas do pneu, do aro e do disco."""
    R, rim, w = s["wheel_r"], s["rim_r"], s["tyre_w"] / 2
    a = np.arange(-R - 0.02, R + 0.02, h, dtype=np.float32)
    z = np.arange(-w - 0.03, w + 0.03, h, dtype=np.float32)
    X, Y, Z = np.meshgrid(a, a, z, indexing="ij")
    r, t = np.hypot(X, Y), np.arctan2(Y, X)
    mid = (R + rim) / 2
    half = (R - rim) / 2
    bulge = w - 0.018 * ((r - mid) / half) ** 2
    tyre = smax(smax(r - R + 0.02 * (Z / w) ** 4, np.abs(Z) - bulge, 0.03), rim - 0.004 - r, 0.01)
    for g in (-0.045, -0.015, 0.015, 0.045):
        tyre = np.maximum(tyre, 0.006 - np.hypot(r - R, (Z - g) * 1.4))
    face = w - 0.012 - s.get("dish", 0.03) * (1 - (r / rim) ** 2)
    barrel = np.maximum(np.maximum(r - rim, rim - 0.022 - r), np.abs(Z) - w + 0.008)
    n, split = s["spokes"]
    p = (t + np.pi / 2) % (2 * np.pi / n) - np.pi / n
    k = step(0.06, rim, r)
    if split:  # raio duplo, abrindo para a borda
        arm = np.abs(np.abs(p) * r - (0.012 + split * k)) - s["spoke_w"]
    else:
        arm = np.abs(p) * r - s["spoke_w"] * (1 + 0.5 * k)
    spokes = np.maximum(np.maximum(arm, r - rim + 0.005), np.maximum(Z - face, face - 0.045 - Z))
    hub = np.maximum(r - 0.075, np.maximum(Z - face - 0.002, face - 0.06 - Z))
    for q in range(5):
        b = 2 * np.pi * q / 5 + np.pi / 2
        hub = np.maximum(hub, 0.009 - np.hypot(X - 0.052 * np.cos(b), Y - 0.052 * np.sin(b)) + 20 * np.maximum(0, face - 0.02 - Z))
    rimf = smin(smin(spokes, hub, 0.025), barrel, 0.015)
    disc = np.maximum(np.maximum(r - rim * 0.72, 0.06 - r), np.abs(Z - 0.0) - 0.012)
    out = {}
    for name, f in (("tyre", tyre), ("rim", rimf), ("disc", disc)):
        v, faces, _, _ = marching_cubes(f.astype(np.float32), 0.0)
        nn = np.stack([map_coordinates(np.gradient(f, axis=i), v.T, order=1) for i in range(3)], 1)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        p = np.stack([a[0] + v[:, 0] * h, a[0] + v[:, 1] * h, z[0] + v[:, 2] * h], 1)
        e = np.cross(p[faces[:, 1]] - p[faces[:, 0]], p[faces[:, 2]] - p[faces[:, 0]])
        if (e * nn[faces[:, 0]]).sum() < 0:
            faces = faces[:, ::-1]
        out[name] = (p, faces, nn)
    return out
