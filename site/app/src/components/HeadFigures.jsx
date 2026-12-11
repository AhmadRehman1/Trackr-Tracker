/** Live figures beside a page's heading, as large figures under an ink rule (the same markup as site/src/firms.js headFigures). */
export default function HeadFigures({ items }) {
  return (
    <dl className="head-figures">
      {items.map(([n, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{n.toLocaleString("en-GB")}</dd>
        </div>
      ))}
    </dl>
  );
}
