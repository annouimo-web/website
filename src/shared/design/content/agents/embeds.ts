// Same-origin independent documents retain their own layout and scripts.
export function mountEmbeds(root: ParentNode = document) {
  for (const frame of root.querySelectorAll<HTMLIFrameElement>('iframe.ann-embed')) {
    let observer: ResizeObserver | undefined;
    function connect() {
      observer?.disconnect();
      const doc = frame.contentDocument;
      if (!doc?.body || !doc.documentElement || doc.URL === 'about:blank') return;
      const resize = () => {
        // Measure the content rather than documentElement.scrollHeight, which cannot shrink
        // below the existing viewport. Embedded pages use a content-sized body.
        const height = Math.ceil(Math.max(doc.body.getBoundingClientRect().height, doc.body.scrollHeight));
        if (height > 0 && frame.style.height !== height + 'px') frame.style.height = height + 'px';
      };
      observer = new ResizeObserver(resize);
      observer.observe(doc.body);
      resize();
      void doc.fonts?.ready.then(resize);
    }
    frame.addEventListener('load', connect);
    connect();
  }
}
