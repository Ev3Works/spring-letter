// Builds the bouquet away from the page's main thread, so the page never freezes.
self.onmessage = async ({ data }) => {
  try {
    const { build } = await import(data.engine);
    const b = build(data.recipe, data.spacing);
    self.postMessage(b, [b.p.buffer, b.n.buffer, b.c.buffer, b.arrive.buffer]);
  } catch { self.postMessage(null); }
};
