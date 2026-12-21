// Minimal fake DOM for the picture component tests: just enough element,
// tree, attribute and event behaviour for the real admin scripts to mount
// into, in the same style as the per-file fakes in the older admin tests.

function makeDocument() {
  var registry = {};
  var selectors = {};
  var listeners = {};

  function makeElement(tag) {
    var el = {
      tag: tag,
      type: tag === "input" ? "text" : undefined,
      className: "",
      style: {},
      dataset: {},
      value: "",
      textContent: "",
      title: "",
      placeholder: "",
      spellcheck: undefined,
      src: "",
      href: "",
      alt: "",
      hidden: false,
      disabled: false,
      checked: false,
      selected: false,
      files: [],
      children: [],
      parentNode: null,
      attrs: {},
      _listeners: {},
      clickCount: 0,
      focused: false,
      selectionStart: 0,
      selectionEnd: 0,
      scrollTop: 0,
      dispatched: [],
      setAttribute: function (name, v) {
        this.attrs[name] = v;
      },
      getAttribute: function (name) {
        return this.attrs[name];
      },
      appendChild: function (child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      removeChild: function (child) {
        var index = this.children.indexOf(child);
        if (index !== -1) this.children.splice(index, 1);
        child.parentNode = null;
        return child;
      },
      insertBefore: function (child, before) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        var index = before ? this.children.indexOf(before) : -1;
        if (index === -1) this.children.push(child);
        else this.children.splice(index, 0, child);
        return child;
      },
      addEventListener: function (type, handler) {
        (this._listeners[type] = this._listeners[type] || []).push(handler);
      },
      // Returns a promise for the handlers, so an async click/change
      // handler can be awaited by the test.
      fire: function (type, event) {
        var evt = event || {};
        if (!evt.target) evt.target = this;
        if (!evt.preventDefault) evt.preventDefault = function () {};
        var self = this;
        return Promise.all(
          (this._listeners[type] || []).map(function (handler) {
            return handler.call(self, evt);
          }),
        );
      },
      click: function () {
        this.clickCount += 1;
        return this.fire("click");
      },
      focus: function () {
        this.focused = true;
      },
      setSelectionRange: function (start, end) {
        this.selectionStart = start;
        this.selectionEnd = end;
      },
      dispatchEvent: function (event) {
        this.dispatched.push(event);
        return true;
      },
    };
    Object.defineProperty(el, "id", {
      get: function () {
        return this._id || "";
      },
      set: function (v) {
        this._id = v;
        if (v) registry[v] = el;
      },
    });
    Object.defineProperty(el, "firstChild", {
      get: function () {
        return this.children[0] || null;
      },
    });
    Object.defineProperty(el, "nextSibling", {
      get: function () {
        if (!this.parentNode) return null;
        var siblings = this.parentNode.children;
        return siblings[siblings.indexOf(this) + 1] || null;
      },
    });
    return el;
  }

  var document = {
    createElement: makeElement,
    createTextNode: function (text) {
      var node = makeElement("#text");
      node.textContent = text;
      return node;
    },
    getElementById: function (id) {
      return registry[id] || null;
    },
    querySelector: function (selector) {
      if (selectors[selector]) return selectors[selector];
      if (selector.charAt(0) === "#") return registry[selector.slice(1)] || null;
      return null;
    },
    addEventListener: function (type, handler) {
      (listeners[type] = listeners[type] || []).push(handler);
    },
    registerSelector: function (selector, el) {
      selectors[selector] = el;
    },
  };
  document.body = makeElement("body");
  return document;
}

function collect(root, predicate, out) {
  out = out || [];
  if (!root) return out;
  if (predicate(root)) out.push(root);
  (root.children || []).forEach(function (child) {
    collect(child, predicate, out);
  });
  return out;
}

function findByClass(root, className) {
  return collect(root, function (el) {
    return (el.className || "").split(/\s+/).indexOf(className) !== -1;
  });
}

function findByText(root, text) {
  return collect(root, function (el) {
    return el.textContent === text;
  });
}

function findByIdSuffix(root, suffix) {
  return collect(root, function (el) {
    return el.id && el.id.slice(-suffix.length) === suffix;
  })[0];
}

// Let pending promise chains (mount refresh, detail load) settle.
async function flush() {
  await new Promise(function (resolve) {
    setImmediate(resolve);
  });
  await new Promise(function (resolve) {
    setImmediate(resolve);
  });
}

module.exports = {
  makeDocument: makeDocument,
  collect: collect,
  findByClass: findByClass,
  findByText: findByText,
  findByIdSuffix: findByIdSuffix,
  flush: flush,
};
