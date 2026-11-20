// Construction du DOM sans HTML brut : tout texte passe par textContent.

/**
 * @param {Document} doc
 * @param {string} tag
 * @param {{ className?: string, text?: string, attrs?: Record<string, string> }} [opts]
 * @param {Node[]} [children]
 */
export function el(doc, tag, opts = {}, children = []) {
  const node = doc.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.text !== undefined) node.textContent = opts.text;
  for (const [k, v] of Object.entries(opts.attrs ?? {})) node.setAttribute(k, v);
  for (const c of children) node.append(c);
  return node;
}

/** Remplace le contenu d'un élément. */
export function show(target, ...nodes) {
  target.replaceChildren(...nodes);
}
