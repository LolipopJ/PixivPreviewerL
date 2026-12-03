export const previewStyle = `
  .hover-preview {
    position: fixed;
    z-index: 999999;
    box-sizing: content-box;
    border: 2px solid rgb(0, 150, 250);
    border-radius: 8px;
    background: rgba(31, 31, 31, 0.8);
    backdrop-filter: blur(4px);
    text-align: center;
    pointer-events: none;
  }
  .hover-preview.interactive { pointer-events: auto; }
  .preview-stage, .preview-custom { width: 100%; height: 100%; }
  .preview-stage > img, .preview-custom > canvas {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 8px;
  }
  .preview-spinner > svg {
    display: block;
    box-sizing: border-box;
    padding: 12px;
    animation: pp-spin 1s linear infinite;
  }
  .preview-loading[data-overlay="true"] {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: rgba(31, 31, 31, 0.32);
    backdrop-filter: blur(4px);
    pointer-events: none;
  }
  .preview-retry {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 6px;
    border: 0;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.6);
    color: rgb(245, 245, 245);
    cursor: pointer;
  }
  .preview-retry > svg { width: 100%; height: 100%; }
  .preview-retry:focus-visible { outline: 2px solid rgb(0, 150, 250); }
  .hover-preview.interactive .preview-retry { pointer-events: auto; }
  .preview-header {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    padding: 5px;
    display: flex;
    gap: 5px;
    align-items: center;
    z-index: 2;
  }
  .preview-meta {
    display: flex;
    gap: 5px;
    align-items: center;
    margin-right: auto;
  }
  .preview-badge {
    box-sizing: border-box;
    height: 24px;
    border-radius: 12px;
    color: rgb(245, 245, 245);
    background: rgba(0, 0, 0, 0.32);
    font-family: inherit;
    font-size: 12px;
    line-height: 1;
    font-weight: bold;
    padding: 0 8px;
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  button.preview-badge { border: 0; cursor: pointer; }
  .preview-badge[data-downloading="true"] {
    pointer-events: none;
    background-image: linear-gradient(to right, rgba(0, 150, 250, 0.28), rgba(0, 150, 250, 0.28));
    background-repeat: no-repeat;
  }
  .preview-tags {
    display: flex;
    min-width: 0;
    max-width: 50%;
    margin-right: 5px;
  }
  .preview-tag-list {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    max-height: 52px;
    margin: 0;
    padding: 0;
    overflow: hidden;
    list-style: none;
  }
  .preview-tag-list li {
    max-width: 160px;
    overflow: hidden;
    padding: 0 8px;
    border-radius: 12px;
    background: rgba(0, 0, 0, 0.32);
    color: rgb(245, 245, 245);
    font-size: 12px;
    font-weight: bold;
    line-height: 24px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .preview-tag-list a {
    color: inherit;
    text-decoration: none;
  }
  .preview-tag-list a:hover {
    text-decoration: underline;
  }
  .preview-press-ring {
    position: fixed;
    width: 32px;
    height: 32px;
    z-index: 1000000;
    pointer-events: none;
  }
  .preview-press-ring:not([hidden]) circle:last-child {
    animation: pp-one-handed-progress var(--hold-duration) linear forwards;
  }
  @keyframes pp-spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  @keyframes pp-one-handed-progress {
    to { stroke-dashoffset: 0; }
  }
`;
