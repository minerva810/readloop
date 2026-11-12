import { useReadLoop } from '../store';
export type BookStatus = 'Reading' | 'Completed' | 'Want to Read';
export function useLibrary() {
  const { snapshot } = useReadLoop();
  const colors = ['#496A67', '#A96A5E', '#77746D', '#586B67', '#4C5550', '#A39161'];
  const labels = { reading: 'Reading', completed: 'Completed', want: 'Want to Read' } as const;
  return {
    books: snapshot.library.map((row, i) => ({
      id: row.id,
      book: row.book,
      title: row.book.title,
      author: row.book.author,
      status: labels[row.status],
      color: row.book.color || colors[i % colors.length],
      progress: row.total_pages
        ? Math.min(100, Math.round((row.current_page / row.total_pages) * 100))
        : 0,
      pagesLabel: row.total_pages
        ? `${row.current_page}/${row.total_pages}쪽`
        : `${row.current_page}쪽 · 전체 쪽수 미입력`,
    })),
  };
}
