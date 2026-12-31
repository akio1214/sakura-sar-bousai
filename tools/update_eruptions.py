#!/usr/bin/env python3
"""鹿児島地方気象台「桜島噴火観測表」を読み、data/eruptions.json を新しくする。

GitHub Actions が1日2回動かす（.github/workflows/update-eruptions.yml）。
手元で試すとき： python tools/update_eruptions.py [保存した表.html ...]
行の形： [日時, Ex=爆発/Er=噴火, 噴煙の高さm(不明はnull), 流れた向き, 0=噴火番号なし(回数に数えない)]
"""
import datetime as dt, html, json, pathlib, re, sys, urllib.error, urllib.request

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'eruptions.json'
URL = 'https://www.jma-net.go.jp/kagoshima/vol/data/skr_exp_list/skr_exp_{}.html'
DIRS = {'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'T'}
KEEP_DAYS = 400


def decode(b):
    try:
        return b.decode('utf-8')
    except UnicodeDecodeError:
        return b.decode('cp932', 'replace')


def parse(text):
    """表のHTMLから（何日現在か, 行のリスト）を取り出す"""
    year = int(re.search(r'(\d{4})年[\s　]*桜島噴火観測表', text).group(1))
    m = re.search(r'(\d{1,2})月(\d{1,2})日現在', text)
    as_of = dt.date(year, int(m[1]), int(m[2]))
    rows = []
    for tr in re.findall(r'<tr[\s\S]*?</tr>', text):
        c = [re.sub(r'[\s　]+', ' ', html.unescape(re.sub(r'<[^>]+>', '', td))).strip() for td in re.findall(r'<td[^>]*>([\s\S]*?)</td>', tr)]
        if len(c) < 9 or c[2] not in ('Ex', 'Er'):
            continue
        t = dt.datetime.strptime(c[3], '%Y/%m/%d %H:%M')
        h = re.search(r'\d+', c[6])
        row = [t.strftime('%Y-%m-%dT%H:%M'), c[2], float(h[0]) if h else None, c[7] if c[7] in DIRS else None]
        rows.append(row if c[0].isdigit() else row + [0])
    return as_of, rows


def fetch(year):
    req = urllib.request.Request(URL.format(year), headers={'User-Agent': 'sakura-sar-bousai updater (github.com/akio1214/sakura-sar-bousai)'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return decode(r.read())
    except urllib.error.HTTPError as e:
        if e.code in (403, 404):   # 新しい年の表は、作られるまで開けない
            return None
        raise


def main():
    old = json.loads(OUT.read_text('utf-8'))
    if sys.argv[1:]:
        pages = [decode(pathlib.Path(p).read_bytes()) for p in sys.argv[1:]]
    else:
        y = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).year
        pages = [p for p in (fetch(y - 1), fetch(y)) if p]
    if not pages:
        sys.exit('観測表を1つも開けませんでした')
    as_of, by_year = dt.date.fromisoformat(old['asOf']), {}
    for p in pages:
        d, rows = parse(p)
        if not rows and d.timetuple().tm_yday > 60:
            sys.exit(f'{d.year}年の表を読み取れません（表の形が変わった可能性）')
        as_of = max(as_of, d)
        by_year[str(d.year)] = rows
    rows = [r for r in old['rows'] if r[0][:4] not in by_year] + [r for v in by_year.values() for r in v]
    start = (as_of - dt.timedelta(days=KEEP_DAYS)).isoformat()
    rows = sorted((r for r in rows if r[0] >= start), key=lambda r: r[0])
    new = {**old, 'asOf': as_of.isoformat(), 'rows': rows}
    if new == old:
        print('変わりなし', as_of)
        return
    OUT.write_text(json.dumps(new, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf-8')
    print('更新', as_of, len(rows), '件')


if __name__ == '__main__':
    main()
