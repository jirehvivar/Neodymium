import { useState } from "react";

// Cover image from Open Library by ISBN, with a graceful parchment
// fallback when no cover exists (?default=false makes missing covers 404).
export default function BookCover({ isbn, title }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="cover-slot">
      {failed ? (
        <div className="cover-fallback">{title}</div>
      ) : (
        <img
          src={`https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`}
          alt={`Cover of ${title}`}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
