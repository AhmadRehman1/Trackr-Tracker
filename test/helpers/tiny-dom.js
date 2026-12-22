// Just enough of a page for the drills (site/public/practice) to draw
// themselves in a Node test: elements with attributes, children, text,
// classes, styles and listeners. No layout, no events beyond click/keydown.

class TinyNode {
  constructor() {
    this.childNodes = [];
    this.parentNode = null;
  }
  get textContent() {
    return this.childNodes.map((k) => k.textContent).join("");
  }
  set textContent(v) {
    this.childNodes = v === "" ? [] : [new TinyText(v)];
  }
}

class TinyText extends TinyNode {
  constructor(data) {
    super();
    this.data = String(data);
  }
  get textContent() {
    return this.data;
  }
}

class TinyElement extends TinyNode {
  constructor(tag) {
    super();
    this.tagName = tag;
    this.attrs = {};
    this.listeners = {};
    this.style = { setProperty() {} };
    this.dataset = {};
    const own = () => (this.attrs.class || "").split(/\s+/).filter(Boolean);
    this.classList = {
      add: (...c) => (this.attrs.class = [...new Set([...own(), ...c])].join(" ")),
      remove: (...c) => (this.attrs.class = own().filter((x) => !c.includes(x)).join(" ")),
      contains: (c) => own().includes(c),
      toggle: (c, on = !own().includes(c)) => (on ? this.classList.add(c) : this.classList.remove(c)),
    };
  }
  get className() {
    return this.attrs.class || "";
  }
  set className(v) {
    this.attrs.class = v;
  }
  get children() {
    return this.childNodes.filter((k) => k instanceof TinyElement);
  }
  get lastChild() {
    return this.childNodes.at(-1);
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === "value") this.value = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  append(...kids) {
    for (const k of kids) {
      const n = k instanceof TinyNode ? k : new TinyText(k);
      n.parentNode = this;
      this.childNodes.push(n);
    }
  }
  replaceChildren(...kids) {
    this.childNodes = [];
    this.append(...kids);
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  click() {
    for (const fn of this.listeners.click || []) fn({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} });
  }
  focus() {}
  contains() {
    return false;
  }
  querySelector() {
    return null;
  }
}

/** Puts the stand-in page on the global object (once; nothing else in the tests uses one). */
export function useTinyDom() {
  globalThis.Node ??= TinyNode;
  globalThis.document ??= {
    createElement: (t) => new TinyElement(t),
    createElementNS: (_, t) => new TinyElement(t),
    createTextNode: (t) => new TinyText(t),
    activeElement: null,
  };
}

/** Every element under `node` (itself included) that passes the test, in order. */
export function all(node, test) {
  const out = [];
  const walk = (n) => {
    if (n instanceof TinyElement) {
      if (test(n)) out.push(n);
      n.childNodes.forEach(walk);
    }
  };
  walk(node);
  return out;
}
export const byClass = (node, c) => all(node, (n) => n.classList.contains(c));
export const byTag = (node, t) => all(node, (n) => n.tagName === t);
