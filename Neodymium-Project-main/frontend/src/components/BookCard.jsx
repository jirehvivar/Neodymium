import BookCover from "./BookCover";
import Badge from "./Badge";

export default function BookCard({ book, onClick, selected }) {
  const available = book.status === "IN";
  return (
    <div
      className={`book-card ${onClick ? "clickable" : ""} ${selected ? "selected" : ""}`}
      onClick={onClick}
    >
      <BookCover isbn={book.isbn} title={book.title} />
      <div className="book-meta">
        <p className="book-title">{book.title}</p>
        <p className="book-authors">{book.authors}</p>
        <p className="book-isbn">ISBN {book.isbn}</p>
        {available ? (
          <Badge tone="good">✓ Available</Badge>
        ) : (
          <Badge tone="serious">✗ Out · {book.borrower_id}</Badge>
        )}
      </div>
    </div>
  );
}
