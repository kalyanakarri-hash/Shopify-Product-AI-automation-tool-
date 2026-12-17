"""Read a client price sheet (.xlsx) and pull out the highlighted rows.

  scan    <xlsx>                      list fill colours per sheet, with counts and sample rows, plus the first rows
  extract <xlsx> --fill KEY --sku G --mrp J --price L [--discount K] [--sheet NAME]
          [--header-row 3] [--fill-col G] --out plan.csv

A fill KEY looks like  theme:5:0.6  (theme colour 5, tint 0.6) or  rgb:FF92D050 .
Copy it from the `scan` output. Colours are never guessed: the user confirms which one.

plan.csv columns: Row, SKU, MRP, Price, Price Source, Discount, MRP x (1-Discount), Flag
  Price Source = formula | typed | no cached value
  Flag lists anything the user must see before Shopify is touched.
"""
import argparse, collections, csv, sys
import openpyxl
from openpyxl.utils import column_index_from_string


def fill_key(cell):
    f = cell.fill
    if not f or not f.fill_type:
        return None
    c = f.fgColor
    if c is None:
        return None
    if c.type == "theme":
        return f"theme:{c.theme}:{round(c.tint or 0, 2)}"
    if c.type == "rgb" and c.rgb and c.rgb not in ("00000000",):
        return f"rgb:{c.rgb}"
    if c.type == "indexed":
        return f"indexed:{c.indexed}"
    return None


def num(v):
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(str(v).replace(",", "").replace("%", "").strip())
    except ValueError:
        return None


def scan(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    for ws in wb.worksheets:
        print(f"SHEET '{ws.title}'  rows={ws.max_row} cols={ws.max_column}")
        cnt, sample = collections.Counter(), {}
        for row in ws.iter_rows(min_row=1, max_row=ws.max_row):
            keys = {k for k in (fill_key(c) for c in row[:15]) if k}
            for k in keys:
                cnt[k] += 1
                if len(sample.setdefault(k, [])) < 5:
                    sample[k].append(row[0].row)
        for k, v in cnt.most_common(20):
            print(f"  fill {k:<22} rows={v:<6} e.g. rows {sample[k]}")
        for r in range(1, 5):
            vals = [ws.cell(r, c).value for c in range(1, min(ws.max_column, 20) + 1)]
            print(f"  row {r}: {vals}")


def extract(a):
    wf = openpyxl.load_workbook(a.xlsx)                  # formulas
    wv = openpyxl.load_workbook(a.xlsx, data_only=True)  # cached values
    f = wf[a.sheet] if a.sheet else wf.active
    v = wv[f.title]
    col = lambda x: column_index_from_string(x.upper()) if x else None
    sku_c, mrp_c, price_c, disc_c = col(a.sku), col(a.mrp), col(a.price), col(a.discount)
    fill_c = col(a.fill_col or a.sku)

    out, seen = [], collections.Counter()
    for r in range(a.header_row + 1, f.max_row + 1):
        if fill_key(f.cell(r, fill_c)) != a.fill:
            continue
        sku = v.cell(r, sku_c).value
        sku = str(sku).strip().upper() if sku is not None else ""
        if not sku:
            continue
        seen[sku] += 1
        mrp = num(v.cell(r, mrp_c).value)
        raw_p = f.cell(r, price_c).value
        price = num(v.cell(r, price_c).value)
        src = "formula" if isinstance(raw_p, str) and raw_p.startswith("=") else "typed"
        if src == "formula" and price is None:
            src = "no cached value"
        disc = num(v.cell(r, disc_c).value) if disc_c else None
        if disc is not None and disc > 1:
            disc = disc / 100
        expected = round(mrp * (1 - disc), 2) if (mrp is not None and disc is not None) else None

        flags = []
        if mrp is None: flags.append("MRP blank")
        if price is None: flags.append("price blank")
        if mrp is not None and price is not None:
            if price > mrp + 0.01: flags.append("price above MRP")
            if src == "typed" and abs(price - mrp) < 0.01: flags.append("typed price equals MRP (0% off)")
            elif src == "typed": flags.append("typed price")
            if expected is not None and abs(price - expected) >= 0.01:
                flags.append("price does not match discount")
        out.append([r, sku, mrp, round(price, 2) if price is not None else "", src,
                    disc if disc is not None else "", expected if expected is not None else "", "; ".join(flags)])

    ean_of = {}
    if a.ean:
        ec = column_index_from_string(a.ean.upper())
        ean_cnt = collections.Counter()
        for row in out:
            e = v.cell(row[0], ec).value
            e = str(e).strip() if e not in (None, "") else ""
            ean_of[row[0]] = e
            if e: ean_cnt[e] += 1
    for row in out:
        if seen[row[1]] > 1:
            row[7] = "; ".join(x for x in [row[7], "SKU repeated in sheet"] if x)
        if a.ean and ean_of.get(row[0]) and ean_cnt[ean_of[row[0]]] > 1:
            row[7] = "; ".join(x for x in [row[7], "EAN repeated in sheet (match by Seller SKU only)"] if x)

    with open(a.out, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["Row", "SKU", "MRP", "Price", "Price Source", "Discount", "MRP x (1-Discount)", "Flag"])
        w.writerows(out)

    import hashlib, json, os, datetime
    meta = {
        "source_file": os.path.abspath(a.xlsx),
        "source_sha256": hashlib.sha256(open(a.xlsx, "rb").read()).hexdigest(),
        "source_modified": datetime.datetime.fromtimestamp(os.path.getmtime(a.xlsx)).isoformat(timespec="seconds"),
        "extracted_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "sheet": f.title, "header_row": a.header_row, "fill": a.fill,
        "columns": {"sku": a.sku, "mrp": a.mrp, "price": a.price, "discount": a.discount, "ean": a.ean, "fill_col": a.fill_col or a.sku},
        "header_text": {k: str(f.cell(a.header_row, column_index_from_string(c.upper())).value) for k, c in
                        {"sku": a.sku, "mrp": a.mrp, "price": a.price, "discount": a.discount, "ean": a.ean}.items() if c},
        "rows_extracted": len(out),
        "approved_exceptions": sorted({x.strip().upper() for x in a.exceptions.split(",") if x.strip()}),
    }
    with open(a.out + ".meta.json", "w", encoding="utf-8") as mh:
        json.dump(meta, mh, indent=2)
    print(f"source revision recorded: {a.out}.meta.json (sha256 {meta['source_sha256'][:12]}, modified {meta['source_modified']})")
    print(f"sheet '{f.title}': {len(out)} highlighted rows with a SKU -> {a.out}")
    print("price source:", dict(collections.Counter(x[4] for x in out)))
    fc = collections.Counter(fl for x in out for fl in x[7].split("; ") if fl)
    print("flags:", dict(fc) if fc else "none")
    if out:
        print("row range:", out[0][0], "-", out[-1][0])


def main():
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    s = sp.add_parser("scan"); s.add_argument("xlsx")
    e = sp.add_parser("extract"); e.add_argument("xlsx")
    e.add_argument("--fill", required=True); e.add_argument("--sku", required=True)
    e.add_argument("--mrp", required=True); e.add_argument("--price", required=True)
    e.add_argument("--discount"); e.add_argument("--sheet"); e.add_argument("--fill-col")
    e.add_argument("--header-row", type=int, default=3); e.add_argument("--out", required=True)
    e.add_argument("--ean", help="EAN column letter: repeated EANs are flagged (barcode alone is not a safe match key)")
    e.add_argument("--exceptions", default="", help="comma separated SKUs the user approved as exceptions; recorded in the meta file")
    a = p.parse_args()
    scan(a.xlsx) if a.cmd == "scan" else extract(a)


if __name__ == "__main__":
    sys.exit(main())
