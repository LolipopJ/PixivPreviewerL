export const previewStyle = `
  .hover-preview {
    position: fixed;
    z-index: 999999;
    box-sizing: content-box;
    border: 2px solid rgb(0, 150, 250);
    border-radius: 8px;
    background: rgba(31, 31, 31, 0.8);
    text-align: center;
    pointer-events: none;
    contain: layout style;
  }
  .hover-preview.interactive { pointer-events: auto; }
  .hover-preview.fullscreen {
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 0;
    background: #000;
    box-sizing: border-box;
    pointer-events: auto;
  }
  .preview-stage, .preview-custom { width: 100%; height: 100%; }
  .preview-stage[hidden], .preview-custom[hidden] { display: none; }
  .hover-preview.fullscreen .preview-stage,
  .hover-preview.fullscreen .preview-custom {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .hover-preview.fullscreen .preview-stage[hidden],
  .hover-preview.fullscreen .preview-custom[hidden] {
    display: none;
  }
  .preview-stage > img, .preview-custom > canvas, .preview-custom > video {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 8px;
  }
  .hover-preview.fullscreen .preview-stage > img,
  .hover-preview.fullscreen .preview-custom > canvas,
  .hover-preview.fullscreen .preview-custom > video {
    width: var(--fullscreen-w, auto);
    height: var(--fullscreen-h, auto);
    max-width: 100%;
    max-height: 100%;
    border-radius: 0;
  }
  .hover-preview[data-long-image="true"]:not(.fullscreen) {
    overflow: hidden;
  }
  .hover-preview[data-long-image="true"] .preview-stage {
    overflow: hidden;
  }
  .hover-preview[data-long-image="true"] .preview-stage > img {
    width: 100%;
    height: auto;
    border-radius: 0;
  }
  .hover-preview[data-long-image="true"]:not(.interactive):not(.fullscreen)::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 48px;
    pointer-events: none;
    background: linear-gradient(to bottom, transparent, rgba(0, 0, 0, 0.55));
    z-index: 1;
    transition: opacity 120ms ease;
  }
  .hover-preview[data-long-image="true"].interactive .preview-stage {
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.45) transparent;
  }
  .hover-preview[data-long-image="true"].fullscreen .preview-stage {
    align-items: flex-start;
    justify-content: center;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .hover-preview[data-long-image="true"].fullscreen .preview-stage > img {
    width: var(--fullscreen-w, auto);
    height: auto;
    max-width: 100%;
    max-height: none;
    flex-shrink: 0;
  }
  .hover-preview.fullscreen .preview-loading[data-overlay="true"] {
    border-radius: 0;
  }
  .preview-spinner > svg {
    display: block;
    box-sizing: border-box;
    padding: 12px;
    animation: pp-spin 1s linear infinite;
    will-change: transform;
  }
  .preview-loading[data-overlay="true"] {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    pointer-events: none;
    background: rgba(31, 31, 31, 0.55);
  }
  .preview-progress {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    overflow: hidden;
    border-radius: 6px 6px 0 0;
    z-index: 3;
    pointer-events: none;
    background: rgba(0, 150, 250, 0.22);
    transition: opacity 120ms ease;
  }
  .preview-progress::before {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 40%;
    background: linear-gradient(90deg, rgb(0, 150, 250), #8fd8ff);
    animation: pp-progress 1.1s ease-in-out infinite;
    will-change: transform;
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
    opacity: 1;
    visibility: visible;
    transition: opacity 120ms ease, visibility 0s;
  }
  .hover-preview.chrome-hidden .preview-header {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition: opacity 120ms ease, visibility 0s linear 120ms;
  }
  .hover-preview.chrome-hidden .preview-progress,
  .hover-preview.chrome-hidden[data-long-image="true"]:not(.interactive):not(.fullscreen)::after {
    opacity: 0;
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
  button.preview-badge:disabled { cursor: default; opacity: .7; }
  .preview-badge[data-favorited] {
    position: relative;
    overflow: hidden;
  }
  .preview-badge[data-favorited="true"] > svg {
    filter: drop-shadow(0 0 3px rgba(255, 59, 92, 0.55));
  }
  .preview-favorite {
    transition: filter 150ms ease, transform 120ms ease;
  }
  .preview-favorite:hover { filter: brightness(1.15); }
  .preview-favorite:active:not(:disabled) { transform: scale(0.94); }
  .preview-favorite[aria-busy="true"] > svg {
    animation: pp-favorite-pending 700ms ease-in-out infinite;
  }
  .preview-badge[data-favorite-anim="like"]::after {
    content: "";
    position: absolute;
    inset: -2px auto -2px 0;
    width: 45%;
    pointer-events: none;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55), transparent);
    animation: pp-favorite-sheen 480ms ease-out forwards;
  }
  .preview-badge[data-favorite-anim="like"] > svg {
    transform-origin: center;
    animation: pp-favorite-like 420ms cubic-bezier(0.22, 1.4, 0.36, 1);
  }
  .preview-badge[data-favorite-anim="unlike"] > svg {
    transform-origin: center;
    animation: pp-favorite-unlike 260ms ease-out;
  }
  .preview-badge[data-downloading="true"] {
    pointer-events: none;
    background-image: linear-gradient(to right, rgba(0, 150, 250, 0.28), rgba(0, 150, 250, 0.28));
    background-repeat: no-repeat;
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
  @keyframes pp-progress {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(250%); }
  }
  @keyframes pp-one-handed-progress {
    to { stroke-dashoffset: 0; }
  }
  @keyframes pp-favorite-pending {
    0%, 100% { scale: 1; opacity: 1; }
    50% { scale: 0.86; opacity: 0.65; }
  }
  @keyframes pp-favorite-like {
    0% { scale: 0.72; filter: drop-shadow(0 0 0 rgba(255, 59, 92, 0)); }
    45% { scale: 1.32; filter: drop-shadow(0 0 6px rgba(255, 110, 140, 0.9)); }
    75% { scale: 0.94; filter: drop-shadow(0 0 4px rgba(255, 59, 92, 0.65)); }
    100% { scale: 1; filter: drop-shadow(0 0 3px rgba(255, 59, 92, 0.55)); }
  }
  @keyframes pp-favorite-sheen {
    0% { transform: translateX(-140%) skewX(-22deg); opacity: 0; }
    25% { opacity: 0.75; }
    100% { transform: translateX(260%) skewX(-22deg); opacity: 0; }
  }
  @keyframes pp-favorite-unlike {
    0% { scale: 1.08; opacity: 0.75; }
    45% { scale: 0.8; opacity: 0.9; }
    100% { scale: 1; opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .preview-favorite[aria-busy="true"] > svg,
    .preview-badge[data-favorite-anim] > svg,
    .preview-badge[data-favorite-anim]::after {
      animation: none;
    }
    .preview-header,
    .hover-preview.chrome-hidden .preview-header,
    .preview-progress,
    .hover-preview[data-long-image="true"]:not(.interactive):not(.fullscreen)::after {
      transition: none;
    }
  }
`;
