#!/usr/bin/env python3
"""يبني ملفي data/hafs.json و data/warsh.json من بيانات مجمع الملك فهد، دون أي تعديل على النص.
الاستعمال: python3 tools/build_data.py <مسار نسخة quran-data-kfgqpc>"""
import json, sys, pathlib
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / 'data'
FILES = {'hafs': ('hafs/data/hafsData_v18.json', 'sora', 6236),
         'warsh': ('warsh/data/warshData_v10.json', 'sura_no', 6214)}
def load(p): return json.loads((src / p).read_text(encoding='utf-8-sig'))
names = {r['sora']: r['sora_name_ar'].strip() for r in load(FILES['hafs'][0])}
for riwaya, (path, key, total) in FILES.items():
    surahs = {}
    for r in load(path):
        ayat = surahs.setdefault(r[key], [])
        assert r['aya_no'] == len(ayat) + 1, (riwaya, r[key], r['aya_no'])
        ayat.append(r['aya_text'])
    assert len(surahs) == 114 and sum(map(len, surahs.values())) == total
    data = [{'name': names[s], 'ayat': surahs[s]} for s in range(1, 115)]
    (out / f'{riwaya}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(riwaya, total)
