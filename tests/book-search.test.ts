import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSearchBooks } from '../src/book-search.ts';
import type { Book } from '../src/domain.ts';

const book = (isbn: string, title = '같은 제목', author = '같은 저자'): Book => ({
  isbn,
  title,
  author,
  publisher: '출판사',
  published: '2024',
  description: '',
  thumbnail: '',
  genre: '소설',
  pages: null,
});

test('display grouping preserves distinct ISBNs and their selectable original metadata', () => {
  const a = book('9780000000001');
  const b = { ...book('9780000000002'), publisher: '다른 출판사', published: '2025' };
  const groups = groupSearchBooks([a, b, { ...a }]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].books, [a, b]);
  assert.equal(groups[0].books[1], b);
});

test('numbered volumes, different authors, and unknown authors remain separate', () => {
  const books = [
    book('a', '소설 1'),
    book('b', '소설 2'),
    book('c', '소설 1', '다른 저자'),
    book('d', '소설 1', ''),
    book('e', '소설 1', ''),
  ];
  assert.equal(groupSearchBooks(books).length, 5);
});

test('normalizes spacing while retaining result order and all unique ISBNs', () => {
  const books = [book('a', ' 같은   제목 '), book('b', '다른 책'), book('c')];
  const groups = groupSearchBooks(books);
  assert.deepEqual(
    groups.map((group) => group.books.map((b) => b.isbn)),
    [['a', 'c'], ['b']],
  );
});
