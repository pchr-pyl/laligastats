import json, re, os, sys, time

B = r'C:\Users\DELL\AppData\Local\Temp\devin.exe-overflows'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MATCH_DIR = os.path.join(ROOT, 'data', 'raw', 'matches', '2026-2027')
WINDOW = int(sys.argv[1]) if len(sys.argv) > 1 else 900

now = time.time()
best = {}  # matchId -> (mtime, path)
for d in os.listdir(B):
    p = os.path.join(B, d, 'content.txt')
    if not os.path.exists(p):
        continue
    mt = os.path.getmtime(p)
    if now - mt > WINDOW:
        continue
    try:
        j = json.load(open(p, encoding='utf-8'))
    except Exception:
        continue
    if not isinstance(j, dict):
        continue
    h = j.get('rawHtml', '')
    m = re.search(r'/en/matches/([0-9a-f]{8})', h)
    if not m:
        continue
    mid = m.group(1)
    if mid in best and best[mid][0] >= mt:
        continue
    best[mid] = (mt, p)

done = set(os.listdir(MATCH_DIR))
specs = []
for mid, (mt, p) in sorted(best.items(), key=lambda kv: -kv[1][0]):
    if mid + '.json' in done:
        continue
    specs.append({'tmp': p, 'kind': 'match_report', 'matchId': mid})

print(f'{len(specs)} pending match reports in last {WINDOW}s')
json.dump(specs, open(os.path.join(ROOT, 'data', 'batch.json'), 'w'))
