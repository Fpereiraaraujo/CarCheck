"""
Extrai das tabelas anuais do PBE Veicular (Inmetro, PDF) as colunas que o catálogo usa:
marca, modelo, versão, motor, transmissão e combustível, exatamente como estão no PDF.

Uso (Python 3 + pdfplumber):
    python3 -I pbe_extract.py <pasta-com-os-pdfs> <saida.csv>

Cada PDF precisa ter o ano no nome (ex.: veiculos-leves-2011, pbe-veicular-2024-1.pdf,
mascara-pbev-2026_19_jan-rev01.pdf). Linhas sem marca, modelo ou motor são descartadas.
Nenhum valor é inventado: o que não estiver no PDF fica vazio.
"""

import csv
import os
import re
import sys
import unicodedata

import pdfplumber

COLUMNS = {
    "marca": "make",
    "modelo": "model",
    "versao": "version",
    "motor": "engine",
    "transmissao": "transmission",
    "combustivel": "fuel",
}


def norm(s):
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s).strip().lower()


def clean(cell):
    if cell is None:
        return ""
    s = cell.replace("\xad", "-").replace("\u2010", "-").replace("\u2013", "-")
    parts = [p.strip() for p in s.split("\n") if p.strip()]
    return parts


def header_map(row, previous=()):
    """
    Índice de cada coluna que interessa, pelo título (primeira palavra da célula). Em alguns
    anos o título ocupa várias linhas: as anteriores completam o que faltar.
    """
    found = {}
    for i, cell in enumerate(row):
        words = norm((cell or "").replace("\n", " ")).replace("(?)", "").split(" ")
        first = words[0] if words else ""
        for key, name in COLUMNS.items():
            if first == key and name not in found:
                found[name] = i
    if not {"make", "model", "engine"} <= found.keys():
        return None
    for prev in previous:
        if len(prev) != len(row):
            continue
        for i, cell in enumerate(prev):
            words = norm((cell or "").replace("\n", " ")).split(" ")
            first = words[0] if words else ""
            for key, name in COLUMNS.items():
                if first == key and name not in found:
                    found[name] = i
    return found


def fuel_legend(text):
    """Como a tabela daquele ano usa as letras do combustível (E é etanol só em alguns anos)."""
    t = norm(text)
    return {
        "E": "ETHANOL" if re.search(r"etanol \(e\)", t) else None,
        "A": "ETHANOL" if re.search(r"(alcool|etanol) \(a\)", t) else None,
        "G": "GASOLINE",
        "F": "FLEX",
        "FLEX": "FLEX",
        "D": "DIESEL",
    }


def trans_preview(row, hm):
    i = hm.get("transmission")
    return (row[i] or "") if i is not None and i < len(row) else ""


def file_year(name):
    m = re.search(r"(20\d\d)", name)
    return int(m.group(1)) if m else None


def extract(path):
    rows = []
    with pdfplumber.open(path) as pdf:
        first_text = "\n".join((p.extract_text() or "") for p in pdf.pages[:2])
        legend = fuel_legend(first_text)
        cols = None
        for page in pdf.pages:
            for table in page.extract_tables():
                for idx, row in enumerate(table):
                    hm = header_map(row, table[max(0, idx - 4) : idx])
                    if hm:
                        cols = (hm, len(row))
                        continue
                    if not cols or len(row) != cols[1]:
                        continue
                    hm = cols[0]
                    get = lambda k: clean(row[hm[k]]) if k in hm and hm[k] < len(row) else []
                    make = " ".join(get("make"))
                    model = re.sub(r"\s*\*+$", "", " ".join(get("model"))).strip()
                    engine = " ".join(get("engine"))
                    if (
                        not make
                        or not model
                        or not engine
                        or norm(make).split(" ")[0] in COLUMNS
                        or "(" in trans_preview(row, hm)
                    ):
                        continue
                    version = " / ".join(get("version"))
                    trans = " ".join(get("transmission"))
                    fuel_raw = " ".join(get("fuel"))
                    rows.append(
                        {
                            "make": make,
                            "model": model,
                            "version": version,
                            "engine": engine,
                            "transmission_raw": trans,
                            "fuel_raw": fuel_raw,
                            "fuel": legend.get(fuel_raw.strip().upper()) or "",
                        }
                    )
    return rows


def main():
    folder, out = sys.argv[1], sys.argv[2]
    all_rows = []
    for name in sorted(os.listdir(folder)):
        year = file_year(name)
        if not year or not re.match(r"(veiculos-leves|pbe-veicular-20|mascara-pbev)", name):
            continue
        rows = extract(os.path.join(folder, name))
        print(f"{name}: {len(rows)} linhas", file=sys.stderr)
        for r in rows:
            r["year"] = year
            r["file"] = name
        all_rows.extend(rows)
    fields = ["year", "make", "model", "version", "engine", "transmission_raw", "fuel_raw", "fuel", "file"]
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(all_rows)


if __name__ == "__main__":
    main()
