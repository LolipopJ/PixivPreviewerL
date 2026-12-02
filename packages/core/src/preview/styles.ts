export const previewStyle = `
  .hover-preview {
    position: absolute;
    overflow: hidden;
    isolation: isolate;
    border-radius: 8px;
    box-shadow: var(--ui-shadow);
    background: var(--ui-surface);
    pointer-events: none;
  }
  .hover-preview.interactive { pointer-events: auto; }
  .preview-stage, .preview-custom { width: 100%; height: 100%; }
  .preview-stage > img { display: block; width: 100%; height: 100%; object-fit: contain; }
  .preview-loading {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    backdrop-filter: blur(10px);
    background: #161d2860;
    color: white;
    pointer-events: none;
  }
  .preview-top-left, .preview-top-right, .preview-meta {
    position: absolute;
    top: 6px;
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .preview-top-left { left: 6px; max-width: 46%; }
  .preview-meta { position: static; flex-wrap: wrap; }
  .preview-top-right { right: 6px; max-width: 54%; }
  .preview-badge, .preview-top-right button {
    border: 0;
    border-radius: 6px;
    padding: 2px 5px;
    background: #111a27dd;
    color: #fff;
    white-space: nowrap;
  }
  .preview-badge[data-tone="accent"] { color: #a1d7ff; }
  .preview-badge[data-tone="danger"] { color: #ffa2be; }
  .preview-badge[data-tone="info"] { color: #abe8ce; }
  .preview-press-ring {
    position: absolute;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    -webkit-mask-image: radial-gradient(transparent 55%, #000 58%);
    mask-image: radial-gradient(transparent 55%, #000 58%);
  }
`;
