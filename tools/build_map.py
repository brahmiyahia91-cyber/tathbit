#!/usr/bin/env python3
"""يبني data/warsh-kufi.json: ربط آيات ورش (العدّ المدني) بتسجيلات مقطّعة على عدّ حفص (الكوفي).
يطابق رسم الكلمات بين الروايتين، ويجعل حدود الوحدة حيث تنتهي آية في العدّين معاً.
الناتج لكل سورة: [[آخر آية ورش، أول ملف، آخر ملف], ...]"""
import json, re, difflib, pathlib
data = pathlib.Path(__file__).resolve().parent.parent / 'data'
read = lambda n: json.loads((data / f'{n}.json').read_text(encoding='utf-8'))

def skeleton(ayat):
    text, ends = '', []
    for a in ayat:
        # الحروف الأصلية فقط: تُسقط الحركات والألف والهمزات لأن ضبطها يختلف بين الروايتين
        text += re.sub('[^\u0628-\u063a\u0641-\u064a]', '', a.replace('\u0649', '\u064a')).replace('\u0640', '')
        ends.append(len(text))
    return text, ends

out = []
for s, (w, h) in enumerate(zip(read('warsh'), read('hafs')), 1):
    wt, we = skeleton(w['ayat'])
    # البسملة آية في الفاتحة عند حفص، وليست من آيها عند ورش
    skip = 1 if s == 1 else 0
    ht, he = skeleton(h['ayat'][skip:])
    blocks = difflib.SequenceMatcher(None, wt, ht, autojunk=False).get_matching_blocks()
    def to_h(p):
        for b in blocks:
            if p <= b.a + b.size:
                return b.b + max(0, p - b.a)
        return len(ht)
    units, start = [], 0
    for i, end in enumerate(we):
        pos = to_h(end)
        j = min(range(len(he)), key=lambda k: abs(he[k] - pos))
        last = i == len(we) - 1
        if last: j = len(he) - 1
        if last or (abs(he[j] - pos) <= 2 and j >= start):
            units.append([i + 1, start + 1 + skip, j + 1 + skip])
            start = j + 1
    out.append(units)
(data / 'warsh-kufi.json').write_text(json.dumps(out, separators=(',', ':')))
