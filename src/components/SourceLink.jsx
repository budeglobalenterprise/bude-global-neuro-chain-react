/** Small link to the article that supports a connection; renders nothing when there is none. */
const SourceLink = ({ refs }) => refs?.map(({ title, url }) => (
  <a
    key={url}
    href={url}
    target="_blank"
    rel="noreferrer"
    title={`Source: ${title}`}
    aria-label={`Source: ${title} (opens in a new tab)`}
    style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}
  >
    source
  </a>
));

export default SourceLink;
