"""
Monta o pacote do catálogo (assets/catalog/catalog.json) a partir do CSV do pbe_extract.py.

Uso:
    python3 -I build_pack.py <pbe.csv> <saida.json> <versao AAAAMMDDNN> <data-da-coleta AAAA-MM-DD>

Regras (ADR 0014):
- Marca, modelo, versão e motor como estão na tabela (só espaços e asteriscos de nota saem).
- Grafias diferentes da mesma marca em anos diferentes viram uma só (lista ALIASES abaixo).
- Câmbio e combustível só quando a letra da tabela tem significado claro naquele ano; senão null.
- O ano é o da tabela anual do PBE em que a versão aparece.
- Ids estáveis (derivados do texto), para o carro salvo continuar achando a versão no próximo pacote.
"""

import csv
import hashlib
import json
import re
import sys
import unicodedata

# Mesma marca escrita de outro jeito em algum ano da tabela.
ALIASES = {
    "CITROËN": "CITROEN",
    "VW": "VOLKSWAGEN",
    "GM": "CHEVROLET",
    "ROLLS ROYCE": "ROLLS-ROYCE",
}

SOURCE = {
    "name": "Inmetro — Programa Brasileiro de Etiquetagem Veicular (PBE Veicular), tabelas 2009 a 2026",
    "url": "https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular",
    "license": "Conteúdo do gov.br sob Creative Commons Atribuição-SemDerivações 3.0; usados só os fatos (marca, modelo, versão, motor, câmbio, combustível), com a fonte citada.",
}


def slug(s):
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def squash(s):
    return re.sub(r"\s+", " ", (s or "").replace("\xa0", " ")).strip()


def transmission(raw):
    code = re.sub(r"\s+", "", raw.upper())
    if re.fullmatch(r"(M|MT)-?\d*", code):
        return "MANUAL"
    if re.fullmatch(r"A-?\d*", code):
        return "AUTOMATIC"
    if re.fullmatch(r"CVT-?\d*", code):
        return "CVT"
    return None  # automatizado, dupla embreagem, híbrido dedicado: o app não tem tipo para isso


def gearbox(raw):
    code = re.sub(r"\s+", "", raw.upper())
    m = re.fullmatch(r"(M|MT|A|CVT|DCT|MTA|AMT|DHT|AT)-?(\d*)", code)
    if not m:
        return None
    return f"{m.group(1)}-{m.group(2)}" if m.group(2) else m.group(1)


def main():
    src, out, version, retrieved = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
    makes = {}
    for r in csv.DictReader(open(src, encoding="utf-8")):
        make_name = squash(r["make"]).upper()
        make_name = ALIASES.get(make_name, make_name)
        model_name = squash(r["model"]).rstrip("*").strip()
        engine = squash(r["engine"])[:20]
        if not make_name or not model_name or not engine:
            continue
        year = int(r["year"])
        version_name = squash(r["version"])
        if version_name in ("-", "--", "\\", "N.A."):
            version_name = ""
        version_name = version_name or f"(sem nome na tabela) {engine}"
        make_id = slug(make_name)
        model_id = f"{make_id}--{slug(model_name)}"
        mk = makes.setdefault(make_id, {"id": make_id, "name": make_name, "logo": None, "models": {}})
        mo = mk["models"].setdefault(model_id, {"id": model_id, "names": {}, "years": {}})
        mo["names"][year] = model_name  # grafia do ano mais recente vence
        key = "|".join([version_name.lower(), engine.lower(), r["transmission_raw"].upper(), r["fuel_raw"].upper()])
        vid = f"{model_id}--{year}--{hashlib.sha1(key.encode()).hexdigest()[:10]}"
        versions = mo["years"].setdefault(year, {})
        if vid in versions:
            continue
        v = {
            "id": vid,
            "name": version_name[:60],
            "engine": engine,
            "transmission": transmission(r["transmission_raw"]),
            "fuel": r["fuel"] or None,
        }
        gb = gearbox(r["transmission_raw"])
        if gb:
            v["gearbox"] = gb
        versions[vid] = v

    pack_makes = []
    for mk in sorted(makes.values(), key=lambda m: m["name"]):
        models = []
        for mo in mk["models"].values():
            name = mo["names"][max(mo["names"])]
            years = [
                {"year": y, "versions": sorted(vs.values(), key=lambda v: v["name"].lower())}
                for y, vs in sorted(mo["years"].items(), reverse=True)
            ]
            models.append({"id": mo["id"], "name": name, "years": years})
        models.sort(key=lambda m: m["name"].lower())
        pack_makes.append({"id": mk["id"], "name": mk["name"], "logo": None, "models": models})

    pack = {
        "schema": 1,
        "id": "br-inmetro-pbe",
        "version": version,
        "sources": [dict(SOURCE, retrievedAt=retrieved)],
        "makes": pack_makes,
    }
    with open(out, "w", encoding="utf-8") as f:
        json.dump(pack, f, ensure_ascii=False, separators=(",", ":"))
    n_models = sum(len(m["models"]) for m in pack_makes)
    n_versions = sum(len(y["versions"]) for m in pack_makes for mo in m["models"] for y in mo["years"])
    print(f"{len(pack_makes)} marcas, {n_models} modelos, {n_versions} versões", file=sys.stderr)


if __name__ == "__main__":
    main()
