"""Render the MS Overall table as a PNG with timestamp in the title.

Usage (called from Cowork scheduled task):
    python3 render_overall.py <output_path> <period_time> <posted_time> <json_rows>

`json_rows` is a JSON array of rows:
  [
    {"scope":"Total Cluster","gmv":1000000,"ttg":"101%","rr":"101%","mom":"+7%","cir":"42%","style":"total"},
    {"scope":"Seller Type A","gmv":420000,"ttg":"101%","rr":"101%","mom":"+9%","cir":"41%","style":"st"},
    ...
  ]

`style` is one of: total | st | cat. Cell highlighting:
  - %RR < 90 → row tinted #fdecea (red)
  - %RR > 110 → row tinted #e8f5e9 (green)
"""
import json
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle


def parse_pct(s):
    """'-19%' -> -19 ; 'TBU' / '' / '-' -> None."""
    if not s or s in ("-", "TBU"):
        return None
    try:
        return float(s.replace("%", "").replace("+", "").strip())
    except ValueError:
        return None


def render(output_path, period_time, posted_time, rows):
    headers = ["Scope", "D.D GMV", "%TTG", "%RR", "%MoM", "%Total SHP CIR"]

    fig, ax = plt.subplots(figsize=(13, 7))
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)

    title = f"FASH D-Day Performance — Period {period_time}"
    subtitle = f"Posted at {posted_time}"
    ax.text(0.5, 0.97, title, ha="center", fontsize=17, fontweight="bold", color="#2c3e50", transform=ax.transAxes)
    ax.text(0.5, 0.92, subtitle, ha="center", fontsize=11, color="#7f8c8d", transform=ax.transAxes)

    cell_text = []
    for r in rows:
        scope_label = r["scope"]
        if r.get("style") == "st":
            scope_label = "  " + scope_label  # indent seller-type rows
        gmv = r["gmv"]
        if isinstance(gmv, (int, float)):
            gmv = f"{int(gmv):,}"
        cell_text.append([
            scope_label,
            gmv,
            r["ttg"],
            r["rr"],
            r["mom"],
            r["cir"],
        ])

    # Column widths sum to 1.0. Scope needs more room for "Sub-category B".
    col_widths = [0.26, 0.20, 0.13, 0.13, 0.13, 0.15]

    # Place the table within the axes so it sits under the title (not on top of it).
    table = ax.table(
        cellText=cell_text,
        colLabels=headers,
        colWidths=col_widths,
        bbox=[0.0, 0.05, 1.0, 0.82],  # x0, y0, width, height — leaves room for title
        cellLoc="right",
        colLoc="center",
    )
    table.auto_set_font_size(False)
    table.set_fontsize(11)

    # Style header row
    for col in range(len(headers)):
        cell = table[0, col]
        cell.set_facecolor("#34495e")
        cell.set_text_props(color="white", fontweight="bold")
        cell.set_edgecolor("#2c3e50")

    # Left-align Scope column data
    for ri in range(1, len(rows) + 1):
        table[ri, 0].set_text_props(ha="left")

    # Style each data row
    for ri, r in enumerate(rows, start=1):
        rr_pct = parse_pct(r["rr"])
        bg = None
        if r.get("style") == "total":
            bg = "#ecf0f1"
            for col in range(len(headers)):
                table[ri, col].set_text_props(fontweight="bold")
        elif rr_pct is not None and rr_pct < 90:
            bg = "#fdecea"
        elif rr_pct is not None and rr_pct > 110:
            bg = "#e8f5e9"
        if bg:
            for col in range(len(headers)):
                table[ri, col].set_facecolor(bg)

    # Save to a temporary PNG via matplotlib (matplotlib doesn't write JPEG directly),
    # then convert to JPEG. JPEG has no alpha channel by definition, so SeaTalk's dark
    # group background can never render parts as transparent/black.
    import os
    tmp_png = output_path + ".tmp.png"
    fig.savefig(tmp_png, dpi=160, facecolor="white")
    plt.close(fig)

    from PIL import Image
    img = Image.open(tmp_png)
    if img.mode != "RGB":
        white_bg = Image.new("RGB", img.size, "white")
        if img.mode == "P":
            img = img.convert("RGBA")
        mask = img.split()[-1] if img.mode == "RGBA" else None
        white_bg.paste(img, mask=mask)
        img = white_bg
    img.save(output_path, "JPEG", quality=88, optimize=True)
    os.remove(tmp_png)


if __name__ == "__main__":
    if len(sys.argv) != 5:
        print("Usage: render_overall.py <out_png> <period_time> <posted_time> <rows_json>", file=sys.stderr)
        sys.exit(2)
    out_path = sys.argv[1]
    period = sys.argv[2]
    posted = sys.argv[3]
    rows = json.loads(sys.argv[4])
    render(out_path, period, posted, rows)
    print(f"Wrote {out_path}")
