"""Validate the supplied catalog and preserve the original embedding row order."""
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
import numpy as np
from vendor.initial_recommendation import map_category_to_user_genre

ROOT = Path(__file__).resolve().parent
COVER_HOSTS = {'image.aladin.co.kr', 'bookthumb-phinf.pstatic.net', 'shopping-phinf.pstatic.net'}


def cover_url(value):
    url = (value or '').strip()
    if url.startswith('http://image.aladin.co.kr/'):
        url = 'https://' + url.removeprefix('http://')
    if not url or len(url) > 2000:
        return ''
    try:
        parsed = urlsplit(url)
    except ValueError:
        return ''
    if parsed.scheme == 'https' and parsed.netloc in COVER_HOSTS and parsed.path:
        return url
    return ''

def load_rows():
    with (ROOT / 'data/processed/books_with_description_final.csv').open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))

def book_record(row):
    genre = map_category_to_user_genre(row['category'])
    return dict(isbn=row['isbn13'], title=row['title'], author=row['author'],
                publisher=row['publisher'], published=row['publication_year'],
                genre=genre if genre != '기타' else '미분류', pages=None,
                description='', thumbnail=cover_url(row.get('image_url')))

def prepare():
    rows = load_rows()
    with (ROOT / 'data/embeddings/book_metadata.csv').open(encoding='utf-8-sig', newline='') as f:
        meta = list(csv.DictReader(f))
    vectors = np.load(ROOT / 'data/embeddings/book_embeddings.npy', allow_pickle=False)
    assert vectors.ndim == 2 and len(vectors) == len(meta)
    assert np.isfinite(vectors).all() and (np.linalg.norm(vectors, axis=1) > 0).all()
    assert all(int(r['embedding_index']) == i for i, r in enumerate(meta))
    assert all(len(r['isbn13']) == 13 and r['isbn13'].isdigit() for r in rows)
    assert len({r['isbn13'] for r in rows}) == len(rows), 'Duplicate catalog ISBN'
    assert {r['isbn13'] for r in meta} <= {r['isbn13'] for r in rows}
    payload = [dict(isbn=r['isbn13'], book=book_record(r), source_metadata={
        'category': r['category'], 'age_groups': r['age_groups'],
        'adult_loan_count': int(float(r['adult_loan_count'] or 0)),
        'best_ranking': int(float(r['best_ranking'] or 999999)),
        'dataset': 'user-provided Backend용', 'description_source': r['description_source'],
        'content_display_enabled': False,
    }) for r in rows]
    (ROOT / 'data/catalog-import.json').write_text(json.dumps(payload, ensure_ascii=False), encoding='utf-8')
    report = dict(rows=len(rows), unique_isbn=len({r['isbn13'] for r in rows}),
                  embedding_shape=list(vectors.shape), embedding_dtype=str(vectors.dtype),
                  metadata_rows=len(meta), finite_vectors=True,
                  description_sources=dict(Counter(r['description_source'] for r in rows)),
                  files={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest()
                         for p in (ROOT/'data').glob('*/*') if p.is_file()})
    (ROOT / 'data/audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False))

if __name__ == '__main__':
    prepare()
