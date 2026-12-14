"""Build lexical search verses while keeping source addresses and morphology intact."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Same boundary as splitWord in word-parts.ts. Only wa-tagged words are split.
prefix = re.compile(r'^(?:۞\s*)?و[\u064b-\u065f\u0670\u06d6-\u06ed]*')
verses, waw, morphology = [], {}, {}
for number in range(1, 115):
    data = json.loads((ROOT / f'public/data/surah/{number}.json').read_text())
    for verse in data['v']:
        key = f"{number}:{verse['n']}"
        tokens, positions = [], []
        for pos, word in enumerate(verse['w'], 1):
            text = word['t']
            if word.get('wa'):
                match = prefix.match(text)
                assert match and match.end() < len(text), (key, pos)
                positions.append(pos)
                tokens.append(match.group())
                text = text[match.end():]
            tokens.append(text)
        verses.append([number, verse['n'], tokens])
        if positions:
            waw[key] = positions
        morphology[key] = [[w.get('r'), w.get('lemma'), w.get('form')] for w in verse['w']]
assert len(verses) == 6236
path = ROOT / 'public/data/quran-search.v3.json'
corpus = {'version': 3, 'copyrightNotice': (ROOT / 'public/data/morphology-source.txt').read_text(),
          'verses': verses, 'waw': waw, 'morphology': morphology}
path.write_text(json.dumps(corpus, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'{len(verses)} verses; {path.stat().st_size} bytes')
