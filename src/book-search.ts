import type { Book } from './domain';

export type BookSearchGroup = { key: string; books: Book[] };

const normalized = (value: string) =>
  value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

// A display group is not a work identifier. Keep every distinct ISBN selectable.
export function groupSearchBooks(books: Book[]): BookSearchGroup[] {
  const groups = new Map<string, BookSearchGroup>();
  const seen = new Set<string>();
  for (const book of books) {
    const isbn = book.isbn.trim();
    if (seen.has(isbn)) continue;
    seen.add(isbn);
    const title = normalized(book.title),
      author = normalized(book.author);
    // Missing authors and numbered titles must not accidentally merge different books.
    const key = title && author ? JSON.stringify([title, author]) : JSON.stringify(['isbn', isbn]);
    const group = groups.get(key);
    if (group) group.books.push(book);
    else groups.set(key, { key, books: [book] });
  }
  return [...groups.values()];
}
