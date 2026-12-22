/**
 * A long page's sections beside its contents list: a rail that stays in view
 * on computers, a strip of chips under the header on phones. /toc.js marks
 * the section you're in. `items` are [id, title]; ids are the sections'.
 */
export default function Contents({ items, children }) {
  return (
    <div className="with-toc">
      <nav className="toc" aria-label="On this page">
        <ul>
          {items.map(([id, title]) => (
            <li key={id}>
              <a href={`#${id}`}>{title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="toc-body">{children}</div>
    </div>
  );
}
