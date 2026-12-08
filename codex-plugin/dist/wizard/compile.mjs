import { createRequire as __wzCreateRequire } from 'node:module'; const require = __wzCreateRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../../node_modules/yaml/dist/nodes/identity.js
var require_identity = __commonJS({
  "../../node_modules/yaml/dist/nodes/identity.js"(exports) {
    "use strict";
    var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
    var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
    var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
    var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
    var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
    var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
    var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
    var isAlias2 = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
    var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
    var isMap2 = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
    var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
    var isScalar2 = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
    var isSeq2 = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
    function isCollection(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case MAP:
          case SEQ:
            return true;
        }
      return false;
    }
    function isNode(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case ALIAS:
          case MAP:
          case SCALAR:
          case SEQ:
            return true;
        }
      return false;
    }
    var hasAnchor = (node) => (isScalar2(node) || isCollection(node)) && !!node.anchor;
    exports.ALIAS = ALIAS;
    exports.DOC = DOC;
    exports.MAP = MAP;
    exports.NODE_TYPE = NODE_TYPE;
    exports.PAIR = PAIR;
    exports.SCALAR = SCALAR;
    exports.SEQ = SEQ;
    exports.hasAnchor = hasAnchor;
    exports.isAlias = isAlias2;
    exports.isCollection = isCollection;
    exports.isDocument = isDocument;
    exports.isMap = isMap2;
    exports.isNode = isNode;
    exports.isPair = isPair;
    exports.isScalar = isScalar2;
    exports.isSeq = isSeq2;
  }
});

// ../../node_modules/yaml/dist/visit.js
var require_visit = __commonJS({
  "../../node_modules/yaml/dist/visit.js"(exports) {
    "use strict";
    var identity = require_identity();
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove node");
    function visit(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        visit_(null, node, visitor_, Object.freeze([]));
    }
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    function visit_(key, node, visitor, path) {
      const ctrl = callVisitor(key, node, visitor, path);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path, ctrl);
        return visit_(key, ctrl, visitor, path);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path = Object.freeze(path.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = visit_(i, node.items[i], visitor, path);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path = Object.freeze(path.concat(node));
          const ck = visit_("key", node.key, visitor, path);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = visit_("value", node.value, visitor, path);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    async function visitAsync(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        await visitAsync_(null, node, visitor_, Object.freeze([]));
    }
    visitAsync.BREAK = BREAK;
    visitAsync.SKIP = SKIP;
    visitAsync.REMOVE = REMOVE;
    async function visitAsync_(key, node, visitor, path) {
      const ctrl = await callVisitor(key, node, visitor, path);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path, ctrl);
        return visitAsync_(key, ctrl, visitor, path);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path = Object.freeze(path.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = await visitAsync_(i, node.items[i], visitor, path);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path = Object.freeze(path.concat(node));
          const ck = await visitAsync_("key", node.key, visitor, path);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = await visitAsync_("value", node.value, visitor, path);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    function initVisitor(visitor) {
      if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
        return Object.assign({
          Alias: visitor.Node,
          Map: visitor.Node,
          Scalar: visitor.Node,
          Seq: visitor.Node
        }, visitor.Value && {
          Map: visitor.Value,
          Scalar: visitor.Value,
          Seq: visitor.Value
        }, visitor.Collection && {
          Map: visitor.Collection,
          Seq: visitor.Collection
        }, visitor);
      }
      return visitor;
    }
    function callVisitor(key, node, visitor, path) {
      if (typeof visitor === "function")
        return visitor(key, node, path);
      if (identity.isMap(node))
        return visitor.Map?.(key, node, path);
      if (identity.isSeq(node))
        return visitor.Seq?.(key, node, path);
      if (identity.isPair(node))
        return visitor.Pair?.(key, node, path);
      if (identity.isScalar(node))
        return visitor.Scalar?.(key, node, path);
      if (identity.isAlias(node))
        return visitor.Alias?.(key, node, path);
      return void 0;
    }
    function replaceNode(key, path, node) {
      const parent = path[path.length - 1];
      if (identity.isCollection(parent)) {
        parent.items[key] = node;
      } else if (identity.isPair(parent)) {
        if (key === "key")
          parent.key = node;
        else
          parent.value = node;
      } else if (identity.isDocument(parent)) {
        parent.contents = node;
      } else {
        const pt = identity.isAlias(parent) ? "alias" : "scalar";
        throw new Error(`Cannot replace node with ${pt} parent`);
      }
    }
    exports.visit = visit;
    exports.visitAsync = visitAsync;
  }
});

// ../../node_modules/yaml/dist/doc/directives.js
var require_directives = __commonJS({
  "../../node_modules/yaml/dist/doc/directives.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    var escapeChars = {
      "!": "%21",
      ",": "%2C",
      "[": "%5B",
      "]": "%5D",
      "{": "%7B",
      "}": "%7D"
    };
    var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
    var Directives = class _Directives {
      constructor(yaml, tags) {
        this.docStart = null;
        this.docEnd = false;
        this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
        this.tags = Object.assign({}, _Directives.defaultTags, tags);
      }
      clone() {
        const copy = new _Directives(this.yaml, this.tags);
        copy.docStart = this.docStart;
        return copy;
      }
      /**
       * During parsing, get a Directives instance for the current document and
       * update the stream state according to the current version's spec.
       */
      atDocument() {
        const res = new _Directives(this.yaml, this.tags);
        switch (this.yaml.version) {
          case "1.1":
            this.atNextDocument = true;
            break;
          case "1.2":
            this.atNextDocument = false;
            this.yaml = {
              explicit: _Directives.defaultYaml.explicit,
              version: "1.2"
            };
            this.tags = Object.assign({}, _Directives.defaultTags);
            break;
        }
        return res;
      }
      /**
       * @param onError - May be called even if the action was successful
       * @returns `true` on success
       */
      add(line, onError) {
        if (this.atNextDocument) {
          this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
          this.tags = Object.assign({}, _Directives.defaultTags);
          this.atNextDocument = false;
        }
        const parts2 = line.trim().split(/[ \t]+/);
        const name = parts2.shift();
        switch (name) {
          case "%TAG": {
            if (parts2.length !== 2) {
              onError(0, "%TAG directive should contain exactly two parts");
              if (parts2.length < 2)
                return false;
            }
            const [handle, prefix] = parts2;
            this.tags[handle] = prefix;
            return true;
          }
          case "%YAML": {
            this.yaml.explicit = true;
            if (parts2.length !== 1) {
              onError(0, "%YAML directive should contain exactly one part");
              return false;
            }
            const [version] = parts2;
            if (version === "1.1" || version === "1.2") {
              this.yaml.version = version;
              return true;
            } else {
              const isValid = /^\d+\.\d+$/.test(version);
              onError(6, `Unsupported YAML version ${version}`, isValid);
              return false;
            }
          }
          default:
            onError(0, `Unknown directive ${name}`, true);
            return false;
        }
      }
      /**
       * Resolves a tag, matching handles to those defined in %TAG directives.
       *
       * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
       *   `'!local'` tag, or `null` if unresolvable.
       */
      tagName(source, onError) {
        if (source === "!")
          return "!";
        if (source[0] !== "!") {
          onError(`Not a valid tag: ${source}`);
          return null;
        }
        if (source[1] === "<") {
          const verbatim = source.slice(2, -1);
          if (verbatim === "!" || verbatim === "!!") {
            onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
            return null;
          }
          if (source[source.length - 1] !== ">")
            onError("Verbatim tags must end with a >");
          return verbatim;
        }
        const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
        if (!suffix)
          onError(`The ${source} tag has no suffix`);
        const prefix = this.tags[handle];
        if (prefix) {
          try {
            return prefix + decodeURIComponent(suffix);
          } catch (error) {
            onError(String(error));
            return null;
          }
        }
        if (handle === "!")
          return source;
        onError(`Could not resolve tag: ${source}`);
        return null;
      }
      /**
       * Given a fully resolved tag, returns its printable string form,
       * taking into account current tag prefixes and defaults.
       */
      tagString(tag) {
        for (const [handle, prefix] of Object.entries(this.tags)) {
          if (tag.startsWith(prefix))
            return handle + escapeTagName(tag.substring(prefix.length));
        }
        return tag[0] === "!" ? tag : `!<${tag}>`;
      }
      toString(doc) {
        const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
        const tagEntries = Object.entries(this.tags);
        let tagNames;
        if (doc && tagEntries.length > 0 && identity.isNode(doc.contents)) {
          const tags = {};
          visit.visit(doc.contents, (_key, node) => {
            if (identity.isNode(node) && node.tag)
              tags[node.tag] = true;
          });
          tagNames = Object.keys(tags);
        } else
          tagNames = [];
        for (const [handle, prefix] of tagEntries) {
          if (handle === "!!" && prefix === "tag:yaml.org,2002:")
            continue;
          if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
            lines.push(`%TAG ${handle} ${prefix}`);
        }
        return lines.join("\n");
      }
    };
    Directives.defaultYaml = { explicit: false, version: "1.2" };
    Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };
    exports.Directives = Directives;
  }
});

// ../../node_modules/yaml/dist/doc/anchors.js
var require_anchors = __commonJS({
  "../../node_modules/yaml/dist/doc/anchors.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    function anchorIsValid(anchor) {
      if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
        const sa = JSON.stringify(anchor);
        const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
        throw new Error(msg);
      }
      return true;
    }
    function anchorNames(root) {
      const anchors = /* @__PURE__ */ new Set();
      visit.visit(root, {
        Value(_key, node) {
          if (node.anchor)
            anchors.add(node.anchor);
        }
      });
      return anchors;
    }
    function findNewAnchor(prefix, exclude) {
      for (let i = 1; true; ++i) {
        const name = `${prefix}${i}`;
        if (!exclude.has(name))
          return name;
      }
    }
    function createNodeAnchors(doc, prefix) {
      const aliasObjects = [];
      const sourceObjects = /* @__PURE__ */ new Map();
      let prevAnchors = null;
      return {
        onAnchor: (source) => {
          aliasObjects.push(source);
          prevAnchors ?? (prevAnchors = anchorNames(doc));
          const anchor = findNewAnchor(prefix, prevAnchors);
          prevAnchors.add(anchor);
          return anchor;
        },
        /**
         * With circular references, the source node is only resolved after all
         * of its child nodes are. This is why anchors are set only after all of
         * the nodes have been created.
         */
        setAnchors: () => {
          for (const source of aliasObjects) {
            const ref = sourceObjects.get(source);
            if (typeof ref === "object" && ref.anchor && (identity.isScalar(ref.node) || identity.isCollection(ref.node))) {
              ref.node.anchor = ref.anchor;
            } else {
              const error = new Error("Failed to resolve repeated object (this should not happen)");
              error.source = source;
              throw error;
            }
          }
        },
        sourceObjects
      };
    }
    exports.anchorIsValid = anchorIsValid;
    exports.anchorNames = anchorNames;
    exports.createNodeAnchors = createNodeAnchors;
    exports.findNewAnchor = findNewAnchor;
  }
});

// ../../node_modules/yaml/dist/doc/applyReviver.js
var require_applyReviver = __commonJS({
  "../../node_modules/yaml/dist/doc/applyReviver.js"(exports) {
    "use strict";
    function applyReviver(reviver, obj, key, val) {
      if (val && typeof val === "object") {
        if (Array.isArray(val)) {
          for (let i = 0, len = val.length; i < len; ++i) {
            const v0 = val[i];
            const v1 = applyReviver(reviver, val, String(i), v0);
            if (v1 === void 0)
              delete val[i];
            else if (v1 !== v0)
              val[i] = v1;
          }
        } else if (val instanceof Map) {
          for (const k of Array.from(val.keys())) {
            const v0 = val.get(k);
            const v1 = applyReviver(reviver, val, k, v0);
            if (v1 === void 0)
              val.delete(k);
            else if (v1 !== v0)
              val.set(k, v1);
          }
        } else if (val instanceof Set) {
          for (const v0 of Array.from(val)) {
            const v1 = applyReviver(reviver, val, v0, v0);
            if (v1 === void 0)
              val.delete(v0);
            else if (v1 !== v0) {
              val.delete(v0);
              val.add(v1);
            }
          }
        } else {
          for (const [k, v0] of Object.entries(val)) {
            const v1 = applyReviver(reviver, val, k, v0);
            if (v1 === void 0)
              delete val[k];
            else if (v1 !== v0)
              val[k] = v1;
          }
        }
      }
      return reviver.call(obj, key, val);
    }
    exports.applyReviver = applyReviver;
  }
});

// ../../node_modules/yaml/dist/nodes/toJS.js
var require_toJS = __commonJS({
  "../../node_modules/yaml/dist/nodes/toJS.js"(exports) {
    "use strict";
    var identity = require_identity();
    function toJS(value, arg, ctx) {
      if (Array.isArray(value))
        return value.map((v, i) => toJS(v, String(i), ctx));
      if (value && typeof value.toJSON === "function") {
        if (!ctx || !identity.hasAnchor(value))
          return value.toJSON(arg, ctx);
        const data = { aliasCount: 0, count: 1, res: void 0 };
        ctx.anchors.set(value, data);
        ctx.onCreate = (res2) => {
          data.res = res2;
          delete ctx.onCreate;
        };
        const res = value.toJSON(arg, ctx);
        if (ctx.onCreate)
          ctx.onCreate(res);
        return res;
      }
      if (typeof value === "bigint" && !ctx?.keep)
        return Number(value);
      return value;
    }
    exports.toJS = toJS;
  }
});

// ../../node_modules/yaml/dist/nodes/Node.js
var require_Node = __commonJS({
  "../../node_modules/yaml/dist/nodes/Node.js"(exports) {
    "use strict";
    var applyReviver = require_applyReviver();
    var identity = require_identity();
    var toJS = require_toJS();
    var NodeBase = class {
      constructor(type) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: type });
      }
      /** Create a copy of this node.  */
      clone() {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** A plain JavaScript representation of this node. */
      toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        if (!identity.isDocument(doc))
          throw new TypeError("A document argument is required");
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc,
          keep: true,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this, "", ctx);
        if (typeof onAnchor === "function")
          for (const { count, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
    };
    exports.NodeBase = NodeBase;
  }
});

// ../../node_modules/yaml/dist/nodes/Alias.js
var require_Alias = __commonJS({
  "../../node_modules/yaml/dist/nodes/Alias.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var visit = require_visit();
    var identity = require_identity();
    var Node2 = require_Node();
    var toJS = require_toJS();
    var Alias = class extends Node2.NodeBase {
      constructor(source) {
        super(identity.ALIAS);
        this.source = source;
        Object.defineProperty(this, "tag", {
          set() {
            throw new Error("Alias nodes cannot have tags");
          }
        });
      }
      /**
       * Resolve the value of this alias within `doc`, finding the last
       * instance of the `source` anchor before this node.
       */
      resolve(doc, ctx) {
        if (ctx?.maxAliasCount === 0)
          throw new ReferenceError("Alias resolution is disabled");
        let nodes;
        if (ctx?.aliasResolveCache) {
          nodes = ctx.aliasResolveCache;
        } else {
          nodes = [];
          visit.visit(doc, {
            Node: (_key, node) => {
              if (identity.isAlias(node) || identity.hasAnchor(node))
                nodes.push(node);
            }
          });
          if (ctx)
            ctx.aliasResolveCache = nodes;
        }
        let found = void 0;
        for (const node of nodes) {
          if (node === this)
            break;
          if (node.anchor === this.source)
            found = node;
        }
        if (found && ctx) {
          const { anchors: anchors2, doc: doc2, maxAliasCount } = ctx;
          let data = anchors2.get(found);
          if (!data) {
            toJS.toJS(found, null, ctx);
            data = anchors2.get(found);
          }
          if (data?.res === void 0) {
            const msg = "This should not happen: Alias anchor was not resolved?";
            throw new ReferenceError(msg);
          }
          if (maxAliasCount >= 0) {
            data.count += 1;
            if (data.aliasCount === 0)
              data.aliasCount = getAliasCount(doc2, found, anchors2);
            if (data.count * data.aliasCount > maxAliasCount) {
              const msg = "Excessive alias count indicates a resource exhaustion attack";
              throw new ReferenceError(msg);
            }
          }
        }
        return found;
      }
      toJSON(_arg, ctx) {
        if (!ctx)
          return { source: this.source };
        const source = this.resolve(ctx.doc, ctx);
        if (!source) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new ReferenceError(msg);
        }
        return ctx.anchors.get(source).res;
      }
      toString(ctx, _onComment, _onChompKeep) {
        const src = `*${this.source}`;
        if (ctx) {
          anchors.anchorIsValid(this.source);
          if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
            const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
            throw new Error(msg);
          }
          if (ctx.implicitKey)
            return `${src} `;
        }
        return src;
      }
    };
    function getAliasCount(doc, node, anchors2) {
      if (identity.isAlias(node)) {
        const source = node.resolve(doc);
        const anchor = anchors2 && source && anchors2.get(source);
        return anchor ? anchor.count * anchor.aliasCount : 0;
      } else if (identity.isCollection(node)) {
        let count = 0;
        for (const item of node.items) {
          const c = getAliasCount(doc, item, anchors2);
          if (c > count)
            count = c;
        }
        return count;
      } else if (identity.isPair(node)) {
        const kc = getAliasCount(doc, node.key, anchors2);
        const vc = getAliasCount(doc, node.value, anchors2);
        return Math.max(kc, vc);
      }
      return 1;
    }
    exports.Alias = Alias;
  }
});

// ../../node_modules/yaml/dist/nodes/Scalar.js
var require_Scalar = __commonJS({
  "../../node_modules/yaml/dist/nodes/Scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Node2 = require_Node();
    var toJS = require_toJS();
    var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
    var Scalar = class extends Node2.NodeBase {
      constructor(value) {
        super(identity.SCALAR);
        this.value = value;
      }
      toJSON(arg, ctx) {
        return ctx?.keep ? this.value : toJS.toJS(this.value, arg, ctx);
      }
      toString() {
        return String(this.value);
      }
    };
    Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
    Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
    Scalar.PLAIN = "PLAIN";
    Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
    Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";
    exports.Scalar = Scalar;
    exports.isScalarValue = isScalarValue;
  }
});

// ../../node_modules/yaml/dist/doc/createNode.js
var require_createNode = __commonJS({
  "../../node_modules/yaml/dist/doc/createNode.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var defaultTagPrefix = "tag:yaml.org,2002:";
    function findTagObject(value, tagName, tags) {
      if (tagName) {
        const match = tags.filter((t) => t.tag === tagName);
        const tagObj = match.find((t) => !t.format) ?? match[0];
        if (!tagObj)
          throw new Error(`Tag ${tagName} not found`);
        return tagObj;
      }
      return tags.find((t) => t.identify?.(value) && !t.format);
    }
    function createNode(value, tagName, ctx) {
      if (identity.isDocument(value))
        value = value.contents;
      if (identity.isNode(value))
        return value;
      if (identity.isPair(value)) {
        const map = ctx.schema[identity.MAP].createNode?.(ctx.schema, null, ctx);
        map.items.push(value);
        return map;
      }
      if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
        value = value.valueOf();
      }
      const { aliasDuplicateObjects, onAnchor, onTagObj, schema, sourceObjects } = ctx;
      let ref = void 0;
      if (aliasDuplicateObjects && value && typeof value === "object") {
        ref = sourceObjects.get(value);
        if (ref) {
          ref.anchor ?? (ref.anchor = onAnchor(value));
          return new Alias.Alias(ref.anchor);
        } else {
          ref = { anchor: null, node: null };
          sourceObjects.set(value, ref);
        }
      }
      if (tagName?.startsWith("!!"))
        tagName = defaultTagPrefix + tagName.slice(2);
      let tagObj = findTagObject(value, tagName, schema.tags);
      if (!tagObj) {
        if (value && typeof value.toJSON === "function") {
          value = value.toJSON();
        }
        if (!value || typeof value !== "object") {
          const node2 = new Scalar.Scalar(value);
          if (ref)
            ref.node = node2;
          return node2;
        }
        tagObj = value instanceof Map ? schema[identity.MAP] : Symbol.iterator in Object(value) ? schema[identity.SEQ] : schema[identity.MAP];
      }
      if (onTagObj) {
        onTagObj(tagObj);
        delete ctx.onTagObj;
      }
      const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar.Scalar(value);
      if (tagName)
        node.tag = tagName;
      else if (!tagObj.default)
        node.tag = tagObj.tag;
      if (ref)
        ref.node = node;
      return node;
    }
    exports.createNode = createNode;
  }
});

// ../../node_modules/yaml/dist/nodes/Collection.js
var require_Collection = __commonJS({
  "../../node_modules/yaml/dist/nodes/Collection.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var identity = require_identity();
    var Node2 = require_Node();
    function collectionFromPath(schema, path, value) {
      let v = value;
      for (let i = path.length - 1; i >= 0; --i) {
        const k = path[i];
        if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
          const a = [];
          a[k] = v;
          v = a;
        } else {
          v = /* @__PURE__ */ new Map([[k, v]]);
        }
      }
      return createNode.createNode(v, void 0, {
        aliasDuplicateObjects: false,
        keepUndefined: false,
        onAnchor: () => {
          throw new Error("This should not happen, please report a bug.");
        },
        schema,
        sourceObjects: /* @__PURE__ */ new Map()
      });
    }
    var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;
    var Collection = class extends Node2.NodeBase {
      constructor(type, schema) {
        super(type);
        Object.defineProperty(this, "schema", {
          value: schema,
          configurable: true,
          enumerable: false,
          writable: true
        });
      }
      /**
       * Create a copy of this collection.
       *
       * @param schema - If defined, overwrites the original's schema
       */
      clone(schema) {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (schema)
          copy.schema = schema;
        copy.items = copy.items.map((it) => identity.isNode(it) || identity.isPair(it) ? it.clone(schema) : it);
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /**
       * Adds a value to the collection. For `!!map` and `!!omap` the value must
       * be a Pair instance or a `{ key, value }` object, which may not have a key
       * that already exists in the map.
       */
      addIn(path, value) {
        if (isEmptyPath(path))
          this.add(value);
        else {
          const [key, ...rest] = path;
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.addIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
      /**
       * Removes a value from the collection.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path) {
        const [key, ...rest] = path;
        if (rest.length === 0)
          return this.delete(key);
        const node = this.get(key, true);
        if (identity.isCollection(node))
          return node.deleteIn(rest);
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path, keepScalar) {
        const [key, ...rest] = path;
        const node = this.get(key, true);
        if (rest.length === 0)
          return !keepScalar && identity.isScalar(node) ? node.value : node;
        else
          return identity.isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
      }
      hasAllNullValues(allowScalar) {
        return this.items.every((node) => {
          if (!identity.isPair(node))
            return false;
          const n = node.value;
          return n == null || allowScalar && identity.isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
        });
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       */
      hasIn(path) {
        const [key, ...rest] = path;
        if (rest.length === 0)
          return this.has(key);
        const node = this.get(key, true);
        return identity.isCollection(node) ? node.hasIn(rest) : false;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path, value) {
        const [key, ...rest] = path;
        if (rest.length === 0) {
          this.set(key, value);
        } else {
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.setIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
    };
    exports.Collection = Collection;
    exports.collectionFromPath = collectionFromPath;
    exports.isEmptyPath = isEmptyPath;
  }
});

// ../../node_modules/yaml/dist/stringify/stringifyComment.js
var require_stringifyComment = __commonJS({
  "../../node_modules/yaml/dist/stringify/stringifyComment.js"(exports) {
    "use strict";
    var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
    function indentComment(comment, indent) {
      if (/^\n+$/.test(comment))
        return comment.substring(1);
      return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
    }
    var lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;
    exports.indentComment = indentComment;
    exports.lineComment = lineComment;
    exports.stringifyComment = stringifyComment;
  }
});

// ../../node_modules/yaml/dist/stringify/foldFlowLines.js
var require_foldFlowLines = __commonJS({
  "../../node_modules/yaml/dist/stringify/foldFlowLines.js"(exports) {
    "use strict";
    var FOLD_FLOW = "flow";
    var FOLD_BLOCK = "block";
    var FOLD_QUOTED = "quoted";
    function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
      if (!lineWidth || lineWidth < 0)
        return text;
      if (lineWidth < minContentWidth)
        minContentWidth = 0;
      const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
      if (text.length <= endStep)
        return text;
      const folds = [];
      const escapedFolds = {};
      let end = lineWidth - indent.length;
      if (typeof indentAtStart === "number") {
        if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
          folds.push(0);
        else
          end = lineWidth - indentAtStart;
      }
      let split = void 0;
      let prev = void 0;
      let overflow = false;
      let i = -1;
      let escStart = -1;
      let escEnd = -1;
      if (mode === FOLD_BLOCK) {
        i = consumeMoreIndentedLines(text, i, indent.length);
        if (i !== -1)
          end = i + endStep;
      }
      for (let ch; ch = text[i += 1]; ) {
        if (mode === FOLD_QUOTED && ch === "\\") {
          escStart = i;
          switch (text[i + 1]) {
            case "x":
              i += 3;
              break;
            case "u":
              i += 5;
              break;
            case "U":
              i += 9;
              break;
            default:
              i += 1;
          }
          escEnd = i;
        }
        if (ch === "\n") {
          if (mode === FOLD_BLOCK)
            i = consumeMoreIndentedLines(text, i, indent.length);
          end = i + indent.length + endStep;
          split = void 0;
        } else {
          if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
            const next = text[i + 1];
            if (next && next !== " " && next !== "\n" && next !== "	")
              split = i;
          }
          if (i >= end) {
            if (split) {
              folds.push(split);
              end = split + endStep;
              split = void 0;
            } else if (mode === FOLD_QUOTED) {
              while (prev === " " || prev === "	") {
                prev = ch;
                ch = text[i += 1];
                overflow = true;
              }
              const j = i > escEnd + 1 ? i - 2 : escStart - 1;
              if (escapedFolds[j])
                return text;
              folds.push(j);
              escapedFolds[j] = true;
              end = j + endStep;
              split = void 0;
            } else {
              overflow = true;
            }
          }
        }
        prev = ch;
      }
      if (overflow && onOverflow)
        onOverflow();
      if (folds.length === 0)
        return text;
      if (onFold)
        onFold();
      let res = text.slice(0, folds[0]);
      for (let i2 = 0; i2 < folds.length; ++i2) {
        const fold2 = folds[i2];
        const end2 = folds[i2 + 1] || text.length;
        if (fold2 === 0)
          res = `
${indent}${text.slice(0, end2)}`;
        else {
          if (mode === FOLD_QUOTED && escapedFolds[fold2])
            res += `${text[fold2]}\\`;
          res += `
${indent}${text.slice(fold2 + 1, end2)}`;
        }
      }
      return res;
    }
    function consumeMoreIndentedLines(text, i, indent) {
      let end = i;
      let start = i + 1;
      let ch = text[start];
      while (ch === " " || ch === "	") {
        if (i < start + indent) {
          ch = text[++i];
        } else {
          do {
            ch = text[++i];
          } while (ch && ch !== "\n");
          end = i;
          start = i + 1;
          ch = text[start];
        }
      }
      return end;
    }
    exports.FOLD_BLOCK = FOLD_BLOCK;
    exports.FOLD_FLOW = FOLD_FLOW;
    exports.FOLD_QUOTED = FOLD_QUOTED;
    exports.foldFlowLines = foldFlowLines;
  }
});

// ../../node_modules/yaml/dist/stringify/stringifyString.js
var require_stringifyString = __commonJS({
  "../../node_modules/yaml/dist/stringify/stringifyString.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var foldFlowLines = require_foldFlowLines();
    var getFoldOptions = (ctx, isBlock) => ({
      indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
      lineWidth: ctx.options.lineWidth,
      minContentWidth: ctx.options.minContentWidth
    });
    var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
    function lineLengthOverLimit(str, lineWidth, indentLength) {
      if (!lineWidth || lineWidth < 0)
        return false;
      const limit = lineWidth - indentLength;
      const strLen = str.length;
      if (strLen <= limit)
        return false;
      for (let i = 0, start = 0; i < strLen; ++i) {
        if (str[i] === "\n") {
          if (i - start > limit)
            return true;
          start = i + 1;
          if (strLen - start <= limit)
            return false;
        }
      }
      return true;
    }
    function doubleQuotedString(value, ctx) {
      const json = JSON.stringify(value);
      if (ctx.options.doubleQuotedAsJSON)
        return json;
      const { implicitKey } = ctx;
      const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      let str = "";
      let start = 0;
      for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
        if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
          str += json.slice(start, i) + "\\ ";
          i += 1;
          start = i;
          ch = "\\";
        }
        if (ch === "\\")
          switch (json[i + 1]) {
            case "u":
              {
                str += json.slice(start, i);
                const code = json.substr(i + 2, 4);
                switch (code) {
                  case "0000":
                    str += "\\0";
                    break;
                  case "0007":
                    str += "\\a";
                    break;
                  case "000b":
                    str += "\\v";
                    break;
                  case "001b":
                    str += "\\e";
                    break;
                  case "0085":
                    str += "\\N";
                    break;
                  case "00a0":
                    str += "\\_";
                    break;
                  case "2028":
                    str += "\\L";
                    break;
                  case "2029":
                    str += "\\P";
                    break;
                  default:
                    if (code.substr(0, 2) === "00")
                      str += "\\x" + code.substr(2);
                    else
                      str += json.substr(i, 6);
                }
                i += 5;
                start = i + 1;
              }
              break;
            case "n":
              if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
                i += 1;
              } else {
                str += json.slice(start, i) + "\n\n";
                while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                  str += "\n";
                  i += 2;
                }
                str += indent;
                if (json[i + 2] === " ")
                  str += "\\";
                i += 1;
                start = i + 1;
              }
              break;
            default:
              i += 1;
          }
      }
      str = start ? str + json.slice(start) : json;
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_QUOTED, getFoldOptions(ctx, false));
    }
    function singleQuotedString(value, ctx) {
      if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
        return doubleQuotedString(value, ctx);
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
      return ctx.implicitKey ? res : foldFlowLines.foldFlowLines(res, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    function quotedString(value, ctx) {
      const { singleQuote } = ctx.options;
      let qs;
      if (singleQuote === false)
        qs = doubleQuotedString;
      else {
        const hasDouble = value.includes('"');
        const hasSingle = value.includes("'");
        if (hasDouble && !hasSingle)
          qs = singleQuotedString;
        else if (hasSingle && !hasDouble)
          qs = doubleQuotedString;
        else
          qs = singleQuote ? singleQuotedString : doubleQuotedString;
      }
      return qs(value, ctx);
    }
    var blockEndNewlines;
    try {
      blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
    } catch {
      blockEndNewlines = /\n+(?!\n|$)/g;
    }
    function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
      const { blockQuote, commentString, lineWidth } = ctx.options;
      if (!blockQuote || /\n[\t ]+$/.test(value)) {
        return quotedString(value, ctx);
      }
      const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
      const literal2 = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.Scalar.BLOCK_FOLDED ? false : type === Scalar.Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
      if (!value)
        return literal2 ? "|\n" : ">\n";
      let chomp;
      let endStart;
      for (endStart = value.length; endStart > 0; --endStart) {
        const ch = value[endStart - 1];
        if (ch !== "\n" && ch !== "	" && ch !== " ")
          break;
      }
      let end = value.substring(endStart);
      const endNlPos = end.indexOf("\n");
      if (endNlPos === -1) {
        chomp = "-";
      } else if (value === end || endNlPos !== end.length - 1) {
        chomp = "+";
        if (onChompKeep)
          onChompKeep();
      } else {
        chomp = "";
      }
      if (end) {
        value = value.slice(0, -end.length);
        if (end[end.length - 1] === "\n")
          end = end.slice(0, -1);
        end = end.replace(blockEndNewlines, `$&${indent}`);
      }
      let startWithSpace = false;
      let startEnd;
      let startNlPos = -1;
      for (startEnd = 0; startEnd < value.length; ++startEnd) {
        const ch = value[startEnd];
        if (ch === " ")
          startWithSpace = true;
        else if (ch === "\n")
          startNlPos = startEnd;
        else
          break;
      }
      let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
      if (start) {
        value = value.substring(start.length);
        start = start.replace(/\n+/g, `$&${indent}`);
      }
      const indentSize = indent ? "2" : "1";
      let header = (startWithSpace ? indentSize : "") + chomp;
      if (comment) {
        header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
        if (onComment)
          onComment();
      }
      if (!literal2) {
        const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
        let literalFallback = false;
        const foldOptions = getFoldOptions(ctx, true);
        if (blockQuote !== "folded" && type !== Scalar.Scalar.BLOCK_FOLDED) {
          foldOptions.onOverflow = () => {
            literalFallback = true;
          };
        }
        const body = foldFlowLines.foldFlowLines(`${start}${foldedValue}${end}`, indent, foldFlowLines.FOLD_BLOCK, foldOptions);
        if (!literalFallback)
          return `>${header}
${indent}${body}`;
      }
      value = value.replace(/\n+/g, `$&${indent}`);
      return `|${header}
${indent}${start}${value}${end}`;
    }
    function plainString(item, ctx, onComment, onChompKeep) {
      const { type, value } = item;
      const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
      if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
        return quotedString(value, ctx);
      }
      if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
        return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
      }
      if (!implicitKey && !inFlow && type !== Scalar.Scalar.PLAIN && value.includes("\n")) {
        return blockString(item, ctx, onComment, onChompKeep);
      }
      if (containsDocumentMarker(value)) {
        if (indent === "") {
          ctx.forceBlockIndent = true;
          return blockString(item, ctx, onComment, onChompKeep);
        } else if (implicitKey && indent === indentStep) {
          return quotedString(value, ctx);
        }
      }
      const str = value.replace(/\n+/g, `$&
${indent}`);
      if (actualString) {
        const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
        const { compat, tags } = ctx.doc.schema;
        if (tags.some(test) || compat?.some(test))
          return quotedString(value, ctx);
      }
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    function stringifyString(item, ctx, onComment, onChompKeep) {
      const { implicitKey, inFlow } = ctx;
      const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
      let { type } = item;
      if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
        if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
          type = Scalar.Scalar.QUOTE_DOUBLE;
      }
      const _stringify = (_type) => {
        switch (_type) {
          case Scalar.Scalar.BLOCK_FOLDED:
          case Scalar.Scalar.BLOCK_LITERAL:
            return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
          case Scalar.Scalar.QUOTE_DOUBLE:
            return doubleQuotedString(ss.value, ctx);
          case Scalar.Scalar.QUOTE_SINGLE:
            return singleQuotedString(ss.value, ctx);
          case Scalar.Scalar.PLAIN:
            return plainString(ss, ctx, onComment, onChompKeep);
          default:
            return null;
        }
      };
      let res = _stringify(type);
      if (res === null) {
        const { defaultKeyType, defaultStringType } = ctx.options;
        const t = implicitKey && defaultKeyType || defaultStringType;
        res = _stringify(t);
        if (res === null)
          throw new Error(`Unsupported default string type ${t}`);
      }
      return res;
    }
    exports.stringifyString = stringifyString;
  }
});

// ../../node_modules/yaml/dist/stringify/stringify.js
var require_stringify = __commonJS({
  "../../node_modules/yaml/dist/stringify/stringify.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var identity = require_identity();
    var stringifyComment = require_stringifyComment();
    var stringifyString = require_stringifyString();
    function createStringifyContext(doc, options) {
      const opt = Object.assign({
        blockQuote: true,
        commentString: stringifyComment.stringifyComment,
        defaultKeyType: null,
        defaultStringType: "PLAIN",
        directives: null,
        doubleQuotedAsJSON: false,
        doubleQuotedMinMultiLineLength: 40,
        falseStr: "false",
        flowCollectionPadding: true,
        indentSeq: true,
        lineWidth: 80,
        minContentWidth: 20,
        nullStr: "null",
        simpleKeys: false,
        singleQuote: null,
        trailingComma: false,
        trueStr: "true",
        verifyAliasOrder: true
      }, doc.schema.toStringOptions, options);
      let inFlow;
      switch (opt.collectionStyle) {
        case "block":
          inFlow = false;
          break;
        case "flow":
          inFlow = true;
          break;
        default:
          inFlow = null;
      }
      return {
        anchors: /* @__PURE__ */ new Set(),
        doc,
        flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
        indent: "",
        indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
        inFlow,
        options: opt
      };
    }
    function getTagObject(tags, item) {
      if (item.tag) {
        const match = tags.filter((t) => t.tag === item.tag);
        if (match.length > 0)
          return match.find((t) => t.format === item.format) ?? match[0];
      }
      let tagObj = void 0;
      let obj;
      if (identity.isScalar(item)) {
        obj = item.value;
        let match = tags.filter((t) => t.identify?.(obj));
        if (match.length > 1) {
          const testMatch = match.filter((t) => t.test);
          if (testMatch.length > 0)
            match = testMatch;
        }
        tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
      } else {
        obj = item;
        tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
      }
      if (!tagObj) {
        const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
        throw new Error(`Tag not resolved for ${name} value`);
      }
      return tagObj;
    }
    function stringifyProps(node, tagObj, { anchors: anchors$1, doc }) {
      if (!doc.directives)
        return "";
      const props = [];
      const anchor = (identity.isScalar(node) || identity.isCollection(node)) && node.anchor;
      if (anchor && anchors.anchorIsValid(anchor)) {
        anchors$1.add(anchor);
        props.push(`&${anchor}`);
      }
      const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
      if (tag)
        props.push(doc.directives.tagString(tag));
      return props.join(" ");
    }
    function stringify(item, ctx, onComment, onChompKeep) {
      if (identity.isPair(item))
        return item.toString(ctx, onComment, onChompKeep);
      if (identity.isAlias(item)) {
        if (ctx.doc.directives)
          return item.toString(ctx);
        if (ctx.resolvedAliases?.has(item)) {
          throw new TypeError(`Cannot stringify circular structure without alias nodes`);
        } else {
          if (ctx.resolvedAliases)
            ctx.resolvedAliases.add(item);
          else
            ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
          item = item.resolve(ctx.doc);
        }
      }
      let tagObj = void 0;
      const node = identity.isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
      tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
      const props = stringifyProps(node, tagObj, ctx);
      if (props.length > 0)
        ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
      const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity.isScalar(node) ? stringifyString.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
      if (!props)
        return str;
      return identity.isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
    }
    exports.createStringifyContext = createStringifyContext;
    exports.stringify = stringify;
  }
});

// ../../node_modules/yaml/dist/stringify/stringifyPair.js
var require_stringifyPair = __commonJS({
  "../../node_modules/yaml/dist/stringify/stringifyPair.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
      const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
      let keyComment = identity.isNode(key) && key.comment || null;
      if (simpleKeys) {
        if (keyComment) {
          throw new Error("With simple keys, key nodes cannot have comments");
        }
        if (identity.isCollection(key) || !identity.isNode(key) && typeof key === "object") {
          const msg = "With simple keys, collection cannot be used as a key value";
          throw new Error(msg);
        }
      }
      let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || identity.isCollection(key) || (identity.isScalar(key) ? key.type === Scalar.Scalar.BLOCK_FOLDED || key.type === Scalar.Scalar.BLOCK_LITERAL : typeof key === "object"));
      ctx = Object.assign({}, ctx, {
        allNullValues: false,
        implicitKey: !explicitKey && (simpleKeys || !allNullValues),
        indent: indent + indentStep
      });
      let keyCommentDone = false;
      let chompKeep = false;
      let str = stringify.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
      if (!explicitKey && !ctx.inFlow && str.length > 1024) {
        if (simpleKeys)
          throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
        explicitKey = true;
      }
      if (ctx.inFlow) {
        if (allNullValues || value == null) {
          if (keyCommentDone && onComment)
            onComment();
          return str === "" ? "?" : explicitKey ? `? ${str}` : str;
        }
      } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
        str = `? ${str}`;
        if (keyComment && !keyCommentDone) {
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        } else if (chompKeep && onChompKeep)
          onChompKeep();
        return str;
      }
      if (keyCommentDone)
        keyComment = null;
      if (explicitKey) {
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        str = `? ${str}
${indent}:`;
      } else {
        str = `${str}:`;
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
      }
      let vsb, vcb, valueComment;
      if (identity.isNode(value)) {
        vsb = !!value.spaceBefore;
        vcb = value.commentBefore;
        valueComment = value.comment;
      } else {
        vsb = false;
        vcb = null;
        valueComment = null;
        if (value && typeof value === "object")
          value = doc.createNode(value);
      }
      ctx.implicitKey = false;
      if (!explicitKey && !keyComment && identity.isScalar(value))
        ctx.indentAtStart = str.length + 1;
      chompKeep = false;
      if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && identity.isSeq(value) && !value.flow && !value.tag && !value.anchor) {
        ctx.indent = ctx.indent.substring(2);
      }
      let valueCommentDone = false;
      const valueStr = stringify.stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
      let ws = " ";
      if (keyComment || vsb || vcb) {
        ws = vsb ? "\n" : "";
        if (vcb) {
          const cs = commentString(vcb);
          ws += `
${stringifyComment.indentComment(cs, ctx.indent)}`;
        }
        if (valueStr === "" && !ctx.inFlow) {
          if (ws === "\n" && valueComment)
            ws = "\n\n";
        } else {
          ws += `
${ctx.indent}`;
        }
      } else if (!explicitKey && identity.isCollection(value)) {
        const vs0 = valueStr[0];
        const nl0 = valueStr.indexOf("\n");
        const hasNewline = nl0 !== -1;
        const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
        if (hasNewline || !flow) {
          let hasPropsLine = false;
          if (hasNewline && (vs0 === "&" || vs0 === "!")) {
            let sp0 = valueStr.indexOf(" ");
            if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
              sp0 = valueStr.indexOf(" ", sp0 + 1);
            }
            if (sp0 === -1 || nl0 < sp0)
              hasPropsLine = true;
          }
          if (!hasPropsLine)
            ws = `
${ctx.indent}`;
        }
      } else if (valueStr === "" || valueStr[0] === "\n") {
        ws = "";
      }
      str += ws + valueStr;
      if (ctx.inFlow) {
        if (valueCommentDone && onComment)
          onComment();
      } else if (valueComment && !valueCommentDone) {
        str += stringifyComment.lineComment(str, ctx.indent, commentString(valueComment));
      } else if (chompKeep && onChompKeep) {
        onChompKeep();
      }
      return str;
    }
    exports.stringifyPair = stringifyPair;
  }
});

// ../../node_modules/yaml/dist/log.js
var require_log = __commonJS({
  "../../node_modules/yaml/dist/log.js"(exports) {
    "use strict";
    var node_process = __require("process");
    function debug(logLevel, ...messages) {
      if (logLevel === "debug")
        console.log(...messages);
    }
    function warn(logLevel, warning) {
      if (logLevel === "debug" || logLevel === "warn") {
        if (typeof node_process.emitWarning === "function")
          node_process.emitWarning(warning);
        else
          console.warn(warning);
      }
    }
    exports.debug = debug;
    exports.warn = warn;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/merge.js
var require_merge = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/merge.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var MERGE_KEY = "<<";
    var merge = {
      identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
      default: "key",
      tag: "tag:yaml.org,2002:merge",
      test: /^<<$/,
      resolve: () => Object.assign(new Scalar.Scalar(Symbol(MERGE_KEY)), {
        addToJSMap: addMergeToJSMap
      }),
      stringify: () => MERGE_KEY
    };
    var isMergeKey = (ctx, key) => (merge.identify(key) || identity.isScalar(key) && (!key.type || key.type === Scalar.Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
    function addMergeToJSMap(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (identity.isSeq(source))
        for (const it of source.items)
          mergeValue(ctx, map, it);
      else if (Array.isArray(source))
        for (const it of source)
          mergeValue(ctx, map, it);
      else
        mergeValue(ctx, map, source);
    }
    function mergeValue(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (!identity.isMap(source))
        throw new Error("Merge sources must be maps or map aliases");
      const srcMap = source.toJSON(null, ctx, Map);
      for (const [key, value2] of srcMap) {
        if (map instanceof Map) {
          if (!map.has(key))
            map.set(key, value2);
        } else if (map instanceof Set) {
          map.add(key);
        } else if (!Object.prototype.hasOwnProperty.call(map, key)) {
          Object.defineProperty(map, key, {
            value: value2,
            writable: true,
            enumerable: true,
            configurable: true
          });
        }
      }
      return map;
    }
    function resolveAliasValue(ctx, value) {
      return ctx && identity.isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
    }
    exports.addMergeToJSMap = addMergeToJSMap;
    exports.isMergeKey = isMergeKey;
    exports.merge = merge;
  }
});

// ../../node_modules/yaml/dist/nodes/addPairToJSMap.js
var require_addPairToJSMap = __commonJS({
  "../../node_modules/yaml/dist/nodes/addPairToJSMap.js"(exports) {
    "use strict";
    var log = require_log();
    var merge = require_merge();
    var stringify = require_stringify();
    var identity = require_identity();
    var toJS = require_toJS();
    function addPairToJSMap(ctx, map, { key, value }) {
      if (identity.isNode(key) && key.addToJSMap)
        key.addToJSMap(ctx, map, value);
      else if (merge.isMergeKey(ctx, key))
        merge.addMergeToJSMap(ctx, map, value);
      else {
        const jsKey = toJS.toJS(key, "", ctx);
        if (map instanceof Map) {
          map.set(jsKey, toJS.toJS(value, jsKey, ctx));
        } else if (map instanceof Set) {
          map.add(jsKey);
        } else {
          const stringKey = stringifyKey(key, jsKey, ctx);
          const jsValue = toJS.toJS(value, stringKey, ctx);
          if (stringKey in map)
            Object.defineProperty(map, stringKey, {
              value: jsValue,
              writable: true,
              enumerable: true,
              configurable: true
            });
          else
            map[stringKey] = jsValue;
        }
      }
      return map;
    }
    function stringifyKey(key, jsKey, ctx) {
      if (jsKey === null)
        return "";
      if (typeof jsKey !== "object")
        return String(jsKey);
      if (identity.isNode(key) && ctx?.doc) {
        const strCtx = stringify.createStringifyContext(ctx.doc, {});
        strCtx.anchors = /* @__PURE__ */ new Set();
        for (const node of ctx.anchors.keys())
          strCtx.anchors.add(node.anchor);
        strCtx.inFlow = true;
        strCtx.inStringifyKey = true;
        const strKey = key.toString(strCtx);
        if (!ctx.mapKeyWarned) {
          let jsonStr = JSON.stringify(strKey);
          if (jsonStr.length > 40)
            jsonStr = jsonStr.substring(0, 36) + '..."';
          log.warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
          ctx.mapKeyWarned = true;
        }
        return strKey;
      }
      return JSON.stringify(jsKey);
    }
    exports.addPairToJSMap = addPairToJSMap;
  }
});

// ../../node_modules/yaml/dist/nodes/Pair.js
var require_Pair = __commonJS({
  "../../node_modules/yaml/dist/nodes/Pair.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyPair = require_stringifyPair();
    var addPairToJSMap = require_addPairToJSMap();
    var identity = require_identity();
    function createPair(key, value, ctx) {
      const k = createNode.createNode(key, void 0, ctx);
      const v = createNode.createNode(value, void 0, ctx);
      return new Pair(k, v);
    }
    var Pair = class _Pair {
      constructor(key, value = null) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.PAIR });
        this.key = key;
        this.value = value;
      }
      clone(schema) {
        let { key, value } = this;
        if (identity.isNode(key))
          key = key.clone(schema);
        if (identity.isNode(value))
          value = value.clone(schema);
        return new _Pair(key, value);
      }
      toJSON(_, ctx) {
        const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        return addPairToJSMap.addPairToJSMap(ctx, pair, this);
      }
      toString(ctx, onComment, onChompKeep) {
        return ctx?.doc ? stringifyPair.stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
      }
    };
    exports.Pair = Pair;
    exports.createPair = createPair;
  }
});

// ../../node_modules/yaml/dist/stringify/stringifyCollection.js
var require_stringifyCollection = __commonJS({
  "../../node_modules/yaml/dist/stringify/stringifyCollection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyCollection(collection, ctx, options) {
      const flow = ctx.inFlow ?? collection.flow;
      const stringify2 = flow ? stringifyFlowCollection : stringifyBlockCollection;
      return stringify2(collection, ctx, options);
    }
    function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
      const { indent, options: { commentString } } = ctx;
      const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
      let chompKeep = false;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment2 = null;
        if (identity.isNode(item)) {
          if (!chompKeep && item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
          if (item.comment)
            comment2 = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (!chompKeep && ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
          }
        }
        chompKeep = false;
        let str2 = stringify.stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
        if (comment2)
          str2 += stringifyComment.lineComment(str2, itemIndent, commentString(comment2));
        if (chompKeep && comment2)
          chompKeep = false;
        lines.push(blockItemPrefix + str2);
      }
      let str;
      if (lines.length === 0) {
        str = flowChars.start + flowChars.end;
      } else {
        str = lines[0];
        for (let i = 1; i < lines.length; ++i) {
          const line = lines[i];
          str += line ? `
${indent}${line}` : "\n";
        }
      }
      if (comment) {
        str += "\n" + stringifyComment.indentComment(commentString(comment), indent);
        if (onComment)
          onComment();
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
      const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
      itemIndent += indentStep;
      const itemCtx = Object.assign({}, ctx, {
        indent: itemIndent,
        inFlow: true,
        type: null
      });
      let reqNewline = false;
      let linesAtValue = 0;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment = null;
        if (identity.isNode(item)) {
          if (item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, false);
          if (item.comment)
            comment = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, false);
            if (ik.comment)
              reqNewline = true;
          }
          const iv = identity.isNode(item.value) ? item.value : null;
          if (iv) {
            if (iv.comment)
              comment = iv.comment;
            if (iv.commentBefore)
              reqNewline = true;
          } else if (item.value == null && ik?.comment) {
            comment = ik.comment;
          }
        }
        if (comment)
          reqNewline = true;
        let str = stringify.stringify(item, itemCtx, () => comment = null);
        reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
        if (i < items.length - 1) {
          str += ",";
        } else if (ctx.options.trailingComma) {
          if (ctx.options.lineWidth > 0) {
            reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
          }
          if (reqNewline) {
            str += ",";
          }
        }
        if (comment)
          str += stringifyComment.lineComment(str, itemIndent, commentString(comment));
        lines.push(str);
        linesAtValue = lines.length;
      }
      const { start, end } = flowChars;
      if (lines.length === 0) {
        return start + end;
      } else {
        if (!reqNewline) {
          const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
          reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
        }
        if (reqNewline) {
          let str = start;
          for (const line of lines)
            str += line ? `
${indentStep}${indent}${line}` : "\n";
          return `${str}
${indent}${end}`;
        } else {
          return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
        }
      }
    }
    function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
      if (comment && chompKeep)
        comment = comment.replace(/^\n+/, "");
      if (comment) {
        const ic = stringifyComment.indentComment(commentString(comment), indent);
        lines.push(ic.trimStart());
      }
    }
    exports.stringifyCollection = stringifyCollection;
  }
});

// ../../node_modules/yaml/dist/nodes/YAMLMap.js
var require_YAMLMap = __commonJS({
  "../../node_modules/yaml/dist/nodes/YAMLMap.js"(exports) {
    "use strict";
    var stringifyCollection = require_stringifyCollection();
    var addPairToJSMap = require_addPairToJSMap();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    function findPair(items, key) {
      const k = identity.isScalar(key) ? key.value : key;
      for (const it of items) {
        if (identity.isPair(it)) {
          if (it.key === key || it.key === k)
            return it;
          if (identity.isScalar(it.key) && it.key.value === k)
            return it;
        }
      }
      return void 0;
    }
    var YAMLMap = class extends Collection.Collection {
      static get tagName() {
        return "tag:yaml.org,2002:map";
      }
      constructor(schema) {
        super(identity.MAP, schema);
        this.items = [];
      }
      /**
       * A generic collection parsing method that can be extended
       * to other node classes that inherit from YAMLMap
       */
      static from(schema, obj, ctx) {
        const { keepUndefined, replacer } = ctx;
        const map = new this(schema);
        const add = (key, value) => {
          if (typeof replacer === "function")
            value = replacer.call(obj, key, value);
          else if (Array.isArray(replacer) && !replacer.includes(key))
            return;
          if (value !== void 0 || keepUndefined)
            map.items.push(Pair.createPair(key, value, ctx));
        };
        if (obj instanceof Map) {
          for (const [key, value] of obj)
            add(key, value);
        } else if (obj && typeof obj === "object") {
          for (const key of Object.keys(obj))
            add(key, obj[key]);
        }
        if (typeof schema.sortMapEntries === "function") {
          map.items.sort(schema.sortMapEntries);
        }
        return map;
      }
      /**
       * Adds a value to the collection.
       *
       * @param overwrite - If not set `true`, using a key that is already in the
       *   collection will throw. Otherwise, overwrites the previous value.
       */
      add(pair, overwrite) {
        let _pair;
        if (identity.isPair(pair))
          _pair = pair;
        else if (!pair || typeof pair !== "object" || !("key" in pair)) {
          _pair = new Pair.Pair(pair, pair?.value);
        } else
          _pair = new Pair.Pair(pair.key, pair.value);
        const prev = findPair(this.items, _pair.key);
        const sortEntries = this.schema?.sortMapEntries;
        if (prev) {
          if (!overwrite)
            throw new Error(`Key ${_pair.key} already set`);
          if (identity.isScalar(prev.value) && Scalar.isScalarValue(_pair.value))
            prev.value.value = _pair.value;
          else
            prev.value = _pair.value;
        } else if (sortEntries) {
          const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
          if (i === -1)
            this.items.push(_pair);
          else
            this.items.splice(i, 0, _pair);
        } else {
          this.items.push(_pair);
        }
      }
      delete(key) {
        const it = findPair(this.items, key);
        if (!it)
          return false;
        const del = this.items.splice(this.items.indexOf(it), 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const it = findPair(this.items, key);
        const node = it?.value;
        return (!keepScalar && identity.isScalar(node) ? node.value : node) ?? void 0;
      }
      has(key) {
        return !!findPair(this.items, key);
      }
      set(key, value) {
        this.add(new Pair.Pair(key, value), true);
      }
      /**
       * @param ctx - Conversion context, originally set in Document#toJS()
       * @param {Class} Type - If set, forces the returned collection type
       * @returns Instance of Type, Map, or Object
       */
      toJSON(_, ctx, Type) {
        const map = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const item of this.items)
          addPairToJSMap.addPairToJSMap(ctx, map, item);
        return map;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        for (const item of this.items) {
          if (!identity.isPair(item))
            throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
        }
        if (!ctx.allNullValues && this.hasAllNullValues(false))
          ctx = Object.assign({}, ctx, { allNullValues: true });
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "",
          flowChars: { start: "{", end: "}" },
          itemIndent: ctx.indent || "",
          onChompKeep,
          onComment
        });
      }
    };
    exports.YAMLMap = YAMLMap;
    exports.findPair = findPair;
  }
});

// ../../node_modules/yaml/dist/schema/common/map.js
var require_map = __commonJS({
  "../../node_modules/yaml/dist/schema/common/map.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLMap = require_YAMLMap();
    var map = {
      collection: "map",
      default: true,
      nodeClass: YAMLMap.YAMLMap,
      tag: "tag:yaml.org,2002:map",
      resolve(map2, onError) {
        if (!identity.isMap(map2))
          onError("Expected a mapping for this tag");
        return map2;
      },
      createNode: (schema, obj, ctx) => YAMLMap.YAMLMap.from(schema, obj, ctx)
    };
    exports.map = map;
  }
});

// ../../node_modules/yaml/dist/nodes/YAMLSeq.js
var require_YAMLSeq = __commonJS({
  "../../node_modules/yaml/dist/nodes/YAMLSeq.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyCollection = require_stringifyCollection();
    var Collection = require_Collection();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var toJS = require_toJS();
    var YAMLSeq = class extends Collection.Collection {
      static get tagName() {
        return "tag:yaml.org,2002:seq";
      }
      constructor(schema) {
        super(identity.SEQ, schema);
        this.items = [];
      }
      add(value) {
        this.items.push(value);
      }
      /**
       * Removes a value from the collection.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       *
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return false;
        const del = this.items.splice(idx, 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return void 0;
        const it = this.items[idx];
        return !keepScalar && identity.isScalar(it) ? it.value : it;
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       */
      has(key) {
        const idx = asItemIndex(key);
        return typeof idx === "number" && idx < this.items.length;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       *
       * If `key` does not contain a representation of an integer, this will throw.
       * It may be wrapped in a `Scalar`.
       */
      set(key, value) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          throw new Error(`Expected a valid index, not ${key}.`);
        const prev = this.items[idx];
        if (identity.isScalar(prev) && Scalar.isScalarValue(value))
          prev.value = value;
        else
          this.items[idx] = value;
      }
      toJSON(_, ctx) {
        const seq = [];
        if (ctx?.onCreate)
          ctx.onCreate(seq);
        let i = 0;
        for (const item of this.items)
          seq.push(toJS.toJS(item, String(i++), ctx));
        return seq;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "- ",
          flowChars: { start: "[", end: "]" },
          itemIndent: (ctx.indent || "") + "  ",
          onChompKeep,
          onComment
        });
      }
      static from(schema, obj, ctx) {
        const { replacer } = ctx;
        const seq = new this(schema);
        if (obj && Symbol.iterator in Object(obj)) {
          let i = 0;
          for (let it of obj) {
            if (typeof replacer === "function") {
              const key = obj instanceof Set ? it : String(i++);
              it = replacer.call(obj, key, it);
            }
            seq.items.push(createNode.createNode(it, void 0, ctx));
          }
        }
        return seq;
      }
    };
    function asItemIndex(key) {
      let idx = identity.isScalar(key) ? key.value : key;
      if (idx && typeof idx === "string")
        idx = Number(idx);
      return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
    }
    exports.YAMLSeq = YAMLSeq;
  }
});

// ../../node_modules/yaml/dist/schema/common/seq.js
var require_seq = __commonJS({
  "../../node_modules/yaml/dist/schema/common/seq.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLSeq = require_YAMLSeq();
    var seq = {
      collection: "seq",
      default: true,
      nodeClass: YAMLSeq.YAMLSeq,
      tag: "tag:yaml.org,2002:seq",
      resolve(seq2, onError) {
        if (!identity.isSeq(seq2))
          onError("Expected a sequence for this tag");
        return seq2;
      },
      createNode: (schema, obj, ctx) => YAMLSeq.YAMLSeq.from(schema, obj, ctx)
    };
    exports.seq = seq;
  }
});

// ../../node_modules/yaml/dist/schema/common/string.js
var require_string = __commonJS({
  "../../node_modules/yaml/dist/schema/common/string.js"(exports) {
    "use strict";
    var stringifyString = require_stringifyString();
    var string = {
      identify: (value) => typeof value === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str) => str,
      stringify(item, ctx, onComment, onChompKeep) {
        ctx = Object.assign({ actualString: true }, ctx);
        return stringifyString.stringifyString(item, ctx, onComment, onChompKeep);
      }
    };
    exports.string = string;
  }
});

// ../../node_modules/yaml/dist/schema/common/null.js
var require_null = __commonJS({
  "../../node_modules/yaml/dist/schema/common/null.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var nullTag = {
      identify: (value) => value == null,
      createNode: () => new Scalar.Scalar(null),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^(?:~|[Nn]ull|NULL)?$/,
      resolve: () => new Scalar.Scalar(null),
      stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
    };
    exports.nullTag = nullTag;
  }
});

// ../../node_modules/yaml/dist/schema/core/bool.js
var require_bool = __commonJS({
  "../../node_modules/yaml/dist/schema/core/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var boolTag = {
      identify: (value) => typeof value === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
      resolve: (str) => new Scalar.Scalar(str[0] === "t" || str[0] === "T"),
      stringify({ source, value }, ctx) {
        if (source && boolTag.test.test(source)) {
          const sv2 = source[0] === "t" || source[0] === "T";
          if (value === sv2)
            return source;
        }
        return value ? ctx.options.trueStr : ctx.options.falseStr;
      }
    };
    exports.boolTag = boolTag;
  }
});

// ../../node_modules/yaml/dist/stringify/stringifyNumber.js
var require_stringifyNumber = __commonJS({
  "../../node_modules/yaml/dist/stringify/stringifyNumber.js"(exports) {
    "use strict";
    function stringifyNumber({ format, minFractionDigits, tag, value }) {
      if (typeof value === "bigint")
        return String(value);
      const num2 = typeof value === "number" ? value : Number(value);
      if (!isFinite(num2))
        return isNaN(num2) ? ".nan" : num2 < 0 ? "-.inf" : ".inf";
      let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
      if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
        let i = n.indexOf(".");
        if (i < 0) {
          i = n.length;
          n += ".";
        }
        let d = minFractionDigits - (n.length - i - 1);
        while (d-- > 0)
          n += "0";
      }
      return n;
    }
    exports.stringifyNumber = stringifyNumber;
  }
});

// ../../node_modules/yaml/dist/schema/core/float.js
var require_float = __commonJS({
  "../../node_modules/yaml/dist/schema/core/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
      resolve: (str) => parseFloat(str),
      stringify(node) {
        const num2 = Number(node.value);
        return isFinite(num2) ? num2.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str));
        const dot = str.indexOf(".");
        if (dot !== -1 && str[str.length - 1] === "0")
          node.minFractionDigits = str.length - dot - 1;
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// ../../node_modules/yaml/dist/schema/core/int.js
var require_int = __commonJS({
  "../../node_modules/yaml/dist/schema/core/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value) && value >= 0)
        return prefix + value.toString(radix);
      return stringifyNumber.stringifyNumber(node);
    }
    var intOct = {
      identify: (value) => intIdentify(value) && value >= 0,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^0o[0-7]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
      stringify: (node) => intStringify(node, 8, "0o")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: (value) => intIdentify(value) && value >= 0,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^0x[0-9a-fA-F]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports.int = int;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// ../../node_modules/yaml/dist/schema/core/schema.js
var require_schema = __commonJS({
  "../../node_modules/yaml/dist/schema/core/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool = require_bool();
    var float = require_float();
    var int = require_int();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool.boolTag,
      int.intOct,
      int.int,
      int.intHex,
      float.floatNaN,
      float.floatExp,
      float.float
    ];
    exports.schema = schema;
  }
});

// ../../node_modules/yaml/dist/schema/json/schema.js
var require_schema2 = __commonJS({
  "../../node_modules/yaml/dist/schema/json/schema.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var map = require_map();
    var seq = require_seq();
    function intIdentify(value) {
      return typeof value === "bigint" || Number.isInteger(value);
    }
    var stringifyJSON = ({ value }) => JSON.stringify(value);
    var jsonScalars = [
      {
        identify: (value) => typeof value === "string",
        default: true,
        tag: "tag:yaml.org,2002:str",
        resolve: (str) => str,
        stringify: stringifyJSON
      },
      {
        identify: (value) => value == null,
        createNode: () => new Scalar.Scalar(null),
        default: true,
        tag: "tag:yaml.org,2002:null",
        test: /^null$/,
        resolve: () => null,
        stringify: stringifyJSON
      },
      {
        identify: (value) => typeof value === "boolean",
        default: true,
        tag: "tag:yaml.org,2002:bool",
        test: /^true$|^false$/,
        resolve: (str) => str === "true",
        stringify: stringifyJSON
      },
      {
        identify: intIdentify,
        default: true,
        tag: "tag:yaml.org,2002:int",
        test: /^-?(?:0|[1-9][0-9]*)$/,
        resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
        stringify: ({ value }) => intIdentify(value) ? value.toString() : JSON.stringify(value)
      },
      {
        identify: (value) => typeof value === "number",
        default: true,
        tag: "tag:yaml.org,2002:float",
        test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
        resolve: (str) => parseFloat(str),
        stringify: stringifyJSON
      }
    ];
    var jsonError = {
      default: true,
      tag: "",
      test: /^/,
      resolve(str, onError) {
        onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
        return str;
      }
    };
    var schema = [map.map, seq.seq].concat(jsonScalars, jsonError);
    exports.schema = schema;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/binary.js
var require_binary = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/binary.js"(exports) {
    "use strict";
    var node_buffer = __require("buffer");
    var Scalar = require_Scalar();
    var stringifyString = require_stringifyString();
    var binary2 = {
      identify: (value) => value instanceof Uint8Array,
      // Buffer inherits from Uint8Array
      default: false,
      tag: "tag:yaml.org,2002:binary",
      /**
       * Returns a Buffer in node and an Uint8Array in browsers
       *
       * To use the resulting buffer as an image, you'll want to do something like:
       *
       *   const blob = new Blob([buffer], { type: 'image/jpeg' })
       *   document.querySelector('#photo').src = URL.createObjectURL(blob)
       */
      resolve(src, onError) {
        if (typeof node_buffer.Buffer === "function") {
          return node_buffer.Buffer.from(src, "base64");
        } else if (typeof atob === "function") {
          const str = atob(src.replace(/[\n\r]/g, ""));
          const buffer = new Uint8Array(str.length);
          for (let i = 0; i < str.length; ++i)
            buffer[i] = str.charCodeAt(i);
          return buffer;
        } else {
          onError("This environment does not support reading binary tags; either Buffer or atob is required");
          return src;
        }
      },
      stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
        if (!value)
          return "";
        const buf = value;
        let str;
        if (typeof node_buffer.Buffer === "function") {
          str = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
        } else if (typeof btoa === "function") {
          let s = "";
          for (let i = 0; i < buf.length; ++i)
            s += String.fromCharCode(buf[i]);
          str = btoa(s);
        } else {
          throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
        }
        type ?? (type = Scalar.Scalar.BLOCK_LITERAL);
        if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
          const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
          const n = Math.ceil(str.length / lineWidth);
          const lines = new Array(n);
          for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
            lines[i] = str.substr(o, lineWidth);
          }
          str = lines.join(type === Scalar.Scalar.BLOCK_LITERAL ? "\n" : " ");
        }
        return stringifyString.stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
      }
    };
    exports.binary = binary2;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/pairs.js
var require_pairs = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/pairs.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLSeq = require_YAMLSeq();
    function resolvePairs(seq, onError) {
      if (identity.isSeq(seq)) {
        for (let i = 0; i < seq.items.length; ++i) {
          let item = seq.items[i];
          if (identity.isPair(item))
            continue;
          else if (identity.isMap(item)) {
            if (item.items.length > 1)
              onError("Each pair must have its own sequence indicator");
            const pair = item.items[0] || new Pair.Pair(new Scalar.Scalar(null));
            if (item.commentBefore)
              pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
            if (item.comment) {
              const cn = pair.value ?? pair.key;
              cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
            }
            item = pair;
          }
          seq.items[i] = identity.isPair(item) ? item : new Pair.Pair(item);
        }
      } else
        onError("Expected a sequence for this tag");
      return seq;
    }
    function createPairs(schema, iterable, ctx) {
      const { replacer } = ctx;
      const pairs2 = new YAMLSeq.YAMLSeq(schema);
      pairs2.tag = "tag:yaml.org,2002:pairs";
      let i = 0;
      if (iterable && Symbol.iterator in Object(iterable))
        for (let it of iterable) {
          if (typeof replacer === "function")
            it = replacer.call(iterable, String(i++), it);
          let key, value;
          if (Array.isArray(it)) {
            if (it.length === 2) {
              key = it[0];
              value = it[1];
            } else
              throw new TypeError(`Expected [key, value] tuple: ${it}`);
          } else if (it && it instanceof Object) {
            const keys = Object.keys(it);
            if (keys.length === 1) {
              key = keys[0];
              value = it[key];
            } else {
              throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
            }
          } else {
            key = it;
          }
          pairs2.items.push(Pair.createPair(key, value, ctx));
        }
      return pairs2;
    }
    var pairs = {
      collection: "seq",
      default: false,
      tag: "tag:yaml.org,2002:pairs",
      resolve: resolvePairs,
      createNode: createPairs
    };
    exports.createPairs = createPairs;
    exports.pairs = pairs;
    exports.resolvePairs = resolvePairs;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/omap.js
var require_omap = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/omap.js"(exports) {
    "use strict";
    var identity = require_identity();
    var toJS = require_toJS();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var pairs = require_pairs();
    var YAMLOMap = class _YAMLOMap extends YAMLSeq.YAMLSeq {
      constructor() {
        super();
        this.add = YAMLMap.YAMLMap.prototype.add.bind(this);
        this.delete = YAMLMap.YAMLMap.prototype.delete.bind(this);
        this.get = YAMLMap.YAMLMap.prototype.get.bind(this);
        this.has = YAMLMap.YAMLMap.prototype.has.bind(this);
        this.set = YAMLMap.YAMLMap.prototype.set.bind(this);
        this.tag = _YAMLOMap.tag;
      }
      /**
       * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
       * but TypeScript won't allow widening the signature of a child method.
       */
      toJSON(_, ctx) {
        if (!ctx)
          return super.toJSON(_);
        const map = /* @__PURE__ */ new Map();
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const pair of this.items) {
          let key, value;
          if (identity.isPair(pair)) {
            key = toJS.toJS(pair.key, "", ctx);
            value = toJS.toJS(pair.value, key, ctx);
          } else {
            key = toJS.toJS(pair, "", ctx);
          }
          if (map.has(key))
            throw new Error("Ordered maps must not include duplicate keys");
          map.set(key, value);
        }
        return map;
      }
      static from(schema, iterable, ctx) {
        const pairs$1 = pairs.createPairs(schema, iterable, ctx);
        const omap2 = new this();
        omap2.items = pairs$1.items;
        return omap2;
      }
    };
    YAMLOMap.tag = "tag:yaml.org,2002:omap";
    var omap = {
      collection: "seq",
      identify: (value) => value instanceof Map,
      nodeClass: YAMLOMap,
      default: false,
      tag: "tag:yaml.org,2002:omap",
      resolve(seq, onError) {
        const pairs$1 = pairs.resolvePairs(seq, onError);
        const seenKeys = [];
        for (const { key } of pairs$1.items) {
          if (identity.isScalar(key)) {
            if (seenKeys.includes(key.value)) {
              onError(`Ordered maps must not include duplicate keys: ${key.value}`);
            } else {
              seenKeys.push(key.value);
            }
          }
        }
        return Object.assign(new YAMLOMap(), pairs$1);
      },
      createNode: (schema, iterable, ctx) => YAMLOMap.from(schema, iterable, ctx)
    };
    exports.YAMLOMap = YAMLOMap;
    exports.omap = omap;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/bool.js
var require_bool2 = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function boolStringify({ value, source }, ctx) {
      const boolObj = value ? trueTag : falseTag;
      if (source && boolObj.test.test(source))
        return source;
      return value ? ctx.options.trueStr : ctx.options.falseStr;
    }
    var trueTag = {
      identify: (value) => value === true,
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
      resolve: () => new Scalar.Scalar(true),
      stringify: boolStringify
    };
    var falseTag = {
      identify: (value) => value === false,
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
      resolve: () => new Scalar.Scalar(false),
      stringify: boolStringify
    };
    exports.falseTag = falseTag;
    exports.trueTag = trueTag;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/float.js
var require_float2 = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
      resolve: (str) => parseFloat(str.replace(/_/g, "")),
      stringify(node) {
        const num2 = Number(node.value);
        return isFinite(num2) ? num2.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str.replace(/_/g, "")));
        const dot = str.indexOf(".");
        if (dot !== -1) {
          const f = str.substring(dot + 1).replace(/_/g, "");
          if (f[f.length - 1] === "0")
            node.minFractionDigits = f.length;
        }
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/int.js
var require_int2 = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    function intResolve(str, offset, radix, { intAsBigInt }) {
      const sign = str[0];
      if (sign === "-" || sign === "+")
        offset += 1;
      str = str.substring(offset).replace(/_/g, "");
      if (intAsBigInt) {
        switch (radix) {
          case 2:
            str = `0b${str}`;
            break;
          case 8:
            str = `0o${str}`;
            break;
          case 16:
            str = `0x${str}`;
            break;
        }
        const n2 = BigInt(str);
        return sign === "-" ? BigInt(-1) * n2 : n2;
      }
      const n = parseInt(str, radix);
      return sign === "-" ? -1 * n : n;
    }
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value)) {
        const str = value.toString(radix);
        return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
      }
      return stringifyNumber.stringifyNumber(node);
    }
    var intBin = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "BIN",
      test: /^[-+]?0b[0-1_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 2, opt),
      stringify: (node) => intStringify(node, 2, "0b")
    };
    var intOct = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^[-+]?0[0-7_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 1, 8, opt),
      stringify: (node) => intStringify(node, 8, "0")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9][0-9_]*$/,
      resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^[-+]?0x[0-9a-fA-F_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports.int = int;
    exports.intBin = intBin;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/set.js
var require_set = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/set.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSet = class _YAMLSet extends YAMLMap.YAMLMap {
      constructor(schema) {
        super(schema);
        this.tag = _YAMLSet.tag;
      }
      add(key) {
        let pair;
        if (identity.isPair(key))
          pair = key;
        else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
          pair = new Pair.Pair(key.key, null);
        else
          pair = new Pair.Pair(key, null);
        const prev = YAMLMap.findPair(this.items, pair.key);
        if (!prev)
          this.items.push(pair);
      }
      /**
       * If `keepPair` is `true`, returns the Pair matching `key`.
       * Otherwise, returns the value of that Pair's key.
       */
      get(key, keepPair) {
        const pair = YAMLMap.findPair(this.items, key);
        return !keepPair && identity.isPair(pair) ? identity.isScalar(pair.key) ? pair.key.value : pair.key : pair;
      }
      set(key, value) {
        if (typeof value !== "boolean")
          throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
        const prev = YAMLMap.findPair(this.items, key);
        if (prev && !value) {
          this.items.splice(this.items.indexOf(prev), 1);
        } else if (!prev && value) {
          this.items.push(new Pair.Pair(key));
        }
      }
      toJSON(_, ctx) {
        return super.toJSON(_, ctx, Set);
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        if (this.hasAllNullValues(true))
          return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
        else
          throw new Error("Set items must all have null values");
      }
      static from(schema, iterable, ctx) {
        const { replacer } = ctx;
        const set2 = new this(schema);
        if (iterable && Symbol.iterator in Object(iterable))
          for (let value of iterable) {
            if (typeof replacer === "function")
              value = replacer.call(iterable, value, value);
            set2.items.push(Pair.createPair(value, null, ctx));
          }
        return set2;
      }
    };
    YAMLSet.tag = "tag:yaml.org,2002:set";
    var set = {
      collection: "map",
      identify: (value) => value instanceof Set,
      nodeClass: YAMLSet,
      default: false,
      tag: "tag:yaml.org,2002:set",
      createNode: (schema, iterable, ctx) => YAMLSet.from(schema, iterable, ctx),
      resolve(map, onError) {
        if (identity.isMap(map)) {
          if (map.hasAllNullValues(true))
            return Object.assign(new YAMLSet(), map);
          else
            onError("Set items must all have null values");
        } else
          onError("Expected a mapping for this tag");
        return map;
      }
    };
    exports.YAMLSet = YAMLSet;
    exports.set = set;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/timestamp.js
var require_timestamp = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/timestamp.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    function parseSexagesimal(str, asBigInt) {
      const sign = str[0];
      const parts2 = sign === "-" || sign === "+" ? str.substring(1) : str;
      const num2 = (n) => asBigInt ? BigInt(n) : Number(n);
      const res = parts2.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num2(60) + num2(p), num2(0));
      return sign === "-" ? num2(-1) * res : res;
    }
    function stringifySexagesimal(node) {
      let { value } = node;
      let num2 = (n) => n;
      if (typeof value === "bigint")
        num2 = (n) => BigInt(n);
      else if (isNaN(value) || !isFinite(value))
        return stringifyNumber.stringifyNumber(node);
      let sign = "";
      if (value < 0) {
        sign = "-";
        value *= num2(-1);
      }
      const _60 = num2(60);
      const parts2 = [value % _60];
      if (value < 60) {
        parts2.unshift(0);
      } else {
        value = (value - parts2[0]) / _60;
        parts2.unshift(value % _60);
        if (value >= 60) {
          value = (value - parts2[0]) / _60;
          parts2.unshift(value);
        }
      }
      return sign + parts2.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
    }
    var intTime = {
      identify: (value) => typeof value === "bigint" || Number.isInteger(value),
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
      resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
      stringify: stringifySexagesimal
    };
    var floatTime = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
      resolve: (str) => parseSexagesimal(str, false),
      stringify: stringifySexagesimal
    };
    var timestamp = {
      identify: (value) => value instanceof Date,
      default: true,
      tag: "tag:yaml.org,2002:timestamp",
      // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
      // may be omitted altogether, resulting in a date format. In such a case, the time part is
      // assumed to be 00:00:00Z (start of day, UTC).
      test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
      resolve(str) {
        const match = str.match(timestamp.test);
        if (!match)
          throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
        const [, year, month, day, hour, minute, second] = match.map(Number);
        const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
        let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
        const tz = match[8];
        if (tz && tz !== "Z") {
          let d = parseSexagesimal(tz, false);
          if (Math.abs(d) < 30)
            d *= 60;
          date -= 6e4 * d;
        }
        return new Date(date);
      },
      stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
    };
    exports.floatTime = floatTime;
    exports.intTime = intTime;
    exports.timestamp = timestamp;
  }
});

// ../../node_modules/yaml/dist/schema/yaml-1.1/schema.js
var require_schema3 = __commonJS({
  "../../node_modules/yaml/dist/schema/yaml-1.1/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var binary2 = require_binary();
    var bool = require_bool2();
    var float = require_float2();
    var int = require_int2();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var set = require_set();
    var timestamp = require_timestamp();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool.trueTag,
      bool.falseTag,
      int.intBin,
      int.intOct,
      int.int,
      int.intHex,
      float.floatNaN,
      float.floatExp,
      float.float,
      binary2.binary,
      merge.merge,
      omap.omap,
      pairs.pairs,
      set.set,
      timestamp.intTime,
      timestamp.floatTime,
      timestamp.timestamp
    ];
    exports.schema = schema;
  }
});

// ../../node_modules/yaml/dist/schema/tags.js
var require_tags = __commonJS({
  "../../node_modules/yaml/dist/schema/tags.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool = require_bool();
    var float = require_float();
    var int = require_int();
    var schema = require_schema();
    var schema$1 = require_schema2();
    var binary2 = require_binary();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var schema$2 = require_schema3();
    var set = require_set();
    var timestamp = require_timestamp();
    var schemas = /* @__PURE__ */ new Map([
      ["core", schema.schema],
      ["failsafe", [map.map, seq.seq, string.string]],
      ["json", schema$1.schema],
      ["yaml11", schema$2.schema],
      ["yaml-1.1", schema$2.schema]
    ]);
    var tagsByName = {
      binary: binary2.binary,
      bool: bool.boolTag,
      float: float.float,
      floatExp: float.floatExp,
      floatNaN: float.floatNaN,
      floatTime: timestamp.floatTime,
      int: int.int,
      intHex: int.intHex,
      intOct: int.intOct,
      intTime: timestamp.intTime,
      map: map.map,
      merge: merge.merge,
      null: _null.nullTag,
      omap: omap.omap,
      pairs: pairs.pairs,
      seq: seq.seq,
      set: set.set,
      timestamp: timestamp.timestamp
    };
    var coreKnownTags = {
      "tag:yaml.org,2002:binary": binary2.binary,
      "tag:yaml.org,2002:merge": merge.merge,
      "tag:yaml.org,2002:omap": omap.omap,
      "tag:yaml.org,2002:pairs": pairs.pairs,
      "tag:yaml.org,2002:set": set.set,
      "tag:yaml.org,2002:timestamp": timestamp.timestamp
    };
    function getTags(customTags, schemaName, addMergeTag) {
      const schemaTags = schemas.get(schemaName);
      if (schemaTags && !customTags) {
        return addMergeTag && !schemaTags.includes(merge.merge) ? schemaTags.concat(merge.merge) : schemaTags.slice();
      }
      let tags = schemaTags;
      if (!tags) {
        if (Array.isArray(customTags))
          tags = [];
        else {
          const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
        }
      }
      if (Array.isArray(customTags)) {
        for (const tag of customTags)
          tags = tags.concat(tag);
      } else if (typeof customTags === "function") {
        tags = customTags(tags.slice());
      }
      if (addMergeTag)
        tags = tags.concat(merge.merge);
      return tags.reduce((tags2, tag) => {
        const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
        if (!tagObj) {
          const tagName = JSON.stringify(tag);
          const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
        }
        if (!tags2.includes(tagObj))
          tags2.push(tagObj);
        return tags2;
      }, []);
    }
    exports.coreKnownTags = coreKnownTags;
    exports.getTags = getTags;
  }
});

// ../../node_modules/yaml/dist/schema/Schema.js
var require_Schema = __commonJS({
  "../../node_modules/yaml/dist/schema/Schema.js"(exports) {
    "use strict";
    var identity = require_identity();
    var map = require_map();
    var seq = require_seq();
    var string = require_string();
    var tags = require_tags();
    var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    var Schema = class _Schema {
      constructor({ compat, customTags, merge, resolveKnownTags, schema, sortMapEntries, toStringDefaults }) {
        this.compat = Array.isArray(compat) ? tags.getTags(compat, "compat") : compat ? tags.getTags(null, compat) : null;
        this.name = typeof schema === "string" && schema || "core";
        this.knownTags = resolveKnownTags ? tags.coreKnownTags : {};
        this.tags = tags.getTags(customTags, this.name, merge);
        this.toStringOptions = toStringDefaults ?? null;
        Object.defineProperty(this, identity.MAP, { value: map.map });
        Object.defineProperty(this, identity.SCALAR, { value: string.string });
        Object.defineProperty(this, identity.SEQ, { value: seq.seq });
        this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
      }
      clone() {
        const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
        copy.tags = this.tags.slice();
        return copy;
      }
    };
    exports.Schema = Schema;
  }
});

// ../../node_modules/yaml/dist/stringify/stringifyDocument.js
var require_stringifyDocument = __commonJS({
  "../../node_modules/yaml/dist/stringify/stringifyDocument.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyDocument(doc, options) {
      const lines = [];
      let hasDirectives = options.directives === true;
      if (options.directives !== false && doc.directives) {
        const dir = doc.directives.toString(doc);
        if (dir) {
          lines.push(dir);
          hasDirectives = true;
        } else if (doc.directives.docStart)
          hasDirectives = true;
      }
      if (hasDirectives)
        lines.push("---");
      const ctx = stringify.createStringifyContext(doc, options);
      const { commentString } = ctx.options;
      if (doc.commentBefore) {
        if (lines.length !== 1)
          lines.unshift("");
        const cs = commentString(doc.commentBefore);
        lines.unshift(stringifyComment.indentComment(cs, ""));
      }
      let chompKeep = false;
      let contentComment = null;
      if (doc.contents) {
        if (identity.isNode(doc.contents)) {
          if (doc.contents.spaceBefore && hasDirectives)
            lines.push("");
          if (doc.contents.commentBefore) {
            const cs = commentString(doc.contents.commentBefore);
            lines.push(stringifyComment.indentComment(cs, ""));
          }
          ctx.forceBlockIndent = !!doc.comment;
          contentComment = doc.contents.comment;
        }
        const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
        let body = stringify.stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
        if (contentComment)
          body += stringifyComment.lineComment(body, "", commentString(contentComment));
        if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
          lines[lines.length - 1] = `--- ${body}`;
        } else
          lines.push(body);
      } else {
        lines.push(stringify.stringify(doc.contents, ctx));
      }
      if (doc.directives?.docEnd) {
        if (doc.comment) {
          const cs = commentString(doc.comment);
          if (cs.includes("\n")) {
            lines.push("...");
            lines.push(stringifyComment.indentComment(cs, ""));
          } else {
            lines.push(`... ${cs}`);
          }
        } else {
          lines.push("...");
        }
      } else {
        let dc = doc.comment;
        if (dc && chompKeep)
          dc = dc.replace(/^\n+/, "");
        if (dc) {
          if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
            lines.push("");
          lines.push(stringifyComment.indentComment(commentString(dc), ""));
        }
      }
      return lines.join("\n") + "\n";
    }
    exports.stringifyDocument = stringifyDocument;
  }
});

// ../../node_modules/yaml/dist/doc/Document.js
var require_Document = __commonJS({
  "../../node_modules/yaml/dist/doc/Document.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var toJS = require_toJS();
    var Schema = require_Schema();
    var stringifyDocument = require_stringifyDocument();
    var anchors = require_anchors();
    var applyReviver = require_applyReviver();
    var createNode = require_createNode();
    var directives = require_directives();
    var Document = class _Document {
      constructor(value, replacer, options) {
        this.commentBefore = null;
        this.comment = null;
        this.errors = [];
        this.warnings = [];
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.DOC });
        let _replacer = null;
        if (typeof replacer === "function" || Array.isArray(replacer)) {
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const opt = Object.assign({
          intAsBigInt: false,
          keepSourceTokens: false,
          logLevel: "warn",
          prettyErrors: true,
          strict: true,
          stringKeys: false,
          uniqueKeys: true,
          version: "1.2"
        }, options);
        this.options = opt;
        let { version } = opt;
        if (options?._directives) {
          this.directives = options._directives.atDocument();
          if (this.directives.yaml.explicit)
            version = this.directives.yaml.version;
        } else
          this.directives = new directives.Directives({ version });
        this.setSchema(version, options);
        this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
      }
      /**
       * Create a deep copy of this Document and its contents.
       *
       * Custom Node values that inherit from `Object` still refer to their original instances.
       */
      clone() {
        const copy = Object.create(_Document.prototype, {
          [identity.NODE_TYPE]: { value: identity.DOC }
        });
        copy.commentBefore = this.commentBefore;
        copy.comment = this.comment;
        copy.errors = this.errors.slice();
        copy.warnings = this.warnings.slice();
        copy.options = Object.assign({}, this.options);
        if (this.directives)
          copy.directives = this.directives.clone();
        copy.schema = this.schema.clone();
        copy.contents = identity.isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** Adds a value to the document. */
      add(value) {
        if (assertCollection(this.contents))
          this.contents.add(value);
      }
      /** Adds a value to the document. */
      addIn(path, value) {
        if (assertCollection(this.contents))
          this.contents.addIn(path, value);
      }
      /**
       * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
       *
       * If `node` already has an anchor, `name` is ignored.
       * Otherwise, the `node.anchor` value will be set to `name`,
       * or if an anchor with that name is already present in the document,
       * `name` will be used as a prefix for a new unique anchor.
       * If `name` is undefined, the generated anchor will use 'a' as a prefix.
       */
      createAlias(node, name) {
        if (!node.anchor) {
          const prev = anchors.anchorNames(this);
          node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          !name || prev.has(name) ? anchors.findNewAnchor(name || "a", prev) : name;
        }
        return new Alias.Alias(node.anchor);
      }
      createNode(value, replacer, options) {
        let _replacer = void 0;
        if (typeof replacer === "function") {
          value = replacer.call({ "": value }, "", value);
          _replacer = replacer;
        } else if (Array.isArray(replacer)) {
          const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
          const asStr = replacer.filter(keyToStr).map(String);
          if (asStr.length > 0)
            replacer = replacer.concat(asStr);
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
        const { onAnchor, setAnchors, sourceObjects } = anchors.createNodeAnchors(
          this,
          // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          anchorPrefix || "a"
        );
        const ctx = {
          aliasDuplicateObjects: aliasDuplicateObjects ?? true,
          keepUndefined: keepUndefined ?? false,
          onAnchor,
          onTagObj,
          replacer: _replacer,
          schema: this.schema,
          sourceObjects
        };
        const node = createNode.createNode(value, tag, ctx);
        if (flow && identity.isCollection(node))
          node.flow = true;
        setAnchors();
        return node;
      }
      /**
       * Convert a key and a value into a `Pair` using the current schema,
       * recursively wrapping all values as `Scalar` or `Collection` nodes.
       */
      createPair(key, value, options = {}) {
        const k = this.createNode(key, null, options);
        const v = this.createNode(value, null, options);
        return new Pair.Pair(k, v);
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        return assertCollection(this.contents) ? this.contents.delete(key) : false;
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path) {
        if (Collection.isEmptyPath(path)) {
          if (this.contents == null)
            return false;
          this.contents = null;
          return true;
        }
        return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      get(key, keepScalar) {
        return identity.isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
      }
      /**
       * Returns item at `path`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path, keepScalar) {
        if (Collection.isEmptyPath(path))
          return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
        return identity.isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : void 0;
      }
      /**
       * Checks if the document includes a value with the key `key`.
       */
      has(key) {
        return identity.isCollection(this.contents) ? this.contents.has(key) : false;
      }
      /**
       * Checks if the document includes a value at `path`.
       */
      hasIn(path) {
        if (Collection.isEmptyPath(path))
          return this.contents !== void 0;
        return identity.isCollection(this.contents) ? this.contents.hasIn(path) : false;
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      set(key, value) {
        if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, [key], value);
        } else if (assertCollection(this.contents)) {
          this.contents.set(key, value);
        }
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path, value) {
        if (Collection.isEmptyPath(path)) {
          this.contents = value;
        } else if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, Array.from(path), value);
        } else if (assertCollection(this.contents)) {
          this.contents.setIn(path, value);
        }
      }
      /**
       * Change the YAML version and schema used by the document.
       * A `null` version disables support for directives, explicit tags, anchors, and aliases.
       * It also requires the `schema` option to be given as a `Schema` instance value.
       *
       * Overrides all previously set schema options.
       */
      setSchema(version, options = {}) {
        if (typeof version === "number")
          version = String(version);
        let opt;
        switch (version) {
          case "1.1":
            if (this.directives)
              this.directives.yaml.version = "1.1";
            else
              this.directives = new directives.Directives({ version: "1.1" });
            opt = { resolveKnownTags: false, schema: "yaml-1.1" };
            break;
          case "1.2":
          case "next":
            if (this.directives)
              this.directives.yaml.version = version;
            else
              this.directives = new directives.Directives({ version });
            opt = { resolveKnownTags: true, schema: "core" };
            break;
          case null:
            if (this.directives)
              delete this.directives;
            opt = null;
            break;
          default: {
            const sv2 = JSON.stringify(version);
            throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv2}`);
          }
        }
        if (options.schema instanceof Object)
          this.schema = options.schema;
        else if (opt)
          this.schema = new Schema.Schema(Object.assign(opt, options));
        else
          throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
      }
      // json & jsonArg are only used from toJSON()
      toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc: this,
          keep: !json,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this.contents, jsonArg ?? "", ctx);
        if (typeof onAnchor === "function")
          for (const { count, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
      /**
       * A JSON representation of the document `contents`.
       *
       * @param jsonArg Used by `JSON.stringify` to indicate the array index or
       *   property name.
       */
      toJSON(jsonArg, onAnchor) {
        return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
      }
      /** A YAML representation of the document. */
      toString(options = {}) {
        if (this.errors.length > 0)
          throw new Error("Document with errors cannot be stringified");
        if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
          const s = JSON.stringify(options.indent);
          throw new Error(`"indent" option must be a positive integer, not ${s}`);
        }
        return stringifyDocument.stringifyDocument(this, options);
      }
    };
    function assertCollection(contents) {
      if (identity.isCollection(contents))
        return true;
      throw new Error("Expected a YAML collection as document contents");
    }
    exports.Document = Document;
  }
});

// ../../node_modules/yaml/dist/errors.js
var require_errors = __commonJS({
  "../../node_modules/yaml/dist/errors.js"(exports) {
    "use strict";
    var YAMLError = class extends Error {
      constructor(name, pos, code, message) {
        super();
        this.name = name;
        this.code = code;
        this.message = message;
        this.pos = pos;
      }
    };
    var YAMLParseError = class extends YAMLError {
      constructor(pos, code, message) {
        super("YAMLParseError", pos, code, message);
      }
    };
    var YAMLWarning = class extends YAMLError {
      constructor(pos, code, message) {
        super("YAMLWarning", pos, code, message);
      }
    };
    var prettifyError = (src, lc) => (error) => {
      if (error.pos[0] === -1)
        return;
      error.linePos = error.pos.map((pos) => lc.linePos(pos));
      const { line, col } = error.linePos[0];
      error.message += ` at line ${line}, column ${col}`;
      let ci = col - 1;
      let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
      if (ci >= 60 && lineStr.length > 80) {
        const trimStart = Math.min(ci - 39, lineStr.length - 79);
        lineStr = "\u2026" + lineStr.substring(trimStart);
        ci -= trimStart - 1;
      }
      if (lineStr.length > 80)
        lineStr = lineStr.substring(0, 79) + "\u2026";
      if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
        let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
        if (prev.length > 80)
          prev = prev.substring(0, 79) + "\u2026\n";
        lineStr = prev + lineStr;
      }
      if (/[^ ]/.test(lineStr)) {
        let count = 1;
        const end = error.linePos[1];
        if (end?.line === line && end.col > col) {
          count = Math.max(1, Math.min(end.col - col, 80 - ci));
        }
        const pointer = " ".repeat(ci) + "^".repeat(count);
        error.message += `:

${lineStr}
${pointer}
`;
      }
    };
    exports.YAMLError = YAMLError;
    exports.YAMLParseError = YAMLParseError;
    exports.YAMLWarning = YAMLWarning;
    exports.prettifyError = prettifyError;
  }
});

// ../../node_modules/yaml/dist/compose/resolve-props.js
var require_resolve_props = __commonJS({
  "../../node_modules/yaml/dist/compose/resolve-props.js"(exports) {
    "use strict";
    function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
      let spaceBefore = false;
      let atNewline = startOnNewline;
      let hasSpace = startOnNewline;
      let comment = "";
      let commentSep = "";
      let hasNewline = false;
      let reqSpace = false;
      let tab = null;
      let anchor = null;
      let tag = null;
      let newlineAfterProp = null;
      let comma = null;
      let found = null;
      let start = null;
      for (const token2 of tokens) {
        if (reqSpace) {
          if (token2.type !== "space" && token2.type !== "newline" && token2.type !== "comma")
            onError(token2.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
          reqSpace = false;
        }
        if (tab) {
          if (atNewline && token2.type !== "comment" && token2.type !== "newline") {
            onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
          }
          tab = null;
        }
        switch (token2.type) {
          case "space":
            if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token2.source.includes("	")) {
              tab = token2;
            }
            hasSpace = true;
            break;
          case "comment": {
            if (!hasSpace)
              onError(token2, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = token2.source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += commentSep + cb;
            commentSep = "";
            atNewline = false;
            break;
          }
          case "newline":
            if (atNewline) {
              if (comment)
                comment += token2.source;
              else if (!found || indicator !== "seq-item-ind")
                spaceBefore = true;
            } else
              commentSep += token2.source;
            atNewline = true;
            hasNewline = true;
            if (anchor || tag)
              newlineAfterProp = token2;
            hasSpace = true;
            break;
          case "anchor":
            if (anchor)
              onError(token2, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
            if (token2.source.endsWith(":"))
              onError(token2.offset + token2.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
            anchor = token2;
            start ?? (start = token2.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          case "tag": {
            if (tag)
              onError(token2, "MULTIPLE_TAGS", "A node can have at most one tag");
            tag = token2;
            start ?? (start = token2.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          }
          case indicator:
            if (anchor || tag)
              onError(token2, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token2.source} indicator`);
            if (found)
              onError(token2, "UNEXPECTED_TOKEN", `Unexpected ${token2.source} in ${flow ?? "collection"}`);
            found = token2;
            atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
            hasSpace = false;
            break;
          case "comma":
            if (flow) {
              if (comma)
                onError(token2, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
              comma = token2;
              atNewline = false;
              hasSpace = false;
              break;
            }
          // else fallthrough
          default:
            onError(token2, "UNEXPECTED_TOKEN", `Unexpected ${token2.type} token`);
            atNewline = false;
            hasSpace = false;
        }
      }
      const last = tokens[tokens.length - 1];
      const end = last ? last.offset + last.source.length : offset;
      if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
        onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
      }
      if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
        onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
      return {
        comma,
        found,
        spaceBefore,
        comment,
        hasNewline,
        anchor,
        tag,
        newlineAfterProp,
        end,
        start: start ?? end
      };
    }
    exports.resolveProps = resolveProps;
  }
});

// ../../node_modules/yaml/dist/compose/util-contains-newline.js
var require_util_contains_newline = __commonJS({
  "../../node_modules/yaml/dist/compose/util-contains-newline.js"(exports) {
    "use strict";
    function containsNewline(key) {
      if (!key)
        return null;
      switch (key.type) {
        case "alias":
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          if (key.source.includes("\n"))
            return true;
          if (key.end) {
            for (const st of key.end)
              if (st.type === "newline")
                return true;
          }
          return false;
        case "flow-collection":
          for (const it of key.items) {
            for (const st of it.start)
              if (st.type === "newline")
                return true;
            if (it.sep) {
              for (const st of it.sep)
                if (st.type === "newline")
                  return true;
            }
            if (containsNewline(it.key) || containsNewline(it.value))
              return true;
          }
          return false;
        default:
          return true;
      }
    }
    exports.containsNewline = containsNewline;
  }
});

// ../../node_modules/yaml/dist/compose/util-flow-indent-check.js
var require_util_flow_indent_check = __commonJS({
  "../../node_modules/yaml/dist/compose/util-flow-indent-check.js"(exports) {
    "use strict";
    var utilContainsNewline = require_util_contains_newline();
    function flowIndentCheck(indent, fc, onError) {
      if (fc?.type === "flow-collection") {
        const end = fc.end[0];
        if (end.indent === indent && (end.source === "]" || end.source === "}") && utilContainsNewline.containsNewline(fc)) {
          const msg = "Flow end indicator should be more indented than parent";
          onError(end, "BAD_INDENT", msg, true);
        }
      }
    }
    exports.flowIndentCheck = flowIndentCheck;
  }
});

// ../../node_modules/yaml/dist/compose/util-map-includes.js
var require_util_map_includes = __commonJS({
  "../../node_modules/yaml/dist/compose/util-map-includes.js"(exports) {
    "use strict";
    var identity = require_identity();
    function mapIncludes(ctx, items, search) {
      const { uniqueKeys } = ctx.options;
      if (uniqueKeys === false)
        return false;
      const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity.isScalar(a) && identity.isScalar(b) && a.value === b.value;
      return items.some((pair) => isEqual(pair.key, search));
    }
    exports.mapIncludes = mapIncludes;
  }
});

// ../../node_modules/yaml/dist/compose/resolve-block-map.js
var require_resolve_block_map = __commonJS({
  "../../node_modules/yaml/dist/compose/resolve-block-map.js"(exports) {
    "use strict";
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    var utilMapIncludes = require_util_map_includes();
    var startColMsg = "All mapping items must start at the same column";
    function resolveBlockMap({ composeNode, composeEmptyNode }, ctx, bm, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLMap.YAMLMap;
      const map = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      let offset = bm.offset;
      let commentEnd = null;
      for (const collItem of bm.items) {
        const { start, key, sep: sep2, value } = collItem;
        const keyProps = resolveProps.resolveProps(start, {
          indicator: "explicit-key-ind",
          next: key ?? sep2?.[0],
          offset,
          onError,
          parentIndent: bm.indent,
          startOnNewline: true
        });
        const implicitKey = !keyProps.found;
        if (implicitKey) {
          if (key) {
            if (key.type === "block-seq")
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
            else if ("indent" in key && key.indent !== bm.indent)
              onError(offset, "BAD_INDENT", startColMsg);
          }
          if (!keyProps.anchor && !keyProps.tag && !sep2) {
            commentEnd = keyProps.end;
            if (keyProps.comment) {
              if (map.comment)
                map.comment += "\n" + keyProps.comment;
              else
                map.comment = keyProps.comment;
            }
            continue;
          }
          if (keyProps.newlineAfterProp || utilContainsNewline.containsNewline(key)) {
            onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
          }
        } else if (keyProps.found?.indent !== bm.indent) {
          onError(offset, "BAD_INDENT", startColMsg);
        }
        ctx.atKey = true;
        const keyStart = keyProps.end;
        const keyNode = key ? composeNode(ctx, key, keyProps, onError) : composeEmptyNode(ctx, keyStart, start, null, keyProps, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bm.indent, key, onError);
        ctx.atKey = false;
        if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
          onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
        const valueProps = resolveProps.resolveProps(sep2 ?? [], {
          indicator: "map-value-ind",
          next: value,
          offset: keyNode.range[2],
          onError,
          parentIndent: bm.indent,
          startOnNewline: !key || key.type === "block-scalar"
        });
        offset = valueProps.end;
        if (valueProps.found) {
          if (implicitKey) {
            if (value?.type === "block-map" && !valueProps.hasNewline)
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
            if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
              onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : composeEmptyNode(ctx, offset, sep2, null, valueProps, onError);
          if (ctx.schema.compat)
            utilFlowIndentCheck.flowIndentCheck(bm.indent, value, onError);
          offset = valueNode.range[2];
          const pair = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          map.items.push(pair);
        } else {
          if (implicitKey)
            onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
          if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair = new Pair.Pair(keyNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          map.items.push(pair);
        }
      }
      if (commentEnd && commentEnd < offset)
        onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
      map.range = [bm.offset, offset, commentEnd ?? offset];
      return map;
    }
    exports.resolveBlockMap = resolveBlockMap;
  }
});

// ../../node_modules/yaml/dist/compose/resolve-block-seq.js
var require_resolve_block_seq = __commonJS({
  "../../node_modules/yaml/dist/compose/resolve-block-seq.js"(exports) {
    "use strict";
    var YAMLSeq = require_YAMLSeq();
    var resolveProps = require_resolve_props();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    function resolveBlockSeq({ composeNode, composeEmptyNode }, ctx, bs, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLSeq.YAMLSeq;
      const seq = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = bs.offset;
      let commentEnd = null;
      for (const { start, value } of bs.items) {
        const props = resolveProps.resolveProps(start, {
          indicator: "seq-item-ind",
          next: value,
          offset,
          onError,
          parentIndent: bs.indent,
          startOnNewline: true
        });
        if (!props.found) {
          if (props.anchor || props.tag || value) {
            if (value?.type === "block-seq")
              onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
            else
              onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
          } else {
            commentEnd = props.end;
            if (props.comment)
              seq.comment = props.comment;
            continue;
          }
        }
        const node = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bs.indent, value, onError);
        offset = node.range[2];
        seq.items.push(node);
      }
      seq.range = [bs.offset, offset, commentEnd ?? offset];
      return seq;
    }
    exports.resolveBlockSeq = resolveBlockSeq;
  }
});

// ../../node_modules/yaml/dist/compose/resolve-end.js
var require_resolve_end = __commonJS({
  "../../node_modules/yaml/dist/compose/resolve-end.js"(exports) {
    "use strict";
    function resolveEnd(end, offset, reqSpace, onError) {
      let comment = "";
      if (end) {
        let hasSpace = false;
        let sep2 = "";
        for (const token2 of end) {
          const { source, type } = token2;
          switch (type) {
            case "space":
              hasSpace = true;
              break;
            case "comment": {
              if (reqSpace && !hasSpace)
                onError(token2, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
              const cb = source.substring(1) || " ";
              if (!comment)
                comment = cb;
              else
                comment += sep2 + cb;
              sep2 = "";
              break;
            }
            case "newline":
              if (comment)
                sep2 += source;
              hasSpace = true;
              break;
            default:
              onError(token2, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
          }
          offset += source.length;
        }
      }
      return { comment, offset };
    }
    exports.resolveEnd = resolveEnd;
  }
});

// ../../node_modules/yaml/dist/compose/resolve-flow-collection.js
var require_resolve_flow_collection = __commonJS({
  "../../node_modules/yaml/dist/compose/resolve-flow-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilMapIncludes = require_util_map_includes();
    var blockMsg = "Block collections are not allowed within flow collections";
    var isBlock = (token2) => token2 && (token2.type === "block-map" || token2.type === "block-seq");
    function resolveFlowCollection({ composeNode, composeEmptyNode }, ctx, fc, onError, tag) {
      const isMap2 = fc.start.source === "{";
      const fcName = isMap2 ? "flow map" : "flow sequence";
      const NodeClass = tag?.nodeClass ?? (isMap2 ? YAMLMap.YAMLMap : YAMLSeq.YAMLSeq);
      const coll = new NodeClass(ctx.schema);
      coll.flow = true;
      const atRoot = ctx.atRoot;
      if (atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = fc.offset + fc.start.source.length;
      for (let i = 0; i < fc.items.length; ++i) {
        const collItem = fc.items[i];
        const { start, key, sep: sep2, value } = collItem;
        const props = resolveProps.resolveProps(start, {
          flow: fcName,
          indicator: "explicit-key-ind",
          next: key ?? sep2?.[0],
          offset,
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (!props.found) {
          if (!props.anchor && !props.tag && !sep2 && !value) {
            if (i === 0 && props.comma)
              onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
            else if (i < fc.items.length - 1)
              onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
            if (props.comment) {
              if (coll.comment)
                coll.comment += "\n" + props.comment;
              else
                coll.comment = props.comment;
            }
            offset = props.end;
            continue;
          }
          if (!isMap2 && ctx.options.strict && utilContainsNewline.containsNewline(key))
            onError(
              key,
              // checked by containsNewline()
              "MULTILINE_IMPLICIT_KEY",
              "Implicit keys of flow sequence pairs need to be on a single line"
            );
        }
        if (i === 0) {
          if (props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
        } else {
          if (!props.comma)
            onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
          if (props.comment) {
            let prevItemComment = "";
            loop: for (const st of start) {
              switch (st.type) {
                case "comma":
                case "space":
                  break;
                case "comment":
                  prevItemComment = st.source.substring(1);
                  break loop;
                default:
                  break loop;
              }
            }
            if (prevItemComment) {
              let prev = coll.items[coll.items.length - 1];
              if (identity.isPair(prev))
                prev = prev.value ?? prev.key;
              if (prev.comment)
                prev.comment += "\n" + prevItemComment;
              else
                prev.comment = prevItemComment;
              props.comment = props.comment.substring(prevItemComment.length + 1);
            }
          }
        }
        if (!isMap2 && !sep2 && !props.found) {
          const valueNode = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, sep2, null, props, onError);
          coll.items.push(valueNode);
          offset = valueNode.range[2];
          if (isBlock(value))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else {
          ctx.atKey = true;
          const keyStart = props.end;
          const keyNode = key ? composeNode(ctx, key, props, onError) : composeEmptyNode(ctx, keyStart, start, null, props, onError);
          if (isBlock(key))
            onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
          ctx.atKey = false;
          const valueProps = resolveProps.resolveProps(sep2 ?? [], {
            flow: fcName,
            indicator: "map-value-ind",
            next: value,
            offset: keyNode.range[2],
            onError,
            parentIndent: fc.indent,
            startOnNewline: false
          });
          if (valueProps.found) {
            if (!isMap2 && !props.found && ctx.options.strict) {
              if (sep2)
                for (const st of sep2) {
                  if (st === valueProps.found)
                    break;
                  if (st.type === "newline") {
                    onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                    break;
                  }
                }
              if (props.start < valueProps.found.offset - 1024)
                onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
            }
          } else if (value) {
            if ("source" in value && value.source?.[0] === ":")
              onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
            else
              onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep2, null, valueProps, onError) : null;
          if (valueNode) {
            if (isBlock(value))
              onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
          } else if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          if (isMap2) {
            const map = coll;
            if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
              onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
            map.items.push(pair);
          } else {
            const map = new YAMLMap.YAMLMap(ctx.schema);
            map.flow = true;
            map.items.push(pair);
            const endRange = (valueNode ?? keyNode).range;
            map.range = [keyNode.range[0], endRange[1], endRange[2]];
            coll.items.push(map);
          }
          offset = valueNode ? valueNode.range[2] : valueProps.end;
        }
      }
      const expectedEnd = isMap2 ? "}" : "]";
      const [ce, ...ee] = fc.end;
      let cePos = offset;
      if (ce?.source === expectedEnd)
        cePos = ce.offset + ce.source.length;
      else {
        const name = fcName[0].toUpperCase() + fcName.substring(1);
        const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
        onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
        if (ce && ce.source.length !== 1)
          ee.unshift(ce);
      }
      if (ee.length > 0) {
        const end = resolveEnd.resolveEnd(ee, cePos, ctx.options.strict, onError);
        if (end.comment) {
          if (coll.comment)
            coll.comment += "\n" + end.comment;
          else
            coll.comment = end.comment;
        }
        coll.range = [fc.offset, cePos, end.offset];
      } else {
        coll.range = [fc.offset, cePos, cePos];
      }
      return coll;
    }
    exports.resolveFlowCollection = resolveFlowCollection;
  }
});

// ../../node_modules/yaml/dist/compose/compose-collection.js
var require_compose_collection = __commonJS({
  "../../node_modules/yaml/dist/compose/compose-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveBlockMap = require_resolve_block_map();
    var resolveBlockSeq = require_resolve_block_seq();
    var resolveFlowCollection = require_resolve_flow_collection();
    function resolveCollection(CN, ctx, token2, onError, tagName, tag) {
      const coll = token2.type === "block-map" ? resolveBlockMap.resolveBlockMap(CN, ctx, token2, onError, tag) : token2.type === "block-seq" ? resolveBlockSeq.resolveBlockSeq(CN, ctx, token2, onError, tag) : resolveFlowCollection.resolveFlowCollection(CN, ctx, token2, onError, tag);
      const Coll = coll.constructor;
      if (tagName === "!" || tagName === Coll.tagName) {
        coll.tag = Coll.tagName;
        return coll;
      }
      if (tagName)
        coll.tag = tagName;
      return coll;
    }
    function composeCollection(CN, ctx, token2, props, onError) {
      const tagToken = props.tag;
      const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
      if (token2.type === "block-seq") {
        const { anchor, newlineAfterProp: nl } = props;
        const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
        if (lastProp && (!nl || nl.offset < lastProp.offset)) {
          const message = "Missing newline after block sequence props";
          onError(lastProp, "MISSING_CHAR", message);
        }
      }
      const expType = token2.type === "block-map" ? "map" : token2.type === "block-seq" ? "seq" : token2.start.source === "{" ? "map" : "seq";
      if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.YAMLSeq.tagName && expType === "seq") {
        return resolveCollection(CN, ctx, token2, onError, tagName);
      }
      let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
      if (!tag) {
        const kt = ctx.schema.knownTags[tagName];
        if (kt?.collection === expType) {
          ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
          tag = kt;
        } else {
          if (kt) {
            onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
          } else {
            onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
          }
          return resolveCollection(CN, ctx, token2, onError, tagName);
        }
      }
      const coll = resolveCollection(CN, ctx, token2, onError, tagName, tag);
      const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
      const node = identity.isNode(res) ? res : new Scalar.Scalar(res);
      node.range = coll.range;
      node.tag = tagName;
      if (tag?.format)
        node.format = tag.format;
      return node;
    }
    exports.composeCollection = composeCollection;
  }
});

// ../../node_modules/yaml/dist/compose/resolve-block-scalar.js
var require_resolve_block_scalar = __commonJS({
  "../../node_modules/yaml/dist/compose/resolve-block-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function resolveBlockScalar(ctx, scalar, onError) {
      const start = scalar.offset;
      const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
      if (!header)
        return { value: "", type: null, comment: "", range: [start, start, start] };
      const type = header.mode === ">" ? Scalar.Scalar.BLOCK_FOLDED : Scalar.Scalar.BLOCK_LITERAL;
      const lines = scalar.source ? splitLines(scalar.source) : [];
      let chompStart = lines.length;
      for (let i = lines.length - 1; i >= 0; --i) {
        const content = lines[i][1];
        if (content === "" || content === "\r")
          chompStart = i;
        else
          break;
      }
      if (chompStart === 0) {
        const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
        let end2 = start + header.length;
        if (scalar.source)
          end2 += scalar.source.length;
        return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
      }
      let trimIndent = scalar.indent + header.indent;
      let offset = scalar.offset + header.length;
      let contentStart = 0;
      for (let i = 0; i < chompStart; ++i) {
        const [indent, content] = lines[i];
        if (content === "" || content === "\r") {
          if (header.indent === 0 && indent.length > trimIndent)
            trimIndent = indent.length;
        } else {
          if (indent.length < trimIndent) {
            const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
            onError(offset + indent.length, "MISSING_CHAR", message);
          }
          if (header.indent === 0)
            trimIndent = indent.length;
          contentStart = i;
          if (trimIndent === 0 && !ctx.atRoot) {
            const message = "Block scalar values in collections must be indented";
            onError(offset, "BAD_INDENT", message);
          }
          break;
        }
        offset += indent.length + content.length + 1;
      }
      for (let i = lines.length - 1; i >= chompStart; --i) {
        if (lines[i][0].length > trimIndent)
          chompStart = i + 1;
      }
      let value = "";
      let sep2 = "";
      let prevMoreIndented = false;
      for (let i = 0; i < contentStart; ++i)
        value += lines[i][0].slice(trimIndent) + "\n";
      for (let i = contentStart; i < chompStart; ++i) {
        let [indent, content] = lines[i];
        offset += indent.length + content.length + 1;
        const crlf = content[content.length - 1] === "\r";
        if (crlf)
          content = content.slice(0, -1);
        if (content && indent.length < trimIndent) {
          const src = header.indent ? "explicit indentation indicator" : "first line";
          const message = `Block scalar lines must not be less indented than their ${src}`;
          onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
          indent = "";
        }
        if (type === Scalar.Scalar.BLOCK_LITERAL) {
          value += sep2 + indent.slice(trimIndent) + content;
          sep2 = "\n";
        } else if (indent.length > trimIndent || content[0] === "	") {
          if (sep2 === " ")
            sep2 = "\n";
          else if (!prevMoreIndented && sep2 === "\n")
            sep2 = "\n\n";
          value += sep2 + indent.slice(trimIndent) + content;
          sep2 = "\n";
          prevMoreIndented = true;
        } else if (content === "") {
          if (sep2 === "\n")
            value += "\n";
          else
            sep2 = "\n";
        } else {
          value += sep2 + content;
          sep2 = " ";
          prevMoreIndented = false;
        }
      }
      switch (header.chomp) {
        case "-":
          break;
        case "+":
          for (let i = chompStart; i < lines.length; ++i)
            value += "\n" + lines[i][0].slice(trimIndent);
          if (value[value.length - 1] !== "\n")
            value += "\n";
          break;
        default:
          value += "\n";
      }
      const end = start + header.length + scalar.source.length;
      return { value, type, comment: header.comment, range: [start, end, end] };
    }
    function parseBlockScalarHeader({ offset, props }, strict, onError) {
      if (props[0].type !== "block-scalar-header") {
        onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
        return null;
      }
      const { source } = props[0];
      const mode = source[0];
      let indent = 0;
      let chomp = "";
      let error = -1;
      for (let i = 1; i < source.length; ++i) {
        const ch = source[i];
        if (!chomp && (ch === "-" || ch === "+"))
          chomp = ch;
        else {
          const n = Number(ch);
          if (!indent && n)
            indent = n;
          else if (error === -1)
            error = offset + i;
        }
      }
      if (error !== -1)
        onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
      let hasSpace = false;
      let comment = "";
      let length = source.length;
      for (let i = 1; i < props.length; ++i) {
        const token2 = props[i];
        switch (token2.type) {
          case "space":
            hasSpace = true;
          // fallthrough
          case "newline":
            length += token2.source.length;
            break;
          case "comment":
            if (strict && !hasSpace) {
              const message = "Comments must be separated from other tokens by white space characters";
              onError(token2, "MISSING_CHAR", message);
            }
            length += token2.source.length;
            comment = token2.source.substring(1);
            break;
          case "error":
            onError(token2, "UNEXPECTED_TOKEN", token2.message);
            length += token2.source.length;
            break;
          /* istanbul ignore next should not happen */
          default: {
            const message = `Unexpected token in block scalar header: ${token2.type}`;
            onError(token2, "UNEXPECTED_TOKEN", message);
            const ts = token2.source;
            if (ts && typeof ts === "string")
              length += ts.length;
          }
        }
      }
      return { mode, indent, chomp, comment, length };
    }
    function splitLines(source) {
      const split = source.split(/\n( *)/);
      const first = split[0];
      const m = first.match(/^( *)/);
      const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
      const lines = [line0];
      for (let i = 1; i < split.length; i += 2)
        lines.push([split[i], split[i + 1]]);
      return lines;
    }
    exports.resolveBlockScalar = resolveBlockScalar;
  }
});

// ../../node_modules/yaml/dist/compose/resolve-flow-scalar.js
var require_resolve_flow_scalar = __commonJS({
  "../../node_modules/yaml/dist/compose/resolve-flow-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var resolveEnd = require_resolve_end();
    function resolveFlowScalar(scalar, strict, onError) {
      const { offset, type, source, end } = scalar;
      let _type;
      let value;
      const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
      switch (type) {
        case "scalar":
          _type = Scalar.Scalar.PLAIN;
          value = plainValue(source, _onError);
          break;
        case "single-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_SINGLE;
          value = singleQuotedValue(source, _onError);
          break;
        case "double-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_DOUBLE;
          value = doubleQuotedValue(source, _onError);
          break;
        /* istanbul ignore next should not happen */
        default:
          onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
          return {
            value: "",
            type: null,
            comment: "",
            range: [offset, offset + source.length, offset + source.length]
          };
      }
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, strict, onError);
      return {
        value,
        type: _type,
        comment: re.comment,
        range: [offset, valueEnd, re.offset]
      };
    }
    function plainValue(source, onError) {
      let badChar = "";
      switch (source[0]) {
        /* istanbul ignore next should not happen */
        case "	":
          badChar = "a tab character";
          break;
        case ",":
          badChar = "flow indicator character ,";
          break;
        case "%":
          badChar = "directive indicator character %";
          break;
        case "|":
        case ">": {
          badChar = `block scalar indicator ${source[0]}`;
          break;
        }
        case "@":
        case "`": {
          badChar = `reserved character ${source[0]}`;
          break;
        }
      }
      if (badChar)
        onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
      return unfoldLines(source);
    }
    function singleQuotedValue(source, onError) {
      if (source[source.length - 1] !== "'" || source.length === 1)
        onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
      return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
    }
    function unfoldLines(source) {
      const line = /(.*?)\r?\n/sy;
      let match = line.exec(source);
      if (!match)
        return source;
      let trimEnd, trimBoth;
      try {
        trimEnd = new RegExp("(?<![ 	])[ 	]+$");
        trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
      } catch {
        trimEnd = /[ \t]+$/;
        trimBoth = /^[ \t]+|[ \t]+$/g;
      }
      let res = match[1].replace(trimEnd, "");
      let sep2 = " ";
      let pos = line.lastIndex;
      while (match = line.exec(source)) {
        const lm = match[1].replace(trimBoth, "");
        if (lm === "") {
          if (sep2 === "\n")
            res += sep2;
          else
            sep2 = "\n";
        } else {
          res += sep2 + lm;
          sep2 = " ";
        }
        pos = line.lastIndex;
      }
      const last = /[ \t]*(.*)/sy;
      last.lastIndex = pos;
      match = last.exec(source);
      return res + sep2 + (match?.[1] ?? "");
    }
    function doubleQuotedValue(source, onError) {
      let res = "";
      for (let i = 1; i < source.length - 1; ++i) {
        const ch = source[i];
        if (ch === "\r" && source[i + 1] === "\n")
          continue;
        if (ch === "\n") {
          const { fold: fold2, offset } = foldNewline(source, i);
          res += fold2;
          i = offset;
        } else if (ch === "\\") {
          let next = source[++i];
          const cc = escapeCodes[next];
          if (cc)
            res += cc;
          else if (next === "\n") {
            next = source[i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "\r" && source[i + 1] === "\n") {
            next = source[++i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "x" || next === "u" || next === "U") {
            const length = next === "x" ? 2 : next === "u" ? 4 : 8;
            res += parseCharCode(source, i + 1, length, onError);
            i += length;
          } else {
            const raw = source.substr(i - 1, 2);
            onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
            res += raw;
          }
        } else if (ch === " " || ch === "	") {
          const wsStart = i;
          let next = source[i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
          if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
            res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
        } else {
          res += ch;
        }
      }
      if (source[source.length - 1] !== '"' || source.length === 1)
        onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
      return res;
    }
    function foldNewline(source, offset) {
      let fold2 = "";
      let ch = source[offset + 1];
      while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
        if (ch === "\r" && source[offset + 2] !== "\n")
          break;
        if (ch === "\n")
          fold2 += "\n";
        offset += 1;
        ch = source[offset + 1];
      }
      if (!fold2)
        fold2 = " ";
      return { fold: fold2, offset };
    }
    var escapeCodes = {
      "0": "\0",
      // null character
      a: "\x07",
      // bell character
      b: "\b",
      // backspace
      e: "\x1B",
      // escape character
      f: "\f",
      // form feed
      n: "\n",
      // line feed
      r: "\r",
      // carriage return
      t: "	",
      // horizontal tab
      v: "\v",
      // vertical tab
      N: "\x85",
      // Unicode next line
      _: "\xA0",
      // Unicode non-breaking space
      L: "\u2028",
      // Unicode line separator
      P: "\u2029",
      // Unicode paragraph separator
      " ": " ",
      '"': '"',
      "/": "/",
      "\\": "\\",
      "	": "	"
    };
    function parseCharCode(source, offset, length, onError) {
      const cc = source.substr(offset, length);
      const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
      const code = ok ? parseInt(cc, 16) : NaN;
      try {
        return String.fromCodePoint(code);
      } catch {
        const raw = source.substr(offset - 2, length + 2);
        onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
        return raw;
      }
    }
    exports.resolveFlowScalar = resolveFlowScalar;
  }
});

// ../../node_modules/yaml/dist/compose/compose-scalar.js
var require_compose_scalar = __commonJS({
  "../../node_modules/yaml/dist/compose/compose-scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    function composeScalar(ctx, token2, tagToken, onError) {
      const { value, type, comment, range } = token2.type === "block-scalar" ? resolveBlockScalar.resolveBlockScalar(ctx, token2, onError) : resolveFlowScalar.resolveFlowScalar(token2, ctx.options.strict, onError);
      const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
      let tag;
      if (ctx.options.stringKeys && ctx.atKey) {
        tag = ctx.schema[identity.SCALAR];
      } else if (tagName)
        tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
      else if (token2.type === "scalar")
        tag = findScalarTagByTest(ctx, value, token2, onError);
      else
        tag = ctx.schema[identity.SCALAR];
      let scalar;
      try {
        const res = tag.resolve(value, (msg) => onError(tagToken ?? token2, "TAG_RESOLVE_FAILED", msg), ctx.options);
        scalar = identity.isScalar(res) ? res : new Scalar.Scalar(res);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        onError(tagToken ?? token2, "TAG_RESOLVE_FAILED", msg);
        scalar = new Scalar.Scalar(value);
      }
      scalar.range = range;
      scalar.source = value;
      if (type)
        scalar.type = type;
      if (tagName)
        scalar.tag = tagName;
      if (tag.format)
        scalar.format = tag.format;
      if (comment)
        scalar.comment = comment;
      return scalar;
    }
    function findScalarTagByName(schema, value, tagName, tagToken, onError) {
      if (tagName === "!")
        return schema[identity.SCALAR];
      const matchWithTest = [];
      for (const tag of schema.tags) {
        if (!tag.collection && tag.tag === tagName) {
          if (tag.default && tag.test)
            matchWithTest.push(tag);
          else
            return tag;
        }
      }
      for (const tag of matchWithTest)
        if (tag.test?.test(value))
          return tag;
      const kt = schema.knownTags[tagName];
      if (kt && !kt.collection) {
        schema.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
        return kt;
      }
      onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
      return schema[identity.SCALAR];
    }
    function findScalarTagByTest({ atKey, directives, schema }, value, token2, onError) {
      const tag = schema.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema[identity.SCALAR];
      if (schema.compat) {
        const compat = schema.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema[identity.SCALAR];
        if (tag.tag !== compat.tag) {
          const ts = directives.tagString(tag.tag);
          const cs = directives.tagString(compat.tag);
          const msg = `Value may be parsed as either ${ts} or ${cs}`;
          onError(token2, "TAG_RESOLVE_FAILED", msg, true);
        }
      }
      return tag;
    }
    exports.composeScalar = composeScalar;
  }
});

// ../../node_modules/yaml/dist/compose/util-empty-scalar-position.js
var require_util_empty_scalar_position = __commonJS({
  "../../node_modules/yaml/dist/compose/util-empty-scalar-position.js"(exports) {
    "use strict";
    function emptyScalarPosition(offset, before2, pos) {
      if (before2) {
        pos ?? (pos = before2.length);
        for (let i = pos - 1; i >= 0; --i) {
          let st = before2[i];
          switch (st.type) {
            case "space":
            case "comment":
            case "newline":
              offset -= st.source.length;
              continue;
          }
          st = before2[++i];
          while (st?.type === "space") {
            offset += st.source.length;
            st = before2[++i];
          }
          break;
        }
      }
      return offset;
    }
    exports.emptyScalarPosition = emptyScalarPosition;
  }
});

// ../../node_modules/yaml/dist/compose/compose-node.js
var require_compose_node = __commonJS({
  "../../node_modules/yaml/dist/compose/compose-node.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var composeCollection = require_compose_collection();
    var composeScalar = require_compose_scalar();
    var resolveEnd = require_resolve_end();
    var utilEmptyScalarPosition = require_util_empty_scalar_position();
    var CN = { composeNode, composeEmptyNode };
    function composeNode(ctx, token2, props, onError) {
      const atKey = ctx.atKey;
      const { spaceBefore, comment, anchor, tag } = props;
      let node;
      let isSrcToken = true;
      switch (token2.type) {
        case "alias":
          node = composeAlias(ctx, token2, onError);
          if (anchor || tag)
            onError(token2, "ALIAS_PROPS", "An alias node must not specify any properties");
          break;
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
        case "block-scalar":
          node = composeScalar.composeScalar(ctx, token2, tag, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
          break;
        case "block-map":
        case "block-seq":
        case "flow-collection":
          try {
            node = composeCollection.composeCollection(CN, ctx, token2, props, onError);
            if (anchor)
              node.anchor = anchor.source.substring(1);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            onError(token2, "RESOURCE_EXHAUSTION", message);
          }
          break;
        default: {
          const message = token2.type === "error" ? token2.message : `Unsupported token (type: ${token2.type})`;
          onError(token2, "UNEXPECTED_TOKEN", message);
          isSrcToken = false;
        }
      }
      node ?? (node = composeEmptyNode(ctx, token2.offset, void 0, null, props, onError));
      if (anchor && node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      if (atKey && ctx.options.stringKeys && (!identity.isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
        const msg = "With stringKeys, all keys must be strings";
        onError(tag ?? token2, "NON_STRING_KEY", msg);
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        if (token2.type === "scalar" && token2.source === "")
          node.comment = comment;
        else
          node.commentBefore = comment;
      }
      if (ctx.options.keepSourceTokens && isSrcToken)
        node.srcToken = token2;
      return node;
    }
    function composeEmptyNode(ctx, offset, before2, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
      const token2 = {
        type: "scalar",
        offset: utilEmptyScalarPosition.emptyScalarPosition(offset, before2, pos),
        indent: -1,
        source: ""
      };
      const node = composeScalar.composeScalar(ctx, token2, tag, onError);
      if (anchor) {
        node.anchor = anchor.source.substring(1);
        if (node.anchor === "")
          onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        node.comment = comment;
        node.range[2] = end;
      }
      return node;
    }
    function composeAlias({ options }, { offset, source, end }, onError) {
      const alias = new Alias.Alias(source.substring(1));
      if (alias.source === "")
        onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
      if (alias.source.endsWith(":"))
        onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, options.strict, onError);
      alias.range = [offset, valueEnd, re.offset];
      if (re.comment)
        alias.comment = re.comment;
      return alias;
    }
    exports.composeEmptyNode = composeEmptyNode;
    exports.composeNode = composeNode;
  }
});

// ../../node_modules/yaml/dist/compose/compose-doc.js
var require_compose_doc = __commonJS({
  "../../node_modules/yaml/dist/compose/compose-doc.js"(exports) {
    "use strict";
    var Document = require_Document();
    var composeNode = require_compose_node();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    function composeDoc(options, directives, { offset, start, value, end }, onError) {
      const opts = Object.assign({ _directives: directives }, options);
      const doc = new Document.Document(void 0, opts);
      const ctx = {
        atKey: false,
        atRoot: true,
        directives: doc.directives,
        options: doc.options,
        schema: doc.schema
      };
      const props = resolveProps.resolveProps(start, {
        indicator: "doc-start",
        next: value ?? end?.[0],
        offset,
        onError,
        parentIndent: 0,
        startOnNewline: true
      });
      if (props.found) {
        doc.directives.docStart = true;
        if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
          onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
      }
      doc.contents = value ? composeNode.composeNode(ctx, value, props, onError) : composeNode.composeEmptyNode(ctx, props.end, start, null, props, onError);
      const contentEnd = doc.contents.range[2];
      const re = resolveEnd.resolveEnd(end, contentEnd, false, onError);
      if (re.comment)
        doc.comment = re.comment;
      doc.range = [offset, contentEnd, re.offset];
      return doc;
    }
    exports.composeDoc = composeDoc;
  }
});

// ../../node_modules/yaml/dist/compose/composer.js
var require_composer = __commonJS({
  "../../node_modules/yaml/dist/compose/composer.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var directives = require_directives();
    var Document = require_Document();
    var errors = require_errors();
    var identity = require_identity();
    var composeDoc = require_compose_doc();
    var resolveEnd = require_resolve_end();
    function getErrorPos(src) {
      if (typeof src === "number")
        return [src, src + 1];
      if (Array.isArray(src))
        return src.length === 2 ? src : [src[0], src[1]];
      const { offset, source } = src;
      return [offset, offset + (typeof source === "string" ? source.length : 1)];
    }
    function parsePrelude(prelude) {
      let comment = "";
      let atComment = false;
      let afterEmptyLine = false;
      for (let i = 0; i < prelude.length; ++i) {
        const source = prelude[i];
        switch (source[0]) {
          case "#":
            comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
            atComment = true;
            afterEmptyLine = false;
            break;
          case "%":
            if (prelude[i + 1]?.[0] !== "#")
              i += 1;
            atComment = false;
            break;
          default:
            if (!atComment)
              afterEmptyLine = true;
            atComment = false;
        }
      }
      return { comment, afterEmptyLine };
    }
    var Composer = class {
      constructor(options = {}) {
        this.doc = null;
        this.atDirectives = false;
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
        this.onError = (source, code, message, warning) => {
          const pos = getErrorPos(source);
          if (warning)
            this.warnings.push(new errors.YAMLWarning(pos, code, message));
          else
            this.errors.push(new errors.YAMLParseError(pos, code, message));
        };
        this.directives = new directives.Directives({ version: options.version || "1.2" });
        this.options = options;
      }
      decorate(doc, afterDoc) {
        const { comment, afterEmptyLine } = parsePrelude(this.prelude);
        if (comment) {
          const dc = doc.contents;
          if (afterDoc) {
            doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
          } else if (afterEmptyLine || doc.directives.docStart || !dc) {
            doc.commentBefore = comment;
          } else if (identity.isCollection(dc) && !dc.flow && dc.items.length > 0) {
            let it = dc.items[0];
            if (identity.isPair(it))
              it = it.key;
            const cb = it.commentBefore;
            it.commentBefore = cb ? `${comment}
${cb}` : comment;
          } else {
            const cb = dc.commentBefore;
            dc.commentBefore = cb ? `${comment}
${cb}` : comment;
          }
        }
        if (afterDoc) {
          for (let i = 0; i < this.errors.length; ++i)
            doc.errors.push(this.errors[i]);
          for (let i = 0; i < this.warnings.length; ++i)
            doc.warnings.push(this.warnings[i]);
        } else {
          doc.errors = this.errors;
          doc.warnings = this.warnings;
        }
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
      }
      /**
       * Current stream status information.
       *
       * Mostly useful at the end of input for an empty stream.
       */
      streamInfo() {
        return {
          comment: parsePrelude(this.prelude).comment,
          directives: this.directives,
          errors: this.errors,
          warnings: this.warnings
        };
      }
      /**
       * Compose tokens into documents.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *compose(tokens, forceDoc = false, endOffset = -1) {
        for (const token2 of tokens)
          yield* this.next(token2);
        yield* this.end(forceDoc, endOffset);
      }
      /** Advance the composer by one CST token. */
      *next(token2) {
        if (node_process.env.LOG_STREAM)
          console.dir(token2, { depth: null });
        switch (token2.type) {
          case "directive":
            this.directives.add(token2.source, (offset, message, warning) => {
              const pos = getErrorPos(token2);
              pos[0] += offset;
              this.onError(pos, "BAD_DIRECTIVE", message, warning);
            });
            this.prelude.push(token2.source);
            this.atDirectives = true;
            break;
          case "document": {
            const doc = composeDoc.composeDoc(this.options, this.directives, token2, this.onError);
            if (this.atDirectives && !doc.directives.docStart)
              this.onError(token2, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
            this.decorate(doc, false);
            if (this.doc)
              yield this.doc;
            this.doc = doc;
            this.atDirectives = false;
            break;
          }
          case "byte-order-mark":
          case "space":
            break;
          case "comment":
          case "newline":
            this.prelude.push(token2.source);
            break;
          case "error": {
            const msg = token2.source ? `${token2.message}: ${JSON.stringify(token2.source)}` : token2.message;
            const error = new errors.YAMLParseError(getErrorPos(token2), "UNEXPECTED_TOKEN", msg);
            if (this.atDirectives || !this.doc)
              this.errors.push(error);
            else
              this.doc.errors.push(error);
            break;
          }
          case "doc-end": {
            if (!this.doc) {
              const msg = "Unexpected doc-end without preceding document";
              this.errors.push(new errors.YAMLParseError(getErrorPos(token2), "UNEXPECTED_TOKEN", msg));
              break;
            }
            this.doc.directives.docEnd = true;
            const end = resolveEnd.resolveEnd(token2.end, token2.offset + token2.source.length, this.doc.options.strict, this.onError);
            this.decorate(this.doc, true);
            if (end.comment) {
              const dc = this.doc.comment;
              this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
            }
            this.doc.range[2] = end.offset;
            break;
          }
          default:
            this.errors.push(new errors.YAMLParseError(getErrorPos(token2), "UNEXPECTED_TOKEN", `Unsupported token ${token2.type}`));
        }
      }
      /**
       * Call at end of input to yield any remaining document.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *end(forceDoc = false, endOffset = -1) {
        if (this.doc) {
          this.decorate(this.doc, true);
          yield this.doc;
          this.doc = null;
        } else if (forceDoc) {
          const opts = Object.assign({ _directives: this.directives }, this.options);
          const doc = new Document.Document(void 0, opts);
          if (this.atDirectives)
            this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
          doc.range = [0, endOffset, endOffset];
          this.decorate(doc, false);
          yield doc;
        }
      }
    };
    exports.Composer = Composer;
  }
});

// ../../node_modules/yaml/dist/parse/cst-scalar.js
var require_cst_scalar = __commonJS({
  "../../node_modules/yaml/dist/parse/cst-scalar.js"(exports) {
    "use strict";
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    var errors = require_errors();
    var stringifyString = require_stringifyString();
    function resolveAsScalar(token2, strict = true, onError) {
      if (token2) {
        const _onError = (pos, code, message) => {
          const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
          if (onError)
            onError(offset, code, message);
          else
            throw new errors.YAMLParseError([offset, offset + 1], code, message);
        };
        switch (token2.type) {
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return resolveFlowScalar.resolveFlowScalar(token2, strict, _onError);
          case "block-scalar":
            return resolveBlockScalar.resolveBlockScalar({ options: { strict } }, token2, _onError);
        }
      }
      return null;
    }
    function createScalarToken(value, context) {
      const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey,
        indent: indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      const end = context.end ?? [
        { type: "newline", offset: -1, indent, source: "\n" }
      ];
      switch (source[0]) {
        case "|":
        case ">": {
          const he = source.indexOf("\n");
          const head = source.substring(0, he);
          const body = source.substring(he + 1) + "\n";
          const props = [
            { type: "block-scalar-header", offset, indent, source: head }
          ];
          if (!addEndtoBlockProps(props, end))
            props.push({ type: "newline", offset: -1, indent, source: "\n" });
          return { type: "block-scalar", offset, indent, props, source: body };
        }
        case '"':
          return { type: "double-quoted-scalar", offset, indent, source, end };
        case "'":
          return { type: "single-quoted-scalar", offset, indent, source, end };
        default:
          return { type: "scalar", offset, indent, source, end };
      }
    }
    function setScalarValue(token2, value, context = {}) {
      let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
      let indent = "indent" in token2 ? token2.indent : null;
      if (afterKey && typeof indent === "number")
        indent += 2;
      if (!type)
        switch (token2.type) {
          case "single-quoted-scalar":
            type = "QUOTE_SINGLE";
            break;
          case "double-quoted-scalar":
            type = "QUOTE_DOUBLE";
            break;
          case "block-scalar": {
            const header = token2.props[0];
            if (header.type !== "block-scalar-header")
              throw new Error("Invalid block scalar header");
            type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
            break;
          }
          default:
            type = "PLAIN";
        }
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey: implicitKey || indent === null,
        indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      switch (source[0]) {
        case "|":
        case ">":
          setBlockScalarValue(token2, source);
          break;
        case '"':
          setFlowScalarValue(token2, source, "double-quoted-scalar");
          break;
        case "'":
          setFlowScalarValue(token2, source, "single-quoted-scalar");
          break;
        default:
          setFlowScalarValue(token2, source, "scalar");
      }
    }
    function setBlockScalarValue(token2, source) {
      const he = source.indexOf("\n");
      const head = source.substring(0, he);
      const body = source.substring(he + 1) + "\n";
      if (token2.type === "block-scalar") {
        const header = token2.props[0];
        if (header.type !== "block-scalar-header")
          throw new Error("Invalid block scalar header");
        header.source = head;
        token2.source = body;
      } else {
        const { offset } = token2;
        const indent = "indent" in token2 ? token2.indent : -1;
        const props = [
          { type: "block-scalar-header", offset, indent, source: head }
        ];
        if (!addEndtoBlockProps(props, "end" in token2 ? token2.end : void 0))
          props.push({ type: "newline", offset: -1, indent, source: "\n" });
        for (const key of Object.keys(token2))
          if (key !== "type" && key !== "offset")
            delete token2[key];
        Object.assign(token2, { type: "block-scalar", indent, props, source: body });
      }
    }
    function addEndtoBlockProps(props, end) {
      if (end)
        for (const st of end)
          switch (st.type) {
            case "space":
            case "comment":
              props.push(st);
              break;
            case "newline":
              props.push(st);
              return true;
          }
      return false;
    }
    function setFlowScalarValue(token2, source, type) {
      switch (token2.type) {
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          token2.type = type;
          token2.source = source;
          break;
        case "block-scalar": {
          const end = token2.props.slice(1);
          let oa = source.length;
          if (token2.props[0].type === "block-scalar-header")
            oa -= token2.props[0].source.length;
          for (const tok of end)
            tok.offset += oa;
          delete token2.props;
          Object.assign(token2, { type, source, end });
          break;
        }
        case "block-map":
        case "block-seq": {
          const offset = token2.offset + source.length;
          const nl = { type: "newline", offset, indent: token2.indent, source: "\n" };
          delete token2.items;
          Object.assign(token2, { type, source, end: [nl] });
          break;
        }
        default: {
          const indent = "indent" in token2 ? token2.indent : -1;
          const end = "end" in token2 && Array.isArray(token2.end) ? token2.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
          for (const key of Object.keys(token2))
            if (key !== "type" && key !== "offset")
              delete token2[key];
          Object.assign(token2, { type, indent, source, end });
        }
      }
    }
    exports.createScalarToken = createScalarToken;
    exports.resolveAsScalar = resolveAsScalar;
    exports.setScalarValue = setScalarValue;
  }
});

// ../../node_modules/yaml/dist/parse/cst-stringify.js
var require_cst_stringify = __commonJS({
  "../../node_modules/yaml/dist/parse/cst-stringify.js"(exports) {
    "use strict";
    var stringify = (cst) => "type" in cst ? stringifyToken(cst) : stringifyItem(cst);
    function stringifyToken(token2) {
      switch (token2.type) {
        case "block-scalar": {
          let res = "";
          for (const tok of token2.props)
            res += stringifyToken(tok);
          return res + token2.source;
        }
        case "block-map":
        case "block-seq": {
          let res = "";
          for (const item of token2.items)
            res += stringifyItem(item);
          return res;
        }
        case "flow-collection": {
          let res = token2.start.source;
          for (const item of token2.items)
            res += stringifyItem(item);
          for (const st of token2.end)
            res += st.source;
          return res;
        }
        case "document": {
          let res = stringifyItem(token2);
          if (token2.end)
            for (const st of token2.end)
              res += st.source;
          return res;
        }
        default: {
          let res = token2.source;
          if ("end" in token2 && token2.end)
            for (const st of token2.end)
              res += st.source;
          return res;
        }
      }
    }
    function stringifyItem({ start, key, sep: sep2, value }) {
      let res = "";
      for (const st of start)
        res += st.source;
      if (key)
        res += stringifyToken(key);
      if (sep2)
        for (const st of sep2)
          res += st.source;
      if (value)
        res += stringifyToken(value);
      return res;
    }
    exports.stringify = stringify;
  }
});

// ../../node_modules/yaml/dist/parse/cst-visit.js
var require_cst_visit = __commonJS({
  "../../node_modules/yaml/dist/parse/cst-visit.js"(exports) {
    "use strict";
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove item");
    function visit(cst, visitor) {
      if ("type" in cst && cst.type === "document")
        cst = { start: cst.start, value: cst.value };
      _visit(Object.freeze([]), cst, visitor);
    }
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    visit.itemAtPath = (cst, path) => {
      let item = cst;
      for (const [field, index] of path) {
        const tok = item?.[field];
        if (tok && "items" in tok) {
          item = tok.items[index];
        } else
          return void 0;
      }
      return item;
    };
    visit.parentCollection = (cst, path) => {
      const parent = visit.itemAtPath(cst, path.slice(0, -1));
      const field = path[path.length - 1][0];
      const coll = parent?.[field];
      if (coll && "items" in coll)
        return coll;
      throw new Error("Parent collection not found");
    };
    function _visit(path, item, visitor) {
      let ctrl = visitor(item, path);
      if (typeof ctrl === "symbol")
        return ctrl;
      for (const field of ["key", "value"]) {
        const token2 = item[field];
        if (token2 && "items" in token2) {
          for (let i = 0; i < token2.items.length; ++i) {
            const ci = _visit(Object.freeze(path.concat([[field, i]])), token2.items[i], visitor);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              token2.items.splice(i, 1);
              i -= 1;
            }
          }
          if (typeof ctrl === "function" && field === "key")
            ctrl = ctrl(item, path);
        }
      }
      return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
    }
    exports.visit = visit;
  }
});

// ../../node_modules/yaml/dist/parse/cst.js
var require_cst = __commonJS({
  "../../node_modules/yaml/dist/parse/cst.js"(exports) {
    "use strict";
    var cstScalar = require_cst_scalar();
    var cstStringify = require_cst_stringify();
    var cstVisit = require_cst_visit();
    var BOM = "\uFEFF";
    var DOCUMENT = "";
    var FLOW_END = "";
    var SCALAR = "";
    var isCollection = (token2) => !!token2 && "items" in token2;
    var isScalar2 = (token2) => !!token2 && (token2.type === "scalar" || token2.type === "single-quoted-scalar" || token2.type === "double-quoted-scalar" || token2.type === "block-scalar");
    function prettyToken(token2) {
      switch (token2) {
        case BOM:
          return "<BOM>";
        case DOCUMENT:
          return "<DOC>";
        case FLOW_END:
          return "<FLOW_END>";
        case SCALAR:
          return "<SCALAR>";
        default:
          return JSON.stringify(token2);
      }
    }
    function tokenType(source) {
      switch (source) {
        case BOM:
          return "byte-order-mark";
        case DOCUMENT:
          return "doc-mode";
        case FLOW_END:
          return "flow-error-end";
        case SCALAR:
          return "scalar";
        case "---":
          return "doc-start";
        case "...":
          return "doc-end";
        case "":
        case "\n":
        case "\r\n":
          return "newline";
        case "-":
          return "seq-item-ind";
        case "?":
          return "explicit-key-ind";
        case ":":
          return "map-value-ind";
        case "{":
          return "flow-map-start";
        case "}":
          return "flow-map-end";
        case "[":
          return "flow-seq-start";
        case "]":
          return "flow-seq-end";
        case ",":
          return "comma";
      }
      switch (source[0]) {
        case " ":
        case "	":
          return "space";
        case "#":
          return "comment";
        case "%":
          return "directive-line";
        case "*":
          return "alias";
        case "&":
          return "anchor";
        case "!":
          return "tag";
        case "'":
          return "single-quoted-scalar";
        case '"':
          return "double-quoted-scalar";
        case "|":
        case ">":
          return "block-scalar-header";
      }
      return null;
    }
    exports.createScalarToken = cstScalar.createScalarToken;
    exports.resolveAsScalar = cstScalar.resolveAsScalar;
    exports.setScalarValue = cstScalar.setScalarValue;
    exports.stringify = cstStringify.stringify;
    exports.visit = cstVisit.visit;
    exports.BOM = BOM;
    exports.DOCUMENT = DOCUMENT;
    exports.FLOW_END = FLOW_END;
    exports.SCALAR = SCALAR;
    exports.isCollection = isCollection;
    exports.isScalar = isScalar2;
    exports.prettyToken = prettyToken;
    exports.tokenType = tokenType;
  }
});

// ../../node_modules/yaml/dist/parse/lexer.js
var require_lexer = __commonJS({
  "../../node_modules/yaml/dist/parse/lexer.js"(exports) {
    "use strict";
    var cst = require_cst();
    function isEmpty(ch) {
      switch (ch) {
        case void 0:
        case " ":
        case "\n":
        case "\r":
        case "	":
          return true;
        default:
          return false;
      }
    }
    var hexDigits = new Set("0123456789ABCDEFabcdef");
    var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
    var flowIndicatorChars = new Set(",[]{}");
    var invalidAnchorChars = new Set(" ,[]{}\n\r	");
    var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
    var Lexer = class {
      constructor() {
        this.atEnd = false;
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        this.buffer = "";
        this.flowKey = false;
        this.flowLevel = 0;
        this.indentNext = 0;
        this.indentValue = 0;
        this.lineEndPos = null;
        this.next = null;
        this.pos = 0;
      }
      /**
       * Generate YAML tokens from the `source` string. If `incomplete`,
       * a part of the last line may be left as a buffer for the next call.
       *
       * @returns A generator of lexical tokens
       */
      *lex(source, incomplete = false) {
        if (source) {
          if (typeof source !== "string")
            throw TypeError("source is not a string");
          this.buffer = this.buffer ? this.buffer + source : source;
          this.lineEndPos = null;
        }
        this.atEnd = !incomplete;
        let next = this.next ?? "stream";
        while (next && (incomplete || this.hasChars(1)))
          next = yield* this.parseNext(next);
      }
      atLineEnd() {
        let i = this.pos;
        let ch = this.buffer[i];
        while (ch === " " || ch === "	")
          ch = this.buffer[++i];
        if (!ch || ch === "#" || ch === "\n")
          return true;
        if (ch === "\r")
          return this.buffer[i + 1] === "\n";
        return false;
      }
      charAt(n) {
        return this.buffer[this.pos + n];
      }
      continueScalar(offset) {
        let ch = this.buffer[offset];
        if (this.indentNext > 0) {
          let indent = 0;
          while (ch === " ")
            ch = this.buffer[++indent + offset];
          if (ch === "\r") {
            const next = this.buffer[indent + offset + 1];
            if (next === "\n" || !next && !this.atEnd)
              return offset + indent + 1;
          }
          return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
        }
        if (ch === "-" || ch === ".") {
          const dt = this.buffer.substr(offset, 3);
          if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
            return -1;
        }
        return offset;
      }
      getLine() {
        let end = this.lineEndPos;
        if (typeof end !== "number" || end !== -1 && end < this.pos) {
          end = this.buffer.indexOf("\n", this.pos);
          this.lineEndPos = end;
        }
        if (end === -1)
          return this.atEnd ? this.buffer.substring(this.pos) : null;
        if (this.buffer[end - 1] === "\r")
          end -= 1;
        return this.buffer.substring(this.pos, end);
      }
      hasChars(n) {
        return this.pos + n <= this.buffer.length;
      }
      setNext(state) {
        this.buffer = this.buffer.substring(this.pos);
        this.pos = 0;
        this.lineEndPos = null;
        this.next = state;
        return null;
      }
      peek(n) {
        return this.buffer.substr(this.pos, n);
      }
      *parseNext(next) {
        switch (next) {
          case "stream":
            return yield* this.parseStream();
          case "line-start":
            return yield* this.parseLineStart();
          case "block-start":
            return yield* this.parseBlockStart();
          case "doc":
            return yield* this.parseDocument();
          case "flow":
            return yield* this.parseFlowCollection();
          case "quoted-scalar":
            return yield* this.parseQuotedScalar();
          case "block-scalar":
            return yield* this.parseBlockScalar();
          case "plain-scalar":
            return yield* this.parsePlainScalar();
        }
      }
      *parseStream() {
        let line = this.getLine();
        if (line === null)
          return this.setNext("stream");
        if (line[0] === cst.BOM) {
          yield* this.pushCount(1);
          line = line.substring(1);
        }
        if (line[0] === "%") {
          let dirEnd = line.length;
          let cs = line.indexOf("#");
          while (cs !== -1) {
            const ch = line[cs - 1];
            if (ch === " " || ch === "	") {
              dirEnd = cs - 1;
              break;
            } else {
              cs = line.indexOf("#", cs + 1);
            }
          }
          while (true) {
            const ch = line[dirEnd - 1];
            if (ch === " " || ch === "	")
              dirEnd -= 1;
            else
              break;
          }
          const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
          yield* this.pushCount(line.length - n);
          this.pushNewline();
          return "stream";
        }
        if (this.atLineEnd()) {
          const sp = yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - sp);
          yield* this.pushNewline();
          return "stream";
        }
        yield cst.DOCUMENT;
        return yield* this.parseLineStart();
      }
      *parseLineStart() {
        const ch = this.charAt(0);
        if (!ch && !this.atEnd)
          return this.setNext("line-start");
        if (ch === "-" || ch === ".") {
          if (!this.atEnd && !this.hasChars(4))
            return this.setNext("line-start");
          const s = this.peek(3);
          if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
            yield* this.pushCount(3);
            this.indentValue = 0;
            this.indentNext = 0;
            return s === "---" ? "doc" : "stream";
          }
        }
        this.indentValue = yield* this.pushSpaces(false);
        if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
          this.indentNext = this.indentValue;
        return yield* this.parseBlockStart();
      }
      *parseBlockStart() {
        const [ch0, ch1] = this.peek(2);
        if (!ch1 && !this.atEnd)
          return this.setNext("block-start");
        if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
          const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
          this.indentNext = this.indentValue + 1;
          this.indentValue += n;
          return "block-start";
        }
        return "doc";
      }
      *parseDocument() {
        yield* this.pushSpaces(true);
        const line = this.getLine();
        if (line === null)
          return this.setNext("doc");
        let n = yield* this.pushIndicators();
        switch (line[n]) {
          case "#":
            yield* this.pushCount(line.length - n);
          // fallthrough
          case void 0:
            yield* this.pushNewline();
            return yield* this.parseLineStart();
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel = 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            return "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "doc";
          case '"':
          case "'":
            return yield* this.parseQuotedScalar();
          case "|":
          case ">":
            n += yield* this.parseBlockScalarHeader();
            n += yield* this.pushSpaces(true);
            yield* this.pushCount(line.length - n);
            yield* this.pushNewline();
            return yield* this.parseBlockScalar();
          default:
            return yield* this.parsePlainScalar();
        }
      }
      *parseFlowCollection() {
        let nl, sp;
        let indent = -1;
        do {
          nl = yield* this.pushNewline();
          if (nl > 0) {
            sp = yield* this.pushSpaces(false);
            this.indentValue = indent = sp;
          } else {
            sp = 0;
          }
          sp += yield* this.pushSpaces(true);
        } while (nl + sp > 0);
        const line = this.getLine();
        if (line === null)
          return this.setNext("flow");
        if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
          const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
          if (!atFlowEndMarker) {
            this.flowLevel = 0;
            yield cst.FLOW_END;
            return yield* this.parseLineStart();
          }
        }
        let n = 0;
        while (line[n] === ",") {
          n += yield* this.pushCount(1);
          n += yield* this.pushSpaces(true);
          this.flowKey = false;
        }
        n += yield* this.pushIndicators();
        switch (line[n]) {
          case void 0:
            return "flow";
          case "#":
            yield* this.pushCount(line.length - n);
            return "flow";
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel += 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            this.flowKey = true;
            this.flowLevel -= 1;
            return this.flowLevel ? "flow" : "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "flow";
          case '"':
          case "'":
            this.flowKey = true;
            return yield* this.parseQuotedScalar();
          case ":": {
            const next = this.charAt(1);
            if (this.flowKey || isEmpty(next) || next === ",") {
              this.flowKey = false;
              yield* this.pushCount(1);
              yield* this.pushSpaces(true);
              return "flow";
            }
          }
          // fallthrough
          default:
            this.flowKey = false;
            return yield* this.parsePlainScalar();
        }
      }
      *parseQuotedScalar() {
        const quote2 = this.charAt(0);
        let end = this.buffer.indexOf(quote2, this.pos + 1);
        if (quote2 === "'") {
          while (end !== -1 && this.buffer[end + 1] === "'")
            end = this.buffer.indexOf("'", end + 2);
        } else {
          while (end !== -1) {
            let n = 0;
            while (this.buffer[end - 1 - n] === "\\")
              n += 1;
            if (n % 2 === 0)
              break;
            end = this.buffer.indexOf('"', end + 1);
          }
        }
        const qb = this.buffer.substring(0, end);
        let nl = qb.indexOf("\n", this.pos);
        if (nl !== -1) {
          while (nl !== -1) {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = qb.indexOf("\n", cs);
          }
          if (nl !== -1) {
            end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
          }
        }
        if (end === -1) {
          if (!this.atEnd)
            return this.setNext("quoted-scalar");
          end = this.buffer.length;
        }
        yield* this.pushToIndex(end + 1, false);
        return this.flowLevel ? "flow" : "doc";
      }
      *parseBlockScalarHeader() {
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        let i = this.pos;
        while (true) {
          const ch = this.buffer[++i];
          if (ch === "+")
            this.blockScalarKeep = true;
          else if (ch > "0" && ch <= "9")
            this.blockScalarIndent = Number(ch) - 1;
          else if (ch !== "-")
            break;
        }
        return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
      }
      *parseBlockScalar() {
        let nl = this.pos - 1;
        let indent = 0;
        let ch;
        loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
          switch (ch) {
            case " ":
              indent += 1;
              break;
            case "\n":
              nl = i2;
              indent = 0;
              break;
            case "\r": {
              const next = this.buffer[i2 + 1];
              if (!next && !this.atEnd)
                return this.setNext("block-scalar");
              if (next === "\n")
                break;
            }
            // fallthrough
            default:
              break loop;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("block-scalar");
        if (indent >= this.indentNext) {
          if (this.blockScalarIndent === -1)
            this.indentNext = indent;
          else {
            this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
          }
          do {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = this.buffer.indexOf("\n", cs);
          } while (nl !== -1);
          if (nl === -1) {
            if (!this.atEnd)
              return this.setNext("block-scalar");
            nl = this.buffer.length;
          }
        }
        let i = nl + 1;
        ch = this.buffer[i];
        while (ch === " ")
          ch = this.buffer[++i];
        if (ch === "	") {
          while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
            ch = this.buffer[++i];
          nl = i - 1;
        } else if (!this.blockScalarKeep) {
          do {
            let i2 = nl - 1;
            let ch2 = this.buffer[i2];
            if (ch2 === "\r")
              ch2 = this.buffer[--i2];
            const lastChar = i2;
            while (ch2 === " ")
              ch2 = this.buffer[--i2];
            if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
              nl = i2;
            else
              break;
          } while (true);
        }
        yield cst.SCALAR;
        yield* this.pushToIndex(nl + 1, true);
        return yield* this.parseLineStart();
      }
      *parsePlainScalar() {
        const inFlow = this.flowLevel > 0;
        let end = this.pos - 1;
        let i = this.pos - 1;
        let ch;
        while (ch = this.buffer[++i]) {
          if (ch === ":") {
            const next = this.buffer[i + 1];
            if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
              break;
            end = i;
          } else if (isEmpty(ch)) {
            let next = this.buffer[i + 1];
            if (ch === "\r") {
              if (next === "\n") {
                i += 1;
                ch = "\n";
                next = this.buffer[i + 1];
              } else
                end = i;
            }
            if (next === "#" || inFlow && flowIndicatorChars.has(next))
              break;
            if (ch === "\n") {
              const cs = this.continueScalar(i + 1);
              if (cs === -1)
                break;
              i = Math.max(i, cs - 2);
            }
          } else {
            if (inFlow && flowIndicatorChars.has(ch))
              break;
            end = i;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("plain-scalar");
        yield cst.SCALAR;
        yield* this.pushToIndex(end + 1, true);
        return inFlow ? "flow" : "doc";
      }
      *pushCount(n) {
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos += n;
          return n;
        }
        return 0;
      }
      *pushToIndex(i, allowEmpty) {
        const s = this.buffer.slice(this.pos, i);
        if (s) {
          yield s;
          this.pos += s.length;
          return s.length;
        } else if (allowEmpty)
          yield "";
        return 0;
      }
      *pushIndicators() {
        let n = 0;
        loop: while (true) {
          switch (this.charAt(0)) {
            case "!":
              n += yield* this.pushTag();
              n += yield* this.pushSpaces(true);
              continue loop;
            case "&":
              n += yield* this.pushUntil(isNotAnchorChar);
              n += yield* this.pushSpaces(true);
              continue loop;
            case "-":
            // this is an error
            case "?":
            // this is an error outside flow collections
            case ":": {
              const inFlow = this.flowLevel > 0;
              const ch1 = this.charAt(1);
              if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
                if (!inFlow)
                  this.indentNext = this.indentValue + 1;
                else if (this.flowKey)
                  this.flowKey = false;
                n += yield* this.pushCount(1);
                n += yield* this.pushSpaces(true);
                continue loop;
              }
            }
          }
          break loop;
        }
        return n;
      }
      *pushTag() {
        if (this.charAt(1) === "<") {
          let i = this.pos + 2;
          let ch = this.buffer[i];
          while (!isEmpty(ch) && ch !== ">")
            ch = this.buffer[++i];
          return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
        } else {
          let i = this.pos + 1;
          let ch = this.buffer[i];
          while (ch) {
            if (tagChars.has(ch))
              ch = this.buffer[++i];
            else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
              ch = this.buffer[i += 3];
            } else
              break;
          }
          return yield* this.pushToIndex(i, false);
        }
      }
      *pushNewline() {
        const ch = this.buffer[this.pos];
        if (ch === "\n")
          return yield* this.pushCount(1);
        else if (ch === "\r" && this.charAt(1) === "\n")
          return yield* this.pushCount(2);
        else
          return 0;
      }
      *pushSpaces(allowTabs) {
        let i = this.pos - 1;
        let ch;
        do {
          ch = this.buffer[++i];
        } while (ch === " " || allowTabs && ch === "	");
        const n = i - this.pos;
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos = i;
        }
        return n;
      }
      *pushUntil(test) {
        let i = this.pos;
        let ch = this.buffer[i];
        while (!test(ch))
          ch = this.buffer[++i];
        return yield* this.pushToIndex(i, false);
      }
    };
    exports.Lexer = Lexer;
  }
});

// ../../node_modules/yaml/dist/parse/line-counter.js
var require_line_counter = __commonJS({
  "../../node_modules/yaml/dist/parse/line-counter.js"(exports) {
    "use strict";
    var LineCounter2 = class {
      constructor() {
        this.lineStarts = [];
        this.addNewLine = (offset) => this.lineStarts.push(offset);
        this.linePos = (offset) => {
          let low = 0;
          let high = this.lineStarts.length;
          while (low < high) {
            const mid = low + high >> 1;
            if (this.lineStarts[mid] < offset)
              low = mid + 1;
            else
              high = mid;
          }
          if (this.lineStarts[low] === offset)
            return { line: low + 1, col: 1 };
          if (low === 0)
            return { line: 0, col: offset };
          const start = this.lineStarts[low - 1];
          return { line: low, col: offset - start + 1 };
        };
      }
    };
    exports.LineCounter = LineCounter2;
  }
});

// ../../node_modules/yaml/dist/parse/parser.js
var require_parser = __commonJS({
  "../../node_modules/yaml/dist/parse/parser.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var cst = require_cst();
    var lexer = require_lexer();
    function includesToken(list2, type) {
      for (let i = 0; i < list2.length; ++i)
        if (list2[i].type === type)
          return true;
      return false;
    }
    function findNonEmptyIndex(list2) {
      for (let i = 0; i < list2.length; ++i) {
        switch (list2[i].type) {
          case "space":
          case "comment":
          case "newline":
            break;
          default:
            return i;
        }
      }
      return -1;
    }
    function isFlowToken(token2) {
      switch (token2?.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
        case "flow-collection":
          return true;
        default:
          return false;
      }
    }
    function getPrevProps(parent) {
      switch (parent.type) {
        case "document":
          return parent.start;
        case "block-map": {
          const it = parent.items[parent.items.length - 1];
          return it.sep ?? it.start;
        }
        case "block-seq":
          return parent.items[parent.items.length - 1].start;
        /* istanbul ignore next should not happen */
        default:
          return [];
      }
    }
    function getFirstKeyStartProps(prev) {
      if (prev.length === 0)
        return [];
      let i = prev.length;
      loop: while (--i >= 0) {
        switch (prev[i].type) {
          case "doc-start":
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
          case "newline":
            break loop;
        }
      }
      while (prev[++i]?.type === "space") {
      }
      return prev.splice(i, prev.length);
    }
    function arrayPushArray(target, source) {
      if (source.length < 1e5)
        Array.prototype.push.apply(target, source);
      else
        for (let i = 0; i < source.length; ++i)
          target.push(source[i]);
    }
    function fixFlowSeqItems(fc) {
      if (fc.start.type === "flow-seq-start") {
        for (const it of fc.items) {
          if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
            if (it.key)
              it.value = it.key;
            delete it.key;
            if (isFlowToken(it.value)) {
              if (it.value.end)
                arrayPushArray(it.value.end, it.sep);
              else
                it.value.end = it.sep;
            } else
              arrayPushArray(it.start, it.sep);
            delete it.sep;
          }
        }
      }
    }
    var Parser2 = class {
      /**
       * @param onNewLine - If defined, called separately with the start position of
       *   each new line (in `parse()`, including the start of input).
       */
      constructor(onNewLine) {
        this.atNewLine = true;
        this.atScalar = false;
        this.indent = 0;
        this.offset = 0;
        this.onKeyLine = false;
        this.stack = [];
        this.source = "";
        this.type = "";
        this.lexer = new lexer.Lexer();
        this.onNewLine = onNewLine;
      }
      /**
       * Parse `source` as a YAML stream.
       * If `incomplete`, a part of the last line may be left as a buffer for the next call.
       *
       * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
       *
       * @returns A generator of tokens representing each directive, document, and other structure.
       */
      *parse(source, incomplete = false) {
        if (this.onNewLine && this.offset === 0)
          this.onNewLine(0);
        for (const lexeme of this.lexer.lex(source, incomplete))
          yield* this.next(lexeme);
        if (!incomplete)
          yield* this.end();
      }
      /**
       * Advance the parser by the `source` of one lexical token.
       */
      *next(source) {
        this.source = source;
        if (node_process.env.LOG_TOKENS)
          console.log("|", cst.prettyToken(source));
        if (this.atScalar) {
          this.atScalar = false;
          yield* this.step();
          this.offset += source.length;
          return;
        }
        const type = cst.tokenType(source);
        if (!type) {
          const message = `Not a YAML token: ${source}`;
          yield* this.pop({ type: "error", offset: this.offset, message, source });
          this.offset += source.length;
        } else if (type === "scalar") {
          this.atNewLine = false;
          this.atScalar = true;
          this.type = "scalar";
        } else {
          this.type = type;
          yield* this.step();
          switch (type) {
            case "newline":
              this.atNewLine = true;
              this.indent = 0;
              if (this.onNewLine)
                this.onNewLine(this.offset + source.length);
              break;
            case "space":
              if (this.atNewLine && source[0] === " ")
                this.indent += source.length;
              break;
            case "explicit-key-ind":
            case "map-value-ind":
            case "seq-item-ind":
              if (this.atNewLine)
                this.indent += source.length;
              break;
            case "doc-mode":
            case "flow-error-end":
              return;
            default:
              this.atNewLine = false;
          }
          this.offset += source.length;
        }
      }
      /** Call at end of input to push out any remaining constructions */
      *end() {
        while (this.stack.length > 0)
          yield* this.pop();
      }
      get sourceToken() {
        const st = {
          type: this.type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
        return st;
      }
      *step() {
        const top = this.peek(1);
        if (this.type === "doc-end" && top?.type !== "doc-end") {
          while (this.stack.length > 0)
            yield* this.pop();
          this.stack.push({
            type: "doc-end",
            offset: this.offset,
            source: this.source
          });
          return;
        }
        if (!top)
          return yield* this.stream();
        switch (top.type) {
          case "document":
            return yield* this.document(top);
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return yield* this.scalar(top);
          case "block-scalar":
            return yield* this.blockScalar(top);
          case "block-map":
            return yield* this.blockMap(top);
          case "block-seq":
            return yield* this.blockSequence(top);
          case "flow-collection":
            return yield* this.flowCollection(top);
          case "doc-end":
            return yield* this.documentEnd(top);
        }
        yield* this.pop();
      }
      peek(n) {
        return this.stack[this.stack.length - n];
      }
      *pop(error) {
        const token2 = error ?? this.stack.pop();
        if (!token2) {
          const message = "Tried to pop an empty stack";
          yield { type: "error", offset: this.offset, source: "", message };
        } else if (this.stack.length === 0) {
          yield token2;
        } else {
          const top = this.peek(1);
          if (token2.type === "block-scalar") {
            token2.indent = "indent" in top ? top.indent : 0;
          } else if (token2.type === "flow-collection" && top.type === "document") {
            token2.indent = 0;
          }
          if (token2.type === "flow-collection")
            fixFlowSeqItems(token2);
          switch (top.type) {
            case "document":
              top.value = token2;
              break;
            case "block-scalar":
              top.props.push(token2);
              break;
            case "block-map": {
              const it = top.items[top.items.length - 1];
              if (it.value) {
                top.items.push({ start: [], key: token2, sep: [] });
                this.onKeyLine = true;
                return;
              } else if (it.sep) {
                it.value = token2;
              } else {
                Object.assign(it, { key: token2, sep: [] });
                this.onKeyLine = !it.explicitKey;
                return;
              }
              break;
            }
            case "block-seq": {
              const it = top.items[top.items.length - 1];
              if (it.value)
                top.items.push({ start: [], value: token2 });
              else
                it.value = token2;
              break;
            }
            case "flow-collection": {
              const it = top.items[top.items.length - 1];
              if (!it || it.value)
                top.items.push({ start: [], key: token2, sep: [] });
              else if (it.sep)
                it.value = token2;
              else
                Object.assign(it, { key: token2, sep: [] });
              return;
            }
            /* istanbul ignore next should not happen */
            default:
              yield* this.pop();
              yield* this.pop(token2);
          }
          if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token2.type === "block-map" || token2.type === "block-seq")) {
            const last = token2.items[token2.items.length - 1];
            if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token2.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token2.indent))) {
              if (top.type === "document")
                top.end = last.start;
              else
                top.items.push({ start: last.start });
              token2.items.splice(-1, 1);
            }
          }
        }
      }
      *stream() {
        switch (this.type) {
          case "directive-line":
            yield { type: "directive", offset: this.offset, source: this.source };
            return;
          case "byte-order-mark":
          case "space":
          case "comment":
          case "newline":
            yield this.sourceToken;
            return;
          case "doc-mode":
          case "doc-start": {
            const doc = {
              type: "document",
              offset: this.offset,
              start: []
            };
            if (this.type === "doc-start")
              doc.start.push(this.sourceToken);
            this.stack.push(doc);
            return;
          }
        }
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML stream`,
          source: this.source
        };
      }
      *document(doc) {
        if (doc.value)
          return yield* this.lineEnd(doc);
        switch (this.type) {
          case "doc-start": {
            if (findNonEmptyIndex(doc.start) !== -1) {
              yield* this.pop();
              yield* this.step();
            } else
              doc.start.push(this.sourceToken);
            return;
          }
          case "anchor":
          case "tag":
          case "space":
          case "comment":
          case "newline":
            doc.start.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(doc);
        if (bv)
          this.stack.push(bv);
        else {
          yield {
            type: "error",
            offset: this.offset,
            message: `Unexpected ${this.type} token in YAML document`,
            source: this.source
          };
        }
      }
      *scalar(scalar) {
        if (this.type === "map-value-ind") {
          const prev = getPrevProps(this.peek(2));
          const start = getFirstKeyStartProps(prev);
          let sep2;
          if (scalar.end) {
            sep2 = scalar.end;
            sep2.push(this.sourceToken);
            delete scalar.end;
          } else
            sep2 = [this.sourceToken];
          const map = {
            type: "block-map",
            offset: scalar.offset,
            indent: scalar.indent,
            items: [{ start, key: scalar, sep: sep2 }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map;
        } else
          yield* this.lineEnd(scalar);
      }
      *blockScalar(scalar) {
        switch (this.type) {
          case "space":
          case "comment":
          case "newline":
            scalar.props.push(this.sourceToken);
            return;
          case "scalar":
            scalar.source = this.source;
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine) {
              let nl = this.source.indexOf("\n") + 1;
              while (nl !== 0) {
                this.onNewLine(this.offset + nl);
                nl = this.source.indexOf("\n", nl) + 1;
              }
            }
            yield* this.pop();
            break;
          /* istanbul ignore next should not happen */
          default:
            yield* this.pop();
            yield* this.step();
        }
      }
      *blockMap(map) {
        const it = map.items[map.items.length - 1];
        switch (this.type) {
          case "newline":
            this.onKeyLine = false;
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "space":
          case "comment":
            if (it.value) {
              map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              if (this.atIndentedComment(it.start, map.indent)) {
                const prev = map.items[map.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  map.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
        }
        if (this.indent >= map.indent) {
          const atMapIndent = !this.onKeyLine && this.indent === map.indent;
          const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
          let start = [];
          if (atNextItem && it.sep && !it.value) {
            const nl = [];
            for (let i = 0; i < it.sep.length; ++i) {
              const st = it.sep[i];
              switch (st.type) {
                case "newline":
                  nl.push(i);
                  break;
                case "space":
                  break;
                case "comment":
                  if (st.indent > map.indent)
                    nl.length = 0;
                  break;
                default:
                  nl.length = 0;
              }
            }
            if (nl.length >= 2)
              start = it.sep.splice(nl[1]);
          }
          switch (this.type) {
            case "anchor":
            case "tag":
              if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start });
                this.onKeyLine = true;
              } else if (it.sep) {
                it.sep.push(this.sourceToken);
              } else {
                it.start.push(this.sourceToken);
              }
              return;
            case "explicit-key-ind":
              if (!it.sep && !it.explicitKey) {
                it.start.push(this.sourceToken);
                it.explicitKey = true;
              } else if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start, explicitKey: true });
              } else {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [this.sourceToken], explicitKey: true }]
                });
              }
              this.onKeyLine = true;
              return;
            case "map-value-ind":
              if (it.explicitKey) {
                if (!it.sep) {
                  if (includesToken(it.start, "newline")) {
                    Object.assign(it, { key: null, sep: [this.sourceToken] });
                  } else {
                    const start2 = getFirstKeyStartProps(it.start);
                    this.stack.push({
                      type: "block-map",
                      offset: this.offset,
                      indent: this.indent,
                      items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                    });
                  }
                } else if (it.value) {
                  map.items.push({ start: [], key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start, key: null, sep: [this.sourceToken] }]
                  });
                } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                  const start2 = getFirstKeyStartProps(it.start);
                  const key = it.key;
                  const sep2 = it.sep;
                  sep2.push(this.sourceToken);
                  delete it.key;
                  delete it.sep;
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key, sep: sep2 }]
                  });
                } else if (start.length > 0) {
                  it.sep = it.sep.concat(start, this.sourceToken);
                } else {
                  it.sep.push(this.sourceToken);
                }
              } else {
                if (!it.sep) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else if (it.value || atNextItem) {
                  map.items.push({ start, key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: [], key: null, sep: [this.sourceToken] }]
                  });
                } else {
                  it.sep.push(this.sourceToken);
                }
              }
              this.onKeyLine = true;
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs = this.flowScalar(this.type);
              if (atNextItem || it.value) {
                map.items.push({ start, key: fs, sep: [] });
                this.onKeyLine = true;
              } else if (it.sep) {
                this.stack.push(fs);
              } else {
                Object.assign(it, { key: fs, sep: [] });
                this.onKeyLine = true;
              }
              return;
            }
            default: {
              const bv = this.startBlockValue(map);
              if (bv) {
                if (bv.type === "block-seq") {
                  if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                    yield* this.pop({
                      type: "error",
                      offset: this.offset,
                      message: "Unexpected block-seq-ind on same line with key",
                      source: this.source
                    });
                    return;
                  }
                } else if (atMapIndent) {
                  map.items.push({ start });
                }
                this.stack.push(bv);
                return;
              }
            }
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *blockSequence(seq) {
        const it = seq.items[seq.items.length - 1];
        switch (this.type) {
          case "newline":
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                seq.items.push({ start: [this.sourceToken] });
            } else
              it.start.push(this.sourceToken);
            return;
          case "space":
          case "comment":
            if (it.value)
              seq.items.push({ start: [this.sourceToken] });
            else {
              if (this.atIndentedComment(it.start, seq.indent)) {
                const prev = seq.items[seq.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  seq.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
          case "anchor":
          case "tag":
            if (it.value || this.indent <= seq.indent)
              break;
            it.start.push(this.sourceToken);
            return;
          case "seq-item-ind":
            if (this.indent !== seq.indent)
              break;
            if (it.value || includesToken(it.start, "seq-item-ind"))
              seq.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
        }
        if (this.indent > seq.indent) {
          const bv = this.startBlockValue(seq);
          if (bv) {
            this.stack.push(bv);
            return;
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *flowCollection(fc) {
        const it = fc.items[fc.items.length - 1];
        if (this.type === "flow-error-end") {
          let top;
          do {
            yield* this.pop();
            top = this.peek(1);
          } while (top?.type === "flow-collection");
        } else if (fc.end.length === 0) {
          switch (this.type) {
            case "comma":
            case "explicit-key-ind":
              if (!it || it.sep)
                fc.items.push({ start: [this.sourceToken] });
              else
                it.start.push(this.sourceToken);
              return;
            case "map-value-ind":
              if (!it || it.value)
                fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              return;
            case "space":
            case "comment":
            case "newline":
            case "anchor":
            case "tag":
              if (!it || it.value)
                fc.items.push({ start: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                it.start.push(this.sourceToken);
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs = this.flowScalar(this.type);
              if (!it || it.value)
                fc.items.push({ start: [], key: fs, sep: [] });
              else if (it.sep)
                this.stack.push(fs);
              else
                Object.assign(it, { key: fs, sep: [] });
              return;
            }
            case "flow-map-end":
            case "flow-seq-end":
              fc.end.push(this.sourceToken);
              return;
          }
          const bv = this.startBlockValue(fc);
          if (bv)
            this.stack.push(bv);
          else {
            yield* this.pop();
            yield* this.step();
          }
        } else {
          const parent = this.peek(2);
          if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
            yield* this.pop();
            yield* this.step();
          } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            fixFlowSeqItems(fc);
            const sep2 = fc.end.splice(1, fc.end.length);
            sep2.push(this.sourceToken);
            const map = {
              type: "block-map",
              offset: fc.offset,
              indent: fc.indent,
              items: [{ start, key: fc, sep: sep2 }]
            };
            this.onKeyLine = true;
            this.stack[this.stack.length - 1] = map;
          } else {
            yield* this.lineEnd(fc);
          }
        }
      }
      flowScalar(type) {
        if (this.onNewLine) {
          let nl = this.source.indexOf("\n") + 1;
          while (nl !== 0) {
            this.onNewLine(this.offset + nl);
            nl = this.source.indexOf("\n", nl) + 1;
          }
        }
        return {
          type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
      }
      startBlockValue(parent) {
        switch (this.type) {
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return this.flowScalar(this.type);
          case "block-scalar-header":
            return {
              type: "block-scalar",
              offset: this.offset,
              indent: this.indent,
              props: [this.sourceToken],
              source: ""
            };
          case "flow-map-start":
          case "flow-seq-start":
            return {
              type: "flow-collection",
              offset: this.offset,
              indent: this.indent,
              start: this.sourceToken,
              items: [],
              end: []
            };
          case "seq-item-ind":
            return {
              type: "block-seq",
              offset: this.offset,
              indent: this.indent,
              items: [{ start: [this.sourceToken] }]
            };
          case "explicit-key-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            start.push(this.sourceToken);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, explicitKey: true }]
            };
          }
          case "map-value-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, key: null, sep: [this.sourceToken] }]
            };
          }
        }
        return null;
      }
      atIndentedComment(start, indent) {
        if (this.type !== "comment")
          return false;
        if (this.indent <= indent)
          return false;
        return start.every((st) => st.type === "newline" || st.type === "space");
      }
      *documentEnd(docEnd) {
        if (this.type !== "doc-mode") {
          if (docEnd.end)
            docEnd.end.push(this.sourceToken);
          else
            docEnd.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
        }
      }
      *lineEnd(token2) {
        switch (this.type) {
          case "comma":
          case "doc-start":
          case "doc-end":
          case "flow-seq-end":
          case "flow-map-end":
          case "map-value-ind":
            yield* this.pop();
            yield* this.step();
            break;
          case "newline":
            this.onKeyLine = false;
          // fallthrough
          case "space":
          case "comment":
          default:
            if (token2.end)
              token2.end.push(this.sourceToken);
            else
              token2.end = [this.sourceToken];
            if (this.type === "newline")
              yield* this.pop();
        }
      }
    };
    exports.Parser = Parser2;
  }
});

// ../../node_modules/yaml/dist/public-api.js
var require_public_api = __commonJS({
  "../../node_modules/yaml/dist/public-api.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var errors = require_errors();
    var log = require_log();
    var identity = require_identity();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    function parseOptions(options) {
      const prettyErrors = options.prettyErrors !== false;
      const lineCounter$1 = options.lineCounter || prettyErrors && new lineCounter.LineCounter() || null;
      return { lineCounter: lineCounter$1, prettyErrors };
    }
    function parseAllDocuments(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      const docs = Array.from(composer$1.compose(parser$1.parse(source)));
      if (prettyErrors && lineCounter2)
        for (const doc of docs) {
          doc.errors.forEach(errors.prettifyError(source, lineCounter2));
          doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
        }
      if (docs.length > 0)
        return docs;
      return Object.assign([], { empty: true }, composer$1.streamInfo());
    }
    function parseDocument2(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      let doc = null;
      for (const _doc of composer$1.compose(parser$1.parse(source), true, source.length)) {
        if (!doc)
          doc = _doc;
        else if (doc.options.logLevel !== "silent") {
          doc.errors.push(new errors.YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
          break;
        }
      }
      if (prettyErrors && lineCounter2) {
        doc.errors.forEach(errors.prettifyError(source, lineCounter2));
        doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
      }
      return doc;
    }
    function parse(src, reviver, options) {
      let _reviver = void 0;
      if (typeof reviver === "function") {
        _reviver = reviver;
      } else if (options === void 0 && reviver && typeof reviver === "object") {
        options = reviver;
      }
      const doc = parseDocument2(src, options);
      if (!doc)
        return null;
      doc.warnings.forEach((warning) => log.warn(doc.options.logLevel, warning));
      if (doc.errors.length > 0) {
        if (doc.options.logLevel !== "silent")
          throw doc.errors[0];
        else
          doc.errors = [];
      }
      return doc.toJS(Object.assign({ reviver: _reviver }, options));
    }
    function stringify(value, replacer, options) {
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
      }
      if (typeof options === "string")
        options = options.length;
      if (typeof options === "number") {
        const indent = Math.round(options);
        options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
      }
      if (value === void 0) {
        const { keepUndefined } = options ?? replacer ?? {};
        if (!keepUndefined)
          return void 0;
      }
      if (identity.isDocument(value) && !_replacer)
        return value.toString(options);
      return new Document.Document(value, _replacer, options).toString(options);
    }
    exports.parse = parse;
    exports.parseAllDocuments = parseAllDocuments;
    exports.parseDocument = parseDocument2;
    exports.stringify = stringify;
  }
});

// ../../node_modules/yaml/dist/index.js
var require_dist = __commonJS({
  "../../node_modules/yaml/dist/index.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var Schema = require_Schema();
    var errors = require_errors();
    var Alias = require_Alias();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var cst = require_cst();
    var lexer = require_lexer();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    var publicApi = require_public_api();
    var visit = require_visit();
    exports.Composer = composer.Composer;
    exports.Document = Document.Document;
    exports.Schema = Schema.Schema;
    exports.YAMLError = errors.YAMLError;
    exports.YAMLParseError = errors.YAMLParseError;
    exports.YAMLWarning = errors.YAMLWarning;
    exports.Alias = Alias.Alias;
    exports.isAlias = identity.isAlias;
    exports.isCollection = identity.isCollection;
    exports.isDocument = identity.isDocument;
    exports.isMap = identity.isMap;
    exports.isNode = identity.isNode;
    exports.isPair = identity.isPair;
    exports.isScalar = identity.isScalar;
    exports.isSeq = identity.isSeq;
    exports.Pair = Pair.Pair;
    exports.Scalar = Scalar.Scalar;
    exports.YAMLMap = YAMLMap.YAMLMap;
    exports.YAMLSeq = YAMLSeq.YAMLSeq;
    exports.CST = cst;
    exports.Lexer = lexer.Lexer;
    exports.LineCounter = lineCounter.LineCounter;
    exports.Parser = parser.Parser;
    exports.parse = publicApi.parse;
    exports.parseAllDocuments = publicApi.parseAllDocuments;
    exports.parseDocument = publicApi.parseDocument;
    exports.stringify = publicApi.stringify;
    exports.visit = visit.visit;
    exports.visitAsync = visit.visitAsync;
  }
});

// ../wizard/src/compile.ts
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync as readFileSync2, readdirSync, statSync as statSync2, writeFileSync } from "node:fs";
import { basename, dirname, resolve as resolve2 } from "node:path";
import { fileURLToPath } from "node:url";

// ../engine/src/index.ts
var src_exports = {};
__export(src_exports, {
  BUILTIN_NAMES: () => BUILTIN_NAMES,
  DMN16: () => DMN16,
  ENGINE_VERSION: () => ENGINE_VERSION,
  FeelDTDuration: () => FeelDTDuration,
  FeelDate: () => FeelDate,
  FeelDateTime: () => FeelDateTime,
  FeelFunction: () => FeelFunction,
  FeelRange: () => FeelRange,
  FeelTime: () => FeelTime,
  FeelYMDuration: () => FeelYMDuration,
  analyzeTable: () => analyzeTable,
  boxedParts: () => boxedParts,
  checkFeel: () => checkFeel,
  createEngine: () => createEngine,
  createModel: () => createModel,
  evaluateFeel: () => evaluateFeel,
  evaluateUnaryTests: () => evaluateUnaryTests,
  expressionElement: () => expressionElement,
  feelEquals: () => feelEquals,
  feelTypes: () => feelTypes,
  fieldsOfType: () => fieldsOfType,
  formatValue: () => formatValue,
  fromJson: () => fromJson,
  listImports: () => listImports,
  modelNames: () => modelNames,
  modelTypes: () => modelTypes,
  parseDmn: () => parseDmn,
  renameFieldInFeel: () => renameFieldInFeel,
  renameInFeel: () => renameInFeel,
  resolveImports: () => resolveImports,
  resolveImportsAsync: () => resolveImportsAsync,
  serializeDmn: () => serializeDmn,
  serializeDmnInPlace: () => serializeDmnInPlace,
  toJson: () => toJson,
  typeOf: () => typeOf,
  typeText: () => typeText,
  typeWarnings: () => typeWarnings,
  unknownNamesInFeel: () => unknownNamesInFeel,
  validateModel: () => validateModel
});

// ../engine/src/model.ts
function boxedParts(x) {
  switch (x.kind) {
    case "conditional":
      return [
        { name: "if", part: x.if },
        { name: "then", part: x.then },
        { name: "else", part: x.else }
      ];
    case "filter":
      return [
        { name: "in", part: x.in },
        { name: "match", part: x.match }
      ];
    case "for":
    case "some":
    case "every":
      return [
        { name: "in", part: x.in },
        { name: "body", part: x.body }
      ];
    default:
      return [];
  }
}

// ../engine/src/xml.ts
var XmlError = class extends Error {
  constructor(message, offset, line, column) {
    super(`${message} (line ${line}, column ${column})`);
    this.offset = offset;
    this.line = line;
    this.column = column;
    this.name = "XmlError";
  }
};
function isElement(n) {
  return n.name !== void 0;
}
function isText(n) {
  return n.text !== void 0;
}
var ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
function decodeEntities(s) {
  if (s.indexOf("&") < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (m, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[body] ?? m;
  });
}
function escapeText(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttribute(s) {
  return escapeText(s).replace(/"/g, "&quot;").replace(/\n/g, "&#10;").replace(/\r/g, "&#13;").replace(/\t/g, "&#9;");
}
function lineFeedsOnly(input) {
  return input.indexOf("\r") < 0 ? input : input.replace(/\r\n?/g, "\n");
}
function parseXml(input, spans) {
  const source = lineFeedsOnly(input);
  let pos = 0;
  const len = source.length;
  const fail = (message, at = pos) => {
    let line = 1;
    let col = 1;
    for (let i = 0; i < at && i < len; i++) {
      if (source.charCodeAt(i) === 10) {
        line++;
        col = 1;
      } else col++;
    }
    throw new XmlError(message, at, line, col);
  };
  const isNameChar = (c) => c >= 97 && c <= 122 || c >= 65 && c <= 90 || c >= 48 && c <= 57 || c === 95 || c === 58 || c === 45 || c === 46 || c > 127;
  const skipSpace = () => {
    while (pos < len) {
      const c = source.charCodeAt(pos);
      if (c === 32 || c === 9 || c === 10 || c === 13) pos++;
      else break;
    }
  };
  const readName = () => {
    const start = pos;
    while (pos < len && isNameChar(source.charCodeAt(pos))) pos++;
    if (pos === start) fail("An XML name is expected here");
    return source.slice(start, pos);
  };
  const skipMisc = () => {
    for (; ; ) {
      skipSpace();
      if (source.startsWith("<?", pos)) {
        const end = source.indexOf("?>", pos);
        if (end < 0) fail("The processing instruction is not closed");
        pos = end + 2;
      } else if (source.startsWith("<!--", pos)) {
        const end = source.indexOf("-->", pos);
        if (end < 0) fail("The comment is not closed");
        pos = end + 3;
      } else if (source.startsWith("<!DOCTYPE", pos)) {
        const end = source.indexOf(">", pos);
        if (end < 0) fail("The DOCTYPE is not closed");
        pos = end + 1;
      } else break;
    }
  };
  const parseElement = () => {
    const open = pos;
    pos++;
    const name = readName();
    const attributes = {};
    const places = {};
    const done = (element, openEnd2, closeStart, selfClosing) => {
      spans?.set(element, { start: open, openEnd: openEnd2, closeStart, end: pos, selfClosing, attributes: places });
      return element;
    };
    for (; ; ) {
      const from = pos;
      skipSpace();
      if (pos >= len) fail(`The tag <${name}> is not closed`, open);
      const c = source[pos];
      if (c === "/") {
        if (source[pos + 1] !== ">") fail("'>' is expected after '/'");
        pos += 2;
        return done({ name, attributes, children: [] }, pos, pos, true);
      }
      if (c === ">") {
        pos++;
        break;
      }
      const attr = readName();
      skipSpace();
      if (source[pos] !== "=") fail(`'=' is expected after the attribute name "${attr}"`);
      pos++;
      skipSpace();
      const q = source[pos];
      if (q !== '"' && q !== "'") fail(`The value of attribute "${attr}" must be in quotes`);
      const end = source.indexOf(q, pos + 1);
      if (end < 0) fail(`The value of attribute "${attr}" is not closed`);
      attributes[attr] = decodeEntities(source.slice(pos + 1, end));
      places[attr] = { from, valueStart: pos + 1, valueEnd: end, quote: q };
      pos = end + 1;
    }
    const openEnd = pos;
    const children = [];
    for (; ; ) {
      if (pos >= len) fail(`The element <${name}> is not closed`, open);
      const lt = source.indexOf("<", pos);
      if (lt < 0) fail(`The element <${name}> is not closed`, open);
      if (lt > pos) children.push({ text: decodeEntities(source.slice(pos, lt)) });
      pos = lt;
      if (source.startsWith("</", pos)) {
        const closeStart = pos;
        pos += 2;
        const closeName = readName();
        if (closeName !== name) fail(`The closing tag </${closeName}> does not match <${name}>`);
        skipSpace();
        if (source[pos] !== ">") fail("'>' is expected");
        pos++;
        return done({ name, attributes, children }, openEnd, closeStart, false);
      }
      if (source.startsWith("<!--", pos)) {
        const end = source.indexOf("-->", pos);
        if (end < 0) fail("The comment is not closed");
        children.push({ comment: source.slice(pos + 4, end) });
        pos = end + 3;
      } else if (source.startsWith("<![CDATA[", pos)) {
        const end = source.indexOf("]]>", pos);
        if (end < 0) fail("The CDATA section is not closed");
        children.push({ text: source.slice(pos + 9, end), cdata: true });
        pos = end + 3;
      } else if (source.startsWith("<?", pos)) {
        const end = source.indexOf("?>", pos);
        if (end < 0) fail("The processing instruction is not closed");
        pos = end + 2;
      } else {
        children.push(parseElement());
      }
    }
  };
  if (source.charCodeAt(0) === 65279) pos = 1;
  skipMisc();
  if (source[pos] !== "<") fail("The file does not start with an XML element");
  const root = parseElement();
  skipMisc();
  if (pos < len) fail("There is text after the end of the root element");
  return root;
}
function writeXml(root, options = {}) {
  const indent = options.indent ?? "  ";
  const prefix = options.prefix ?? "";
  const out = [];
  if (options.declaration !== false) out.push('<?xml version="1.0" encoding="UTF-8"?>\n');
  const writeEl = (el2, depth, pretty) => {
    const pad = pretty ? prefix + indent.repeat(depth) : "";
    let tag = `${pad}<${el2.name}`;
    for (const key of Object.keys(el2.attributes)) tag += ` ${key}="${escapeAttribute(el2.attributes[key])}"`;
    const kids = el2.children.filter((c) => !(isText(c) && !c.cdata && c.text.trim() === "" && hasElementSibling(el2)));
    if (kids.length === 0) {
      out.push(tag + "/>" + (pretty ? "\n" : ""));
      return;
    }
    const hasText = kids.some((c) => isText(c));
    if (hasText) {
      out.push(tag + ">");
      for (const c of kids) {
        if (isElement(c)) writeEl(c, 0, false);
        else if (isText(c)) out.push(c.cdata ? `<![CDATA[${c.text}]]>` : escapeText(c.text));
        else out.push(`<!--${c.comment}-->`);
      }
      out.push(`</${el2.name}>` + (pretty ? "\n" : ""));
      return;
    }
    out.push(tag + ">" + (pretty ? "\n" : ""));
    for (const c of kids) {
      if (isElement(c)) writeEl(c, depth + 1, pretty);
      else if (!isText(c)) out.push(`${pretty ? prefix + indent.repeat(depth + 1) : ""}<!--${c.comment}-->${pretty ? "\n" : ""}`);
    }
    out.push(`${pad}</${el2.name}>` + (pretty ? "\n" : ""));
  };
  writeEl(root, 0, true);
  return out.join("");
}
function hasElementSibling(el2) {
  return el2.children.some((c) => isElement(c));
}
function localName(name) {
  const i = name.indexOf(":");
  return i < 0 ? name : name.slice(i + 1);
}
function prefixOf(name) {
  const i = name.indexOf(":");
  return i < 0 ? "" : name.slice(0, i);
}
function textOf(el2) {
  let s = "";
  for (const c of el2.children) if (isText(c)) s += c.text;
  return s;
}
function childElements(el2) {
  return el2.children.filter(isElement);
}
function el(name, attributes = {}, children = []) {
  const attrs = {};
  for (const k of Object.keys(attributes)) {
    const v = attributes[k];
    if (v !== void 0) attrs[k] = v;
  }
  return { name, attributes: attrs, children: children.filter((c) => c !== void 0) };
}
function textEl(name, text, attributes = {}) {
  return el(name, attributes, text === "" ? [] : [{ text }]);
}

// ../engine/src/dmn-read.ts
var DMN_VERSIONS = {
  "20151101": "1.1",
  "20180521": "1.2",
  "20191111": "1.3",
  "20211108": "1.4",
  "20230324": "1.5",
  "20240513": "1.6"
};
function classifyNamespace(uri) {
  if (/\/spec\/DMN\/\d{8}\/(MODEL\/?|dmn\.xsd)$/.test(uri)) return "model";
  if (/\/spec\/DMN\/\d{8}\/DMNDI\/?$/.test(uri)) return "dmndi";
  if (/\/spec\/DMN\/\d{8}\/DC\/?$/.test(uri)) return "dc";
  if (/\/spec\/DMN\/\d{8}\/DI\/?$/.test(uri)) return "di";
  if (/\/spec\/DMN\/\d{8}\/FEEL\/?$/.test(uri) || /\/spec\/FEEL\/\d{8}\/?$/.test(uri)) return "feel";
  return "other";
}
var EXPRESSION_NAMES = /* @__PURE__ */ new Set([
  "literalExpression",
  "decisionTable",
  "functionDefinition",
  "context",
  "invocation",
  "list",
  "relation",
  "conditional",
  "for",
  "every",
  "some",
  "filter"
]);
var HIT_POLICIES = ["UNIQUE", "FIRST", "PRIORITY", "ANY", "COLLECT", "RULE ORDER", "OUTPUT ORDER"];
var Reader = class {
  constructor() {
    this.issues = [];
    /** Resolved namespace kind and prefix scope of every element. */
    this.kind = /* @__PURE__ */ new WeakMap();
    this.scope = /* @__PURE__ */ new WeakMap();
    this.namespaces = {};
    this.modelNamespace = "";
    this.idCounter = 0;
  }
  resolve(root) {
    const visit = (e, parentScope) => {
      let scope = parentScope;
      for (const key of Object.keys(e.attributes)) {
        if (key === "xmlns" || key.startsWith("xmlns:")) {
          if (scope === parentScope) scope = { ...parentScope };
          const prefix = key === "xmlns" ? "" : key.slice(6);
          const uri2 = e.attributes[key];
          scope[prefix] = uri2;
          if (prefix !== "" && classifyNamespace(uri2) === "other" && !(prefix in this.namespaces)) this.namespaces[prefix] = uri2;
        }
      }
      this.scope.set(e, scope);
      const uri = scope[prefixOf(e.name)];
      this.kind.set(e, uri === void 0 ? prefixOf(e.name) === "" ? "model" : "other" : classifyNamespace(uri));
      for (const c of e.children) if (isElement(c)) visit(c, scope);
    };
    visit(root, {});
  }
  is(e, kind, name) {
    return this.kind.get(e) === kind && localName(e.name) === name;
  }
  /** Child elements in the DMN model namespace with this name. */
  kids(e, name) {
    return childElements(e).filter((c) => this.is(c, "model", name));
  }
  kid(e, name) {
    return childElements(e).find((c) => this.is(c, "model", name));
  }
  text(e, name) {
    const k = this.kid(e, name);
    return k ? textOf(k) : void 0;
  }
  /** The text of the `<text>` child. */
  bodyText(e) {
    if (!e) return "";
    const t = this.kid(e, "text");
    return t ? textOf(t).trim() : "";
  }
  newId(kind) {
    return `_${kind}_${++this.idCounter}`;
  }
  /**
   * Makes a kept raw element self-contained for the 1.6 output: DMN elements lose their prefix
   * (the output uses the default namespace), diagram elements get the standard prefixes.
   */
  raw(e) {
    const kind = this.kind.get(e) ?? "other";
    const local = localName(e.name);
    const name = kind === "model" ? local : kind === "dmndi" || kind === "dc" || kind === "di" ? `${kind}:${local}` : e.name;
    const attributes = {};
    for (const key of Object.keys(e.attributes)) {
      if (key === "xmlns" || key.startsWith("xmlns:")) {
        if (classifyNamespace(e.attributes[key]) !== "other") continue;
        if (key !== "xmlns" && this.namespaces[key.slice(6)] === e.attributes[key]) continue;
      }
      attributes[key] = e.attributes[key];
    }
    const hasElements = e.children.some(isElement);
    const children = e.children.filter((c) => isElement(c) || !hasElements || !("text" in c) || c.cdata || c.text.trim() !== "");
    return { name, attributes, children: children.map((c) => isElement(c) ? this.raw(c) : c) };
  }
  typeRef(e, value) {
    if (value === void 0) return void 0;
    const v = value.trim();
    if (v === "") return void 0;
    const i = v.indexOf(":");
    if (i > 0) {
      const uri = (this.scope.get(e) ?? {})[v.slice(0, i)];
      if (uri !== void 0 && (classifyNamespace(uri) === "feel" || uri === this.modelNamespace)) return v.slice(i + 1);
    }
    return v;
  }
  href(e) {
    const h2 = e?.attributes.href;
    if (h2 === void 0) return void 0;
    if (h2.startsWith("#")) return h2.slice(1);
    const at = h2.indexOf("#");
    return at > 0 && h2.slice(0, at) === this.modelNamespace ? h2.slice(at + 1) : h2;
  }
  /** Reads the fields shared by all named elements. `known` lists attribute and child names that the caller handles. */
  base(e, kindForId, knownAttrs, knownKids) {
    const a = e.attributes;
    const base = { id: a.id ?? this.newId(kindForId), name: a.name ?? "" };
    if (a.label !== void 0) base.label = a.label;
    const description = this.text(e, "description");
    if (description !== void 0) base.description = description;
    const ext = this.kid(e, "extensionElements");
    if (ext) base.extensionElements = this.raw(ext);
    const other = {};
    for (const key of Object.keys(a)) {
      if (key === "id" || key === "name" || key === "label" || key === "xmlns" || key.startsWith("xmlns:")) continue;
      if (knownAttrs.includes(key)) continue;
      other[key] = a[key];
    }
    if (Object.keys(other).length) base.otherAttributes = other;
    const extra = [];
    for (const c of childElements(e)) {
      const local = localName(c.name);
      if (this.kind.get(c) === "model" && (local === "description" || local === "extensionElements" || knownKids.includes(local))) continue;
      extra.push(this.raw(c));
    }
    if (extra.length) base.extra = extra;
    return base;
  }
  informationItem(e, fallbackName) {
    if (!e) return { name: fallbackName };
    const item = { name: e.attributes.name ?? fallbackName };
    if (e.attributes.id !== void 0) item.id = e.attributes.id;
    const typeRef = this.typeRef(e, e.attributes.typeRef);
    if (typeRef !== void 0) item.typeRef = typeRef;
    const d = this.text(e, "description");
    if (d !== void 0) item.description = d;
    return item;
  }
  unaryTests(e) {
    if (!e) return void 0;
    const u = { text: this.bodyText(e) };
    if (e.attributes.id !== void 0) u.id = e.attributes.id;
    return u;
  }
  expressionBase(e) {
    const b = {};
    if (e.attributes.id !== void 0) b.id = e.attributes.id;
    const typeRef = this.typeRef(e, e.attributes.typeRef);
    if (typeRef !== void 0) b.typeRef = typeRef;
    if (e.attributes.label !== void 0) b.label = e.attributes.label;
    const d = this.text(e, "description");
    if (d !== void 0) b.description = d;
    const ext = this.kid(e, "extensionElements");
    if (ext) b.extensionElements = this.raw(ext);
    const other = {};
    for (const key of Object.keys(e.attributes)) if (key.includes(":") && !key.startsWith("xmlns:")) other[key] = e.attributes[key];
    if (Object.keys(other).length) b.otherAttributes = other;
    return b;
  }
  findExpression(e) {
    const x = childElements(e).find((c) => this.kind.get(c) === "model" && EXPRESSION_NAMES.has(localName(c.name)));
    return x ? this.expression(x) : void 0;
  }
  literal(e) {
    const lit = { ...this.expressionBase(e), kind: "literal", text: this.bodyText(e) };
    if (e.attributes.expressionLanguage !== void 0) lit.expressionLanguage = e.attributes.expressionLanguage;
    return lit;
  }
  cell(e) {
    const c = { text: this.bodyText(e) };
    if (e.attributes.id !== void 0) c.id = e.attributes.id;
    const d = this.text(e, "description");
    if (d !== void 0) c.description = d;
    return c;
  }
  expression(e) {
    const local = localName(e.name);
    switch (local) {
      case "literalExpression":
        return this.literal(e);
      case "decisionTable":
        return this.decisionTable(e);
      case "functionDefinition":
        return this.functionDefinition(e);
      case "context":
        return {
          ...this.expressionBase(e),
          kind: "context",
          entries: this.kids(e, "contextEntry").map((entry) => {
            const v = this.kid(entry, "variable");
            const out = {};
            if (entry.attributes.id !== void 0) out.id = entry.attributes.id;
            if (v) out.variable = this.informationItem(v, "");
            const x = this.findExpression(entry);
            if (x) out.expression = x;
            return out;
          })
        };
      case "invocation": {
        const callee = this.findExpression(e);
        return {
          ...this.expressionBase(e),
          kind: "invocation",
          ...callee ? { callee } : {},
          bindings: this.kids(e, "binding").map((b) => {
            const x = this.findExpression(b);
            return { parameter: this.informationItem(this.kid(b, "parameter"), ""), ...x ? { expression: x } : {} };
          })
        };
      }
      case "list":
        return {
          ...this.expressionBase(e),
          kind: "list",
          items: childElements(e).filter((c) => this.kind.get(c) === "model" && EXPRESSION_NAMES.has(localName(c.name))).map((c) => this.expression(c))
        };
      case "relation":
        return {
          ...this.expressionBase(e),
          kind: "relation",
          columns: this.kids(e, "column").map((c) => this.informationItem(c, "")),
          rows: this.kids(e, "row").map((r) => ({
            ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
            cells: childElements(r).filter((c) => this.kind.get(c) === "model" && EXPRESSION_NAMES.has(localName(c.name))).map((c) => this.expression(c))
          }))
        };
      case "conditional":
      case "filter":
      case "for":
      case "some":
      case "every":
        return this.boxed(e, local) ?? { ...this.expressionBase(e), kind: "unsupported", elementName: local, xml: this.raw(e) };
      default:
        return { ...this.expressionBase(e), kind: "unsupported", elementName: local, xml: this.raw(e) };
    }
  }
  /**
   * Reads a boxed conditional, filter or loop. The shape must be the shape of the standard and no more: each box
   * at most one time, in a box at most one expression, no attribute that is not known. Else the result is
   * undefined, and the expression is kept as raw XML, so that nothing of the file is lost.
   */
  boxed(e, local) {
    const body = local === "for" ? "return" : "satisfies";
    const names = local === "conditional" ? ["if", "then", "else"] : local === "filter" ? ["in", "match"] : ["in", body];
    const loop = local !== "conditional" && local !== "filter";
    for (const key of Object.keys(e.attributes)) {
      if (key.includes(":") || key === "xmlns") continue;
      if (!["id", "typeRef", "label"].includes(key) && !(loop && key === "iteratorVariable")) return void 0;
    }
    const parts2 = /* @__PURE__ */ new Map();
    for (const c of childElements(e)) {
      const name = localName(c.name);
      if (this.kind.get(c) !== "model") return void 0;
      if (name === "description" || name === "extensionElements") continue;
      if (!names.includes(name) || parts2.has(name)) return void 0;
      const part2 = {};
      for (const key of Object.keys(c.attributes)) {
        if (key === "id") part2.id = c.attributes.id;
        else if (key === "typeRef" && name === "in") {
          const t = this.typeRef(c, c.attributes.typeRef);
          if (t !== void 0) part2.typeRef = t;
        } else return void 0;
      }
      const inner = childElements(c);
      if (inner.length > 1) return void 0;
      if (inner.length) {
        if (this.kind.get(inner[0]) !== "model" || !EXPRESSION_NAMES.has(localName(inner[0].name))) return void 0;
        part2.expression = this.expression(inner[0]);
      }
      if (c.children.some((n) => isText(n) && n.text.trim() !== "")) return void 0;
      parts2.set(name, part2);
    }
    const part = (name) => parts2.get(name) ?? {};
    const base = this.expressionBase(e);
    if (local === "conditional") return { ...base, kind: "conditional", if: part("if"), then: part("then"), else: part("else") };
    if (local === "filter") return { ...base, kind: "filter", in: part("in"), match: part("match") };
    return { ...base, kind: local, variable: e.attributes.iteratorVariable ?? "", in: part("in"), body: part(body) };
  }
  functionDefinition(e) {
    const f = {
      ...this.expressionBase(e),
      kind: "function",
      parameters: this.kids(e, "formalParameter").map((p) => this.informationItem(p, ""))
    };
    if (e.attributes.kind !== void 0) f.functionKind = e.attributes.kind;
    const body = this.findExpression(e);
    if (body) f.body = body;
    return f;
  }
  decisionTable(e) {
    const a = e.attributes;
    let hitPolicy = (a.hitPolicy ?? "UNIQUE").toUpperCase().replace(/_/g, " ");
    if (!HIT_POLICIES.includes(hitPolicy)) {
      this.issues.push({ severity: "warning", code: "DMN_HIT_POLICY", message: `The hit policy "${a.hitPolicy}" is not known. UNIQUE is used.` });
      hitPolicy = "UNIQUE";
    }
    const table = {
      ...this.expressionBase(e),
      kind: "decisionTable",
      hitPolicy,
      inputs: this.kids(e, "input").map((i) => {
        const ie = this.kid(i, "inputExpression");
        const expression2 = ie ? this.literal(ie) : { kind: "literal", text: "" };
        const iv = this.unaryTests(this.kid(i, "inputValues"));
        return {
          ...i.attributes.id !== void 0 ? { id: i.attributes.id } : {},
          ...i.attributes.label !== void 0 ? { label: i.attributes.label } : {},
          expression: expression2,
          ...iv ? { inputValues: iv } : {}
        };
      }),
      outputs: this.kids(e, "output").map((o) => {
        const ov = this.unaryTests(this.kid(o, "outputValues"));
        const def = this.kid(o, "defaultOutputEntry");
        const typeRef = this.typeRef(o, o.attributes.typeRef);
        return {
          ...o.attributes.id !== void 0 ? { id: o.attributes.id } : {},
          ...o.attributes.name !== void 0 ? { name: o.attributes.name } : {},
          ...o.attributes.label !== void 0 ? { label: o.attributes.label } : {},
          ...typeRef !== void 0 ? { typeRef } : {},
          ...ov ? { outputValues: ov } : {},
          ...def ? { defaultOutputEntry: this.literal(def) } : {}
        };
      }),
      annotations: this.kids(e, "annotation").map((n) => ({ name: n.attributes.name ?? "" })),
      rules: this.kids(e, "rule").map((r) => {
        const d = this.text(r, "description");
        return {
          ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
          ...d !== void 0 ? { description: d } : {},
          inputEntries: this.kids(r, "inputEntry").map((c) => this.cell(c)),
          outputEntries: this.kids(r, "outputEntry").map((c) => this.cell(c)),
          annotationEntries: this.kids(r, "annotationEntry").map((c) => this.bodyText(c))
        };
      })
    };
    if (a.aggregation !== void 0) table.aggregation = a.aggregation.toUpperCase();
    if (a.preferredOrientation !== void 0) table.preferredOrientation = a.preferredOrientation;
    if (a.outputLabel !== void 0) table.outputLabel = a.outputLabel;
    return table;
  }
  authority(e) {
    return this.kids(e, "authorityRequirement").map((r) => {
      const out = {};
      if (r.attributes.id !== void 0) out.id = r.attributes.id;
      const ra = this.href(this.kid(r, "requiredAuthority"));
      const rd = this.href(this.kid(r, "requiredDecision"));
      const ri = this.href(this.kid(r, "requiredInput"));
      if (ra !== void 0) out.requiredAuthority = ra;
      if (rd !== void 0) out.requiredDecision = rd;
      if (ri !== void 0) out.requiredInput = ri;
      return out;
    });
  }
  knowledge(e) {
    return this.kids(e, "knowledgeRequirement").map((r) => ({
      ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
      requiredKnowledge: this.href(this.kid(r, "requiredKnowledge")) ?? ""
    }));
  }
  itemDefinition(e) {
    const base = this.base(e, "type", ["isCollection", "typeLanguage"], ["typeRef", "allowedValues", "typeConstraint", "itemComponent", "functionItem"]);
    const item = {
      ...base,
      isCollection: e.attributes.isCollection === "true",
      components: this.kids(e, "itemComponent").map((c) => this.itemDefinition(c))
    };
    const tr = this.kid(e, "typeRef");
    const typeRef = tr ? this.typeRef(tr, textOf(tr)) : void 0;
    if (typeRef !== void 0) item.typeRef = typeRef;
    const av = this.unaryTests(this.kid(e, "allowedValues"));
    if (av) item.allowedValues = av;
    const tc = this.unaryTests(this.kid(e, "typeConstraint"));
    if (tc) item.typeConstraint = tc;
    const fi = this.kid(e, "functionItem");
    if (fi) item.functionItem = this.raw(fi);
    return item;
  }
  drgElement(e) {
    const local = localName(e.name);
    switch (local) {
      case "inputData": {
        const base = this.base(e, "input", [], ["variable"]);
        return { ...base, kind: "inputData", variable: this.informationItem(this.kid(e, "variable"), base.name) };
      }
      case "decision": {
        const base = this.base(
          e,
          "decision",
          [],
          ["question", "allowedAnswers", "variable", "informationRequirement", "knowledgeRequirement", "authorityRequirement", ...EXPRESSION_NAMES]
        );
        const d = {
          ...base,
          kind: "decision",
          variable: this.informationItem(this.kid(e, "variable"), base.name),
          informationRequirements: this.kids(e, "informationRequirement").map((r) => {
            const ri = this.href(this.kid(r, "requiredInput"));
            const rd = this.href(this.kid(r, "requiredDecision"));
            return {
              ...r.attributes.id !== void 0 ? { id: r.attributes.id } : {},
              ...ri !== void 0 ? { requiredInput: ri } : {},
              ...rd !== void 0 ? { requiredDecision: rd } : {}
            };
          }),
          knowledgeRequirements: this.knowledge(e),
          authorityRequirements: this.authority(e)
        };
        const q = this.text(e, "question");
        if (q !== void 0) d.question = q;
        const aa = this.text(e, "allowedAnswers");
        if (aa !== void 0) d.allowedAnswers = aa;
        const x = this.findExpression(e);
        if (x) d.expression = x;
        return d;
      }
      case "businessKnowledgeModel": {
        const base = this.base(e, "bkm", [], ["variable", "encapsulatedLogic", "knowledgeRequirement", "authorityRequirement"]);
        const logic = this.kid(e, "encapsulatedLogic");
        return {
          ...base,
          kind: "bkm",
          variable: this.informationItem(this.kid(e, "variable"), base.name),
          ...logic ? { encapsulatedLogic: this.functionDefinition(logic) } : {},
          knowledgeRequirements: this.knowledge(e),
          authorityRequirements: this.authority(e)
        };
      }
      case "decisionService": {
        const base = this.base(e, "service", [], ["variable", "outputDecision", "encapsulatedDecision", "inputDecision", "inputData"]);
        const refs = (name) => this.kids(e, name).map((r) => this.href(r) ?? "");
        return {
          ...base,
          kind: "decisionService",
          variable: this.informationItem(this.kid(e, "variable"), base.name),
          outputDecisions: refs("outputDecision"),
          encapsulatedDecisions: refs("encapsulatedDecision"),
          inputDecisions: refs("inputDecision"),
          inputData: refs("inputData")
        };
      }
      case "knowledgeSource": {
        const base = this.base(e, "source", ["locationURI"], ["authorityRequirement", "type"]);
        const type = this.text(e, "type");
        return {
          ...base,
          kind: "knowledgeSource",
          ...type !== void 0 ? { type } : {},
          ...e.attributes.locationURI !== void 0 ? { locationURI: e.attributes.locationURI } : {},
          authorityRequirements: this.authority(e)
        };
      }
    }
    return void 0;
  }
  artifact(e) {
    const local = localName(e.name);
    if (local === "textAnnotation") {
      const base = this.base(e, "note", ["textFormat"], ["text"]);
      return {
        ...base,
        kind: "textAnnotation",
        text: this.text(e, "text") ?? "",
        ...e.attributes.textFormat !== void 0 ? { textFormat: e.attributes.textFormat } : {}
      };
    }
    if (local === "association") {
      const base = this.base(e, "assoc", ["associationDirection"], ["sourceRef", "targetRef"]);
      return {
        ...base,
        kind: "association",
        sourceRef: this.href(this.kid(e, "sourceRef")) ?? "",
        targetRef: this.href(this.kid(e, "targetRef")) ?? "",
        ...e.attributes.associationDirection !== void 0 ? { associationDirection: e.attributes.associationDirection } : {}
      };
    }
    if (local === "group") return { ...this.base(e, "group", [], []), kind: "group" };
    return void 0;
  }
  diagram(e) {
    const d = { shapes: [], edges: [] };
    const a = e.attributes;
    if (a.id !== void 0) d.id = a.id;
    if (a.name !== void 0) d.name = a.name;
    const other = otherAttrs(a, ["id", "name"]);
    if (other) d.otherAttributes = other;
    const extra = [];
    const num2 = (s) => {
      const n = Number(s);
      return Number.isFinite(n) ? n : 0;
    };
    for (const c of childElements(e)) {
      if (this.is(c, "dmndi", "Size")) {
        d.size = { width: num2(c.attributes.width), height: num2(c.attributes.height) };
      } else if (this.is(c, "dmndi", "DMNShape")) {
        const shape = { dmnElementRef: c.attributes.dmnElementRef ?? "", bounds: { x: 0, y: 0, width: 0, height: 0 } };
        if (c.attributes.id !== void 0) shape.id = c.attributes.id;
        if (c.attributes.isCollapsed !== void 0) shape.isCollapsed = c.attributes.isCollapsed === "true";
        const so = otherAttrs(c.attributes, ["id", "dmnElementRef", "isCollapsed"]);
        if (so) shape.otherAttributes = so;
        const sx = [];
        for (const k of childElements(c)) {
          if (this.is(k, "dc", "Bounds")) {
            shape.bounds = { x: num2(k.attributes.x), y: num2(k.attributes.y), width: num2(k.attributes.width), height: num2(k.attributes.height) };
          } else sx.push(this.raw(k));
        }
        if (sx.length) shape.extra = sx;
        d.shapes.push(shape);
      } else if (this.is(c, "dmndi", "DMNEdge")) {
        const edge = { dmnElementRef: c.attributes.dmnElementRef ?? "", waypoints: [] };
        if (c.attributes.id !== void 0) edge.id = c.attributes.id;
        if (c.attributes.sourceElement !== void 0) edge.sourceElement = c.attributes.sourceElement;
        if (c.attributes.targetElement !== void 0) edge.targetElement = c.attributes.targetElement;
        const eo = otherAttrs(c.attributes, ["id", "dmnElementRef", "sourceElement", "targetElement"]);
        if (eo) edge.otherAttributes = eo;
        const ex = [];
        for (const k of childElements(c)) {
          if (this.is(k, "di", "waypoint")) edge.waypoints.push({ x: num2(k.attributes.x), y: num2(k.attributes.y) });
          else ex.push(this.raw(k));
        }
        if (ex.length) edge.extra = ex;
        d.edges.push(edge);
      } else extra.push(this.raw(c));
    }
    if (extra.length) d.extra = extra;
    return d;
  }
};
function otherAttrs(a, known2) {
  const other = {};
  for (const key of Object.keys(a)) {
    if (known2.includes(key) || key === "xmlns" || key.startsWith("xmlns:")) continue;
    other[key] = a[key];
  }
  return Object.keys(other).length ? other : void 0;
}
function parseDmn(xml) {
  let root;
  try {
    root = parseXml(xml);
  } catch (e) {
    const message = e instanceof XmlError ? e.message : String(e);
    return { issues: [{ severity: "error", code: "XML_SYNTAX", message: `The file is not valid XML: ${message}.` }] };
  }
  const r = new Reader();
  r.resolve(root);
  if (localName(root.name) !== "definitions" || r.kind.get(root) !== "model") {
    return {
      issues: [
        {
          severity: "error",
          code: "DMN_ROOT",
          message: `This is not a DMN file. The root element must be <definitions> in a DMN namespace, but it is <${root.name}>.`
        }
      ]
    };
  }
  const rootUri = (r.scope.get(root) ?? {})[prefixOf(root.name)] ?? "";
  const stamp = /\/DMN\/(\d{8})\//.exec(rootUri)?.[1] ?? "";
  let sourceVersion = DMN_VERSIONS[stamp];
  if (!sourceVersion) {
    sourceVersion = "1.6";
    r.issues.push({
      severity: "warning",
      code: "DMN_VERSION",
      message: rootUri ? `The DMN namespace "${rootUri}" is not a known version. The file is read as DMN 1.6.` : "The file has no DMN namespace. It is read as DMN 1.6."
    });
  }
  const a = root.attributes;
  r.modelNamespace = a.namespace ?? "";
  const base = r.base(
    root,
    "definitions",
    ["namespace", "exporter", "exporterVersion", "expressionLanguage", "typeLanguage"],
    ["import", "itemDefinition", "inputData", "decision", "businessKnowledgeModel", "decisionService", "knowledgeSource", "textAnnotation", "association", "group"]
  );
  const model = {
    id: base.id,
    name: base.name,
    namespace: r.modelNamespace,
    sourceVersion,
    namespaces: r.namespaces,
    imports: [],
    itemDefinitions: [],
    drgElements: [],
    artifacts: [],
    diagrams: []
  };
  if (base.description !== void 0) model.description = base.description;
  if (a.exporter !== void 0) model.exporter = a.exporter;
  if (a.exporterVersion !== void 0) model.exporterVersion = a.exporterVersion;
  if (a.expressionLanguage !== void 0 && classifyNamespace(a.expressionLanguage) !== "feel") model.expressionLanguage = a.expressionLanguage;
  if (a.typeLanguage !== void 0 && classifyNamespace(a.typeLanguage) !== "feel") model.typeLanguage = a.typeLanguage;
  if (base.extensionElements) model.extensionElements = base.extensionElements;
  if (base.otherAttributes) model.otherAttributes = base.otherAttributes;
  const extra = [];
  for (const c of childElements(root)) {
    const kind = r.kind.get(c);
    const local = localName(c.name);
    if (kind === "model") {
      if (local === "description" || local === "extensionElements") continue;
      if (local === "import") {
        const b = r.base(c, "import", ["namespace", "importType", "locationURI"], []);
        const imp = { ...b, namespace: c.attributes.namespace ?? "", importType: c.attributes.importType ?? "" };
        if (c.attributes.locationURI !== void 0) imp.locationURI = c.attributes.locationURI;
        model.imports.push(imp);
        continue;
      }
      if (local === "itemDefinition") {
        model.itemDefinitions.push(r.itemDefinition(c));
        continue;
      }
      const drg = r.drgElement(c);
      if (drg) {
        model.drgElements.push(drg);
        continue;
      }
      const art = r.artifact(c);
      if (art) {
        model.artifacts.push(art);
        continue;
      }
    } else if (kind === "dmndi" && local === "DMNDI") {
      const dx = [];
      for (const d of childElements(c)) {
        if (r.is(d, "dmndi", "DMNDiagram")) model.diagrams.push(r.diagram(d));
        else dx.push(r.raw(d));
      }
      if (dx.length) model.diagramExtra = dx;
      continue;
    }
    extra.push(r.raw(c));
  }
  if (extra.length) model.extra = extra;
  return { model, issues: r.issues };
}

// ../engine/src/dmn-write.ts
var DMN16 = {
  model: "https://www.omg.org/spec/DMN/20240513/MODEL/",
  dmndi: "https://www.omg.org/spec/DMN/20230324/DMNDI/",
  dc: "http://www.omg.org/spec/DMN/20180521/DC/",
  di: "http://www.omg.org/spec/DMN/20180521/DI/"
};
var href = (id) => id.includes("#") ? id : `#${id}`;
var num = (n) => String(Number.isFinite(n) ? Math.round(n * 1e3) / 1e3 : 0);
function baseAttrs(b, more = {}) {
  return { id: b.id, name: b.name, label: b.label, ...more, ...b.otherAttributes ?? {} };
}
function baseKids(b) {
  return [b.description !== void 0 ? textEl("description", b.description) : void 0, b.extensionElements];
}
function infoItem(name, v) {
  return el("variable" === name ? "variable" : name, { id: v.id, name: v.name, typeRef: v.typeRef }, [
    v.description !== void 0 ? textEl("description", v.description) : void 0
  ]);
}
function unary(name, u) {
  return u ? el(name, { id: u.id }, [textEl("text", u.text)]) : void 0;
}
function exprAttrs(x, more = {}) {
  return { id: x.id, label: x.label, typeRef: x.typeRef, ...more, ...x.otherAttributes ?? {} };
}
function literal(name, x) {
  return el(name, exprAttrs(x, { expressionLanguage: x.expressionLanguage }), [...baseKids(x), textEl("text", x.text)]);
}
function functionDefinition(name, f) {
  return el(name, exprAttrs(f, { kind: f.functionKind }), [
    ...baseKids(f),
    ...f.parameters.map((p) => infoItem("formalParameter", p)),
    f.body ? expression(f.body) : void 0
  ]);
}
function expressionElement(x) {
  return expression(x);
}
function expression(x) {
  switch (x.kind) {
    case "literal":
      return literal("literalExpression", x);
    case "function":
      return functionDefinition("functionDefinition", x);
    case "decisionTable":
      return el(
        "decisionTable",
        exprAttrs(x, {
          hitPolicy: x.hitPolicy,
          aggregation: x.hitPolicy === "COLLECT" ? x.aggregation : void 0,
          preferredOrientation: x.preferredOrientation,
          outputLabel: x.outputLabel
        }),
        [
          ...baseKids(x),
          ...x.inputs.map(
            (i) => el("input", { id: i.id, label: i.label }, [literal("inputExpression", i.expression), unary("inputValues", i.inputValues)])
          ),
          ...x.outputs.map(
            (o) => el("output", { id: o.id, name: o.name, label: o.label, typeRef: o.typeRef }, [
              unary("outputValues", o.outputValues),
              o.defaultOutputEntry ? literal("defaultOutputEntry", o.defaultOutputEntry) : void 0
            ])
          ),
          ...x.annotations.map((a) => el("annotation", { name: a.name })),
          ...x.rules.map(
            (r) => el("rule", { id: r.id }, [
              r.description !== void 0 ? textEl("description", r.description) : void 0,
              ...r.inputEntries.map(
                (c) => el("inputEntry", { id: c.id }, [c.description !== void 0 ? textEl("description", c.description) : void 0, textEl("text", c.text)])
              ),
              ...r.outputEntries.map(
                (c) => el("outputEntry", { id: c.id }, [c.description !== void 0 ? textEl("description", c.description) : void 0, textEl("text", c.text)])
              ),
              ...r.annotationEntries.map((t) => el("annotationEntry", {}, [textEl("text", t)]))
            ])
          )
        ]
      );
    case "context":
      return el("context", exprAttrs(x), [
        ...baseKids(x),
        ...x.entries.map(
          (e) => el("contextEntry", { id: e.id }, [e.variable ? infoItem("variable", e.variable) : void 0, e.expression ? expression(e.expression) : void 0])
        )
      ]);
    case "invocation":
      return el("invocation", exprAttrs(x), [
        ...baseKids(x),
        x.callee ? expression(x.callee) : void 0,
        ...x.bindings.map((b) => el("binding", {}, [infoItem("parameter", b.parameter), b.expression ? expression(b.expression) : void 0]))
      ]);
    case "list":
      return el("list", exprAttrs(x), [...baseKids(x), ...x.items.map(expression)]);
    case "relation":
      return el("relation", exprAttrs(x), [
        ...baseKids(x),
        ...x.columns.map((c) => infoItem("column", c)),
        ...x.rows.map((r) => el("row", { id: r.id }, r.cells.map(expression)))
      ]);
    case "conditional":
      return el("conditional", exprAttrs(x), [...baseKids(x), boxedPart("if", x.if), boxedPart("then", x.then), boxedPart("else", x.else)]);
    case "filter":
      return el("filter", exprAttrs(x), [...baseKids(x), boxedPart("in", x.in), boxedPart("match", x.match)]);
    case "for":
    case "some":
    case "every":
      return el(x.kind, exprAttrs(x, { iteratorVariable: x.variable || void 0 }), [
        ...baseKids(x),
        boxedPart("in", x.in),
        boxedPart(x.kind === "for" ? "return" : "satisfies", x.body)
      ]);
    case "unsupported":
      return x.xml;
  }
}
function boxedPart(name, p) {
  return el(name, { id: p.id, typeRef: p.typeRef }, [p.expression ? expression(p.expression) : void 0]);
}
function knowledge(list2) {
  return list2.map((k) => el("knowledgeRequirement", { id: k.id }, [el("requiredKnowledge", { href: href(k.requiredKnowledge) })]));
}
function authority(list2) {
  return list2.map(
    (a) => el("authorityRequirement", { id: a.id }, [
      a.requiredDecision !== void 0 ? el("requiredDecision", { href: href(a.requiredDecision) }) : void 0,
      a.requiredInput !== void 0 ? el("requiredInput", { href: href(a.requiredInput) }) : void 0,
      a.requiredAuthority !== void 0 ? el("requiredAuthority", { href: href(a.requiredAuthority) }) : void 0
    ])
  );
}
function itemDefinition(name, t) {
  return el(name, baseAttrs(t, { isCollection: t.isCollection ? "true" : void 0 }), [
    ...baseKids(t),
    t.typeRef !== void 0 ? textEl("typeRef", t.typeRef) : void 0,
    unary("allowedValues", t.allowedValues),
    unary("typeConstraint", t.typeConstraint),
    ...t.components.map((c) => itemDefinition("itemComponent", c)),
    t.functionItem,
    ...t.extra ?? []
  ]);
}
function drgElement(d) {
  switch (d.kind) {
    case "inputData":
      return el("inputData", baseAttrs(d), [...baseKids(d), infoItem("variable", d.variable), ...d.extra ?? []]);
    case "decision":
      return el("decision", baseAttrs(d), [
        ...baseKids(d),
        d.question !== void 0 ? textEl("question", d.question) : void 0,
        d.allowedAnswers !== void 0 ? textEl("allowedAnswers", d.allowedAnswers) : void 0,
        infoItem("variable", d.variable),
        ...d.informationRequirements.map(
          (r) => el("informationRequirement", { id: r.id }, [
            r.requiredDecision !== void 0 ? el("requiredDecision", { href: href(r.requiredDecision) }) : void 0,
            r.requiredInput !== void 0 ? el("requiredInput", { href: href(r.requiredInput) }) : void 0
          ])
        ),
        ...knowledge(d.knowledgeRequirements),
        ...authority(d.authorityRequirements),
        ...d.extra ?? [],
        d.expression ? expression(d.expression) : void 0
      ]);
    case "bkm":
      return el("businessKnowledgeModel", baseAttrs(d), [
        ...baseKids(d),
        infoItem("variable", d.variable),
        d.encapsulatedLogic ? functionDefinition("encapsulatedLogic", d.encapsulatedLogic) : void 0,
        ...knowledge(d.knowledgeRequirements),
        ...authority(d.authorityRequirements),
        ...d.extra ?? []
      ]);
    case "decisionService":
      return el("decisionService", baseAttrs(d), [
        ...baseKids(d),
        infoItem("variable", d.variable),
        ...d.outputDecisions.map((r) => el("outputDecision", { href: href(r) })),
        ...d.encapsulatedDecisions.map((r) => el("encapsulatedDecision", { href: href(r) })),
        ...d.inputDecisions.map((r) => el("inputDecision", { href: href(r) })),
        ...d.inputData.map((r) => el("inputData", { href: href(r) })),
        ...d.extra ?? []
      ]);
    case "knowledgeSource":
      return el("knowledgeSource", baseAttrs(d, { locationURI: d.locationURI }), [
        ...baseKids(d),
        ...authority(d.authorityRequirements),
        d.type !== void 0 ? textEl("type", d.type) : void 0,
        ...d.extra ?? []
      ]);
  }
}
function artifact(a) {
  switch (a.kind) {
    case "textAnnotation":
      return el("textAnnotation", baseAttrs(a, { textFormat: a.textFormat }), [...baseKids(a), textEl("text", a.text), ...a.extra ?? []]);
    case "association":
      return el("association", baseAttrs(a, { associationDirection: a.associationDirection }), [
        ...baseKids(a),
        el("sourceRef", { href: href(a.sourceRef) }),
        el("targetRef", { href: href(a.targetRef) }),
        ...a.extra ?? []
      ]);
    case "group":
      return el("group", baseAttrs(a), [...baseKids(a), ...a.extra ?? []]);
  }
}
function diagram(d) {
  return el("dmndi:DMNDiagram", { id: d.id, name: d.name, ...d.otherAttributes ?? {} }, [
    d.size ? el("dmndi:Size", { width: num(d.size.width), height: num(d.size.height) }) : void 0,
    ...d.shapes.map(
      (s) => el(
        "dmndi:DMNShape",
        { id: s.id, dmnElementRef: s.dmnElementRef, isCollapsed: s.isCollapsed === void 0 ? void 0 : String(s.isCollapsed), ...s.otherAttributes ?? {} },
        [el("dc:Bounds", { x: num(s.bounds.x), y: num(s.bounds.y), width: num(s.bounds.width), height: num(s.bounds.height) }), ...s.extra ?? []]
      )
    ),
    ...d.edges.map(
      (e) => el(
        "dmndi:DMNEdge",
        { id: e.id, dmnElementRef: e.dmnElementRef, sourceElement: e.sourceElement, targetElement: e.targetElement, ...e.otherAttributes ?? {} },
        [...e.waypoints.map((p) => el("di:waypoint", { x: num(p.x), y: num(p.y) })), ...e.extra ?? []]
      )
    ),
    ...d.extra ?? []
  ]);
}
function modelToXml(model) {
  const ns = { xmlns: DMN16.model };
  const hasDiagram = model.diagrams.length > 0 || (model.diagramExtra?.length ?? 0) > 0;
  ns["xmlns:dmndi"] = DMN16.dmndi;
  ns["xmlns:dc"] = DMN16.dc;
  ns["xmlns:di"] = DMN16.di;
  for (const prefix of Object.keys(model.namespaces ?? {})) {
    if (prefix === "dmndi" || prefix === "dc" || prefix === "di" || prefix === "") continue;
    ns[`xmlns:${prefix}`] = model.namespaces[prefix];
  }
  return el(
    "definitions",
    {
      ...ns,
      id: model.id,
      name: model.name,
      namespace: model.namespace,
      exporter: model.exporter,
      exporterVersion: model.exporterVersion,
      expressionLanguage: model.expressionLanguage,
      typeLanguage: model.typeLanguage,
      ...model.otherAttributes ?? {}
    },
    [
      ...baseKids(model),
      ...model.imports.map(
        (i) => el("import", baseAttrs(i, { namespace: i.namespace, locationURI: i.locationURI, importType: i.importType }), [...baseKids(i), ...i.extra ?? []])
      ),
      ...model.itemDefinitions.map((t) => itemDefinition("itemDefinition", t)),
      ...model.drgElements.map(drgElement),
      ...model.artifacts.map(artifact),
      ...model.extra ?? [],
      hasDiagram ? el("dmndi:DMNDI", {}, [...model.diagrams.map(diagram), ...model.diagramExtra ?? []]) : void 0
    ]
  );
}
function serializeDmn(model) {
  return writeXml(modelToXml(model));
}
var counter = 0;
function createModel(name = "New model") {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "model";
  return {
    id: `definitions_${Date.now().toString(36)}${(counter++).toString(36)}`,
    name,
    namespace: `https://example.org/dmn/${slug}`,
    sourceVersion: "1.6",
    namespaces: {},
    imports: [],
    itemDefinitions: [],
    drgElements: [],
    artifacts: [],
    diagrams: []
  };
}

// ../engine/src/dmn-patch.ts
var NotInPlace = class extends Error {
};
var giveUp = (why) => {
  throw new NotInPlace(why);
};
var DIAGRAM = "DMNDI";
var REQUIREMENTS = /* @__PURE__ */ new Set(["informationRequirement", "knowledgeRequirement", "authorityRequirement"]);
function parts(el2) {
  const hasElement = el2.children.some(isElement);
  return el2.children.filter((c) => isElement(c) || isText(c) && (c.cdata || !hasElement || c.text.trim() !== ""));
}
function kindOf(el2) {
  const p = parts(el2);
  if (!p.length) return "empty";
  const elements = p.filter(isElement).length;
  return elements === p.length ? "elements" : elements === 0 ? "text" : "mixed";
}
var textIn = (el2) => el2.children.map((c) => isText(c) ? c.text : "").join("");
function sameAttributes(a, b) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}
function same(a, b) {
  if (a.name !== b.name || !sameAttributes(a.attributes, b.attributes)) return false;
  const ka = kindOf(a);
  if (ka !== kindOf(b)) return false;
  if (ka === "text") return textIn(a) === textIn(b);
  const pa = parts(a);
  const pb = parts(b);
  if (pa.length !== pb.length) return false;
  return pa.every((x, i) => {
    const y = pb[i];
    return isElement(x) ? isElement(y) && same(x, y) : isText(x) && isText(y) && x.text === y.text;
  });
}
function print(el2) {
  const attrs = Object.keys(el2.attributes).sort().map((k) => `${k}=${JSON.stringify(el2.attributes[k])}`).join(" ");
  const kids = kindOf(el2) === "text" ? JSON.stringify(textIn(el2)) : parts(el2).map((c) => isElement(c) ? print(c) : JSON.stringify(c.text)).join("");
  return `<${el2.name} ${attrs}>${kids}</>`;
}
var token = (el2) => el2.attributes.id !== void 0 ? `${el2.name}#${el2.attributes.id}` : `${el2.name}=${print(el2)}`;
var MAX_COMPARE = 4e6;
function steps(old, now) {
  const a = old.map(token);
  const b = now.map(token);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  if (n * m > MAX_COMPARE) giveUp("too many children changed places");
  const out = [];
  let i = 0;
  let j = 0;
  for (; i < head; i++, j++) out.push({ old: i, now: j });
  const table = [];
  for (let r = 0; r <= n; r++) table.push(new Uint32Array(m + 1));
  for (let r = n - 1; r >= 0; r--) for (let c = m - 1; c >= 0; c--) table[r][c] = a[head + r] === b[head + c] ? table[r + 1][c + 1] + 1 : Math.max(table[r + 1][c], table[r][c + 1]);
  const between2 = (toI, toJ) => {
    while (i < toI && j < toJ && old[i].name === now[j].name) out.push({ old: i++, now: j++ });
    while (i < toI) out.push({ old: i++ });
    while (j < toJ) out.push({ now: j++ });
  };
  let x = 0;
  let y = 0;
  while (x < n && y < m) {
    if (a[head + x] === b[head + y]) {
      between2(head + x, head + y);
      out.push({ old: i++, now: j++ });
      x++;
      y++;
    } else if (table[x + 1][y] >= table[x][y + 1]) x++;
    else y++;
  }
  between2(head + n, head + m);
  for (let k = 0; k < tail; k++) out.push({ old: i++, now: j++ });
  return out;
}
function indentAt(source, at) {
  const lineStart = source.lastIndexOf("\n", at - 1) + 1;
  return /^[ \t]*/.exec(source.slice(lineStart, at))[0];
}
function inPlace(original, model, options) {
  const source = lineFeedsOnly(original);
  const spans = /* @__PURE__ */ new Map();
  const fileRoot = parseXml(source, spans);
  const read = parseDmn(source);
  if (!read.model) return giveUp("the file cannot be read");
  if (fileRoot.name !== "definitions" || fileRoot.attributes.xmlns !== DMN16.model) return giveUp("not a plain DMN 1.6 file");
  const canon = modelToXml(read.model);
  let next = modelToXml(model);
  if (options.keepDiagram) {
    const diagram2 = canon.children.find((c) => isElement(c) && localName(c.name) === DIAGRAM);
    const others = next.children.filter((c) => !(isElement(c) && localName(c.name) === DIAGRAM));
    next = { ...next, children: diagram2 ? [...others, diagram2] : others };
  }
  if (same(next, canon)) return original;
  const pointedAt = /* @__PURE__ */ new Set();
  const collect = (el2) => {
    const ref = el2.attributes.dmnElementRef;
    if (ref !== void 0) pointedAt.add(ref.replace(/^#/, ""));
    el2.children.forEach((c) => isElement(c) && collect(c));
  };
  next.children.forEach((c) => isElement(c) && localName(c.name) === DIAGRAM && collect(c));
  const unit = /\n([ \t]+)</.exec(source.slice(spans.get(fileRoot).openEnd))?.[1] ?? "  ";
  const prefixes = /* @__PURE__ */ new Set();
  const notePrefixes = (el2) => {
    for (const name of [el2.name, ...Object.keys(el2.attributes)]) {
      const at = name.indexOf(":");
      if (at > 0 && !name.startsWith("xmlns:") && !name.startsWith("xml:")) prefixes.add(name.slice(0, at));
    }
    el2.children.forEach((c) => isElement(c) && notePrefixes(c));
  };
  const fresh = (el2, indent) => {
    notePrefixes(el2);
    return writeXml(el2, { declaration: false, indent: unit, prefix: indent }).slice(indent.length).replace(/\n$/, "");
  };
  const startTag = (span, changes, selfClosing) => {
    let tagEnd = span.openEnd - (span.selfClosing ? 2 : 1);
    while (/\s/.test(source[tagEnd - 1])) tagEnd--;
    const edits = [];
    let added = "";
    for (const key of Object.keys(changes)) {
      const value = changes[key];
      const place = span.attributes[key];
      if (value === void 0) {
        if (place) edits.push({ from: place.from, to: place.valueEnd + 1, text: "" });
      } else {
        const text2 = place?.quote === "'" ? escapeAttribute(value).replace(/'/g, "&apos;") : escapeAttribute(value);
        if (place) edits.push({ from: place.valueStart, to: place.valueEnd, text: text2 });
        else added += ` ${key}="${text2}"`;
      }
    }
    edits.sort((a, b) => b.from - a.from);
    let tag = source.slice(span.start, tagEnd);
    for (const e of edits) tag = tag.slice(0, e.from - span.start) + e.text + tag.slice(e.to - span.start);
    return tag + added + (selfClosing ? "/>" : ">");
  };
  let rootChanges = {};
  const write = (now, old, file) => {
    const span = spans.get(file);
    if (same(now, old)) return { text: source.slice(span.start, span.end), element: old };
    const whole = () => ({ text: fresh(now, indentAt(source, span.start)), element: now });
    if (localName(file.name) !== localName(now.name) || now.name !== old.name) return whole();
    const changes = {};
    const attributes = {};
    for (const key of Object.keys(old.attributes)) {
      if (now.attributes[key] === void 0) changes[key] = void 0;
      else attributes[key] = now.attributes[key];
    }
    for (const key of Object.keys(now.attributes)) {
      const value = now.attributes[key];
      if (old.attributes[key] === value) continue;
      if (key === "id" && old.attributes.id === void 0 && REQUIREMENTS.has(now.name) && !pointedAt.has(value)) continue;
      changes[key] = value;
      attributes[key] = value;
    }
    for (const key of Object.keys(changes)) {
      const inFile = file.attributes[key];
      if (inFile !== old.attributes[key] && !(key.startsWith("xmlns:") && inFile === void 0)) return whole();
    }
    const isRoot = file === fileRoot;
    if (isRoot) rootChanges = changes;
    const tag = (selfClosing) => isRoot ? "\0" : startTag(span, changes, selfClosing);
    const element = (children2) => ({ name: now.name, attributes, children: children2 });
    const kinds = [kindOf(now), kindOf(old), kindOf(file)];
    if (kinds.includes("mixed")) return whole();
    if (kinds.every((k) => k === "text" || k === "empty")) {
      const text2 = textIn(now);
      if (text2 === textIn(old)) return { text: tag(span.selfClosing) + source.slice(span.openEnd, span.end), element: element(now.children) };
      if (text2 === "") return { text: span.selfClosing ? tag(true) : tag(false) + source.slice(span.closeStart, span.end), element: element([]) };
      const first = file.children.find(isText);
      const cdata = first?.cdata === true && !text2.includes("]]>");
      const body2 = cdata ? `<![CDATA[${text2}]]>` : escapeText(text2);
      return { text: tag(false) + body2 + (span.selfClosing ? `</${file.name}>` : source.slice(span.closeStart, span.end)), element: element([{ text: text2 }]) };
    }
    if (!kinds.every((k) => k === "elements" || k === "empty")) return whole();
    const nowKids = parts(now);
    const oldKids = parts(old);
    const fileKids = parts(file);
    if (fileKids.length !== oldKids.length || fileKids.some((f, i) => localName(f.name) !== localName(oldKids[i].name))) return whole();
    const gaps = [];
    let at = span.openEnd;
    for (const f of fileKids) {
      const s = spans.get(f);
      gaps.push(source.slice(at, s.start));
      at = s.end;
    }
    const tail = source.slice(at, span.closeStart);
    const ownIndent = indentAt(source, span.start);
    const onLines = fileKids.length ? gaps[0].includes("\n") : true;
    const childIndent = fileKids.length ? onLines ? /[ \t]*$/.exec(gaps[0])[0] : "" : ownIndent + unit;
    const before2 = onLines ? "\n" + childIndent : "";
    const out = [];
    const children = [];
    for (const step of steps(oldKids, nowKids)) {
      if (step.old !== void 0 && step.now !== void 0) {
        const made2 = write(nowKids[step.now], oldKids[step.old], fileKids[step.old]);
        out.push(gaps[step.old], made2.text);
        children.push(made2.element);
      } else if (step.old !== void 0) {
        if (gaps[step.old].trim() !== "") out.push(gaps[step.old].replace(/\s+$/, ""));
      } else {
        out.push(before2, fresh(nowKids[step.now], childIndent));
        children.push(nowKids[step.now]);
      }
    }
    if (!fileKids.length) {
      if (!children.length) return { text: tag(span.selfClosing) + source.slice(span.openEnd, span.end), element: element([]) };
      return { text: tag(false) + out.join("") + "\n" + ownIndent + `</${file.name}>`, element: element(children) };
    }
    return { text: tag(false) + out.join("") + tail + source.slice(span.closeStart, span.end), element: element(children) };
  };
  const made = write(next, canon, fileRoot);
  const rootSpan = spans.get(fileRoot);
  let body = made.text;
  if (body.startsWith("\0")) {
    const changes = { ...rootChanges };
    for (const prefix of prefixes) {
      const key = "xmlns:" + prefix;
      const wanted = next.attributes[key];
      if (wanted === void 0) return giveUp(`the prefix "${prefix}" has no namespace`);
      if (fileRoot.attributes[key] === void 0) changes[key] = wanted;
      else if (fileRoot.attributes[key] !== wanted) return giveUp(`the prefix "${prefix}" means something else in the file`);
    }
    body = startTag(rootSpan, changes, rootSpan.selfClosing && body.length === 1) + body.slice(1);
  }
  const text = source.slice(0, rootSpan.start) + body + source.slice(rootSpan.end);
  const again = parseDmn(text);
  if (!again.model || !same(modelToXml(again.model), made.element)) return giveUp("the new text does not read as the model");
  return original.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text;
}
function serializeDmnInPlace(model, original, options = {}) {
  try {
    return inPlace(original, model, options);
  } catch {
    if (options.keepDiagram) {
      let onDisk;
      try {
        onDisk = parseDmn(original).model ?? void 0;
      } catch {
        onDisk = void 0;
      }
      if (onDisk) return serializeDmn({ ...model, diagrams: onDisk.diagrams, diagramExtra: onDisk.diagramExtra });
    }
    return serializeDmn(model);
  }
}

// ../engine/src/imports.ts
function isDmnImport(imp) {
  return imp.importType.trim() === "" || classifyNamespace(imp.importType.trim()) === "model";
}
function listImports(model) {
  return model.imports.filter(isDmnImport);
}
function describeImport(imp) {
  const name = imp.name.trim() ? `"${imp.name.trim()}"` : "without a name";
  return `${name} (namespace ${imp.namespace || "(empty)"}${imp.locationURI ? `, file ${imp.locationURI}` : ""})`;
}
function importIssue(severity, code, message, imp) {
  return { severity, code, message, elementId: imp.id, elementName: imp.name };
}
function accept(loaded, imp, from, issues) {
  if (loaded === void 0 || loaded === null) {
    issues.push(
      importIssue("error", "IMPORT_MISSING", `The model "${from.name}" imports the model ${describeImport(imp)}, but that model was not found. Add the file, or correct the import.`, imp)
    );
    return void 0;
  }
  let model;
  if (typeof loaded === "string") {
    const parsed = parseDmn(loaded);
    model = parsed.model;
    if (!model) {
      const why = parsed.issues[0]?.message ?? "It is not a DMN file.";
      issues.push(importIssue("error", "IMPORT_UNREADABLE", `The file of the import ${describeImport(imp)} cannot be read: ${why}`, imp));
      return void 0;
    }
  } else model = loaded;
  if (model.namespace !== imp.namespace) {
    issues.push(
      importIssue(
        "error",
        "IMPORT_NAMESPACE_MISMATCH",
        `The import ${describeImport(imp)} of the model "${from.name}" points to a model with another namespace: "${model.name}" has the namespace ${model.namespace || "(empty)"}. Correct the namespace of the import, or choose the right file.`,
        imp
      )
    );
    return void 0;
  }
  return model;
}
function resolveImports(model, load) {
  const imports = {};
  const issues = [];
  const failed = /* @__PURE__ */ new Set();
  const queue = [model];
  for (let from = queue.shift(); from; from = queue.shift()) {
    for (const imp of listImports(from)) {
      if (imp.namespace === model.namespace || Object.prototype.hasOwnProperty.call(imports, imp.namespace) || failed.has(imp.namespace)) continue;
      let loaded;
      try {
        loaded = load(imp.locationURI, imp.namespace, { import: imp, from });
      } catch (e) {
        issues.push(importIssue("error", "IMPORT_MISSING", `The model ${describeImport(imp)} that "${from.name}" imports cannot be loaded: ${e instanceof Error ? e.message : String(e)}`, imp));
        failed.add(imp.namespace);
        continue;
      }
      const before2 = issues.length;
      const found = accept(loaded, imp, from, issues);
      if (from !== model) for (let i = before2; i < issues.length; i++) issues[i].modelNamespace = from.namespace;
      if (found) {
        imports[imp.namespace] = found;
        queue.push(found);
      } else failed.add(imp.namespace);
    }
  }
  return { imports, issues };
}
async function resolveImportsAsync(model, load) {
  const imports = {};
  const issues = [];
  const failed = /* @__PURE__ */ new Set();
  const queue = [model];
  for (let from = queue.shift(); from; from = queue.shift()) {
    for (const imp of listImports(from)) {
      if (imp.namespace === model.namespace || Object.prototype.hasOwnProperty.call(imports, imp.namespace) || failed.has(imp.namespace)) continue;
      let loaded;
      try {
        loaded = await load(imp.locationURI, imp.namespace, { import: imp, from });
      } catch (e) {
        issues.push(importIssue("error", "IMPORT_MISSING", `The model ${describeImport(imp)} that "${from.name}" imports cannot be loaded: ${e instanceof Error ? e.message : String(e)}`, imp));
        failed.add(imp.namespace);
        continue;
      }
      const before2 = issues.length;
      const found = accept(loaded, imp, from, issues);
      if (from !== model) for (let i = before2; i < issues.length; i++) issues[i].modelNamespace = from.namespace;
      if (found) {
        imports[imp.namespace] = found;
        queue.push(found);
      } else failed.add(imp.namespace);
    }
  }
  return { imports, issues };
}

// ../engine/src/feel/decimal.ts
var PRECISION = 34;
var SAFE_DIGITS = 15;
var FeelDecimal = class {
  constructor(coefficient, exponent) {
    this.coefficient = coefficient;
    this.exponent = exponent;
  }
  toString() {
    return plain(this.coefficient, this.exponent);
  }
  toNumber() {
    return Number(`${this.coefficient}e${this.exponent}`);
  }
};
var TEN = BigInt(10);
var ZERO = BigInt(0);
var ONE = BigInt(1);
var TWO = BigInt(2);
var pow10cache = [ONE];
function pow10(n) {
  for (let i = pow10cache.length; i <= n; i++) pow10cache.push(pow10cache[i - 1] * TEN);
  return pow10cache[n];
}
var abs = (c) => c < ZERO ? -c : c;
var digitCount = (c) => c === ZERO ? 1 : abs(c).toString().length;
function plain(c, e) {
  const neg = c < ZERO;
  let s = abs(c).toString();
  if (e >= 0) s += "0".repeat(e);
  else {
    const at = s.length + e;
    s = at > 0 ? `${s.slice(0, at)}.${s.slice(at)}` : `0.${"0".repeat(-at)}${s}`;
    s = s.replace(/0+$/, "").replace(/\.$/, "");
  }
  return (neg && s !== "0" ? "-" : "") + s;
}
function shiftRound(c, drop, mode, sticky = false) {
  if (drop <= 0) return c;
  const neg = c < ZERO;
  const a = abs(c);
  const unit = pow10(drop);
  let q = a / unit;
  const r = a % unit;
  const half = unit / TWO;
  const more = r > half || r === half && sticky;
  const tie = r === half && !sticky;
  const some = r !== ZERO || sticky;
  let up = false;
  switch (mode) {
    case "even":
      up = more || tie && q % TWO === ONE;
      break;
    case "halfUp":
      up = more || tie;
      break;
    case "halfDown":
      up = more;
      break;
    case "up":
      up = some;
      break;
    case "down":
      up = false;
      break;
    case "floor":
      up = neg && some;
      break;
    case "ceiling":
      up = !neg && some;
      break;
  }
  if (up) q += ONE;
  return neg ? -q : q;
}
function fit(d, sticky = false) {
  let { c, e } = d;
  const n = digitCount(c);
  if (n > PRECISION) {
    c = shiftRound(c, n - PRECISION, "even", sticky);
    e += n - PRECISION;
  }
  if (c === ZERO) return { c, e: 0 };
  while (c % TEN === ZERO) {
    c /= TEN;
    e++;
  }
  return { c, e };
}
function toNum(d, sticky = false) {
  const f = fit(d, sticky);
  if (f.c === ZERO) return 0;
  if (digitCount(f.c) <= SAFE_DIGITS) {
    const n = Number(`${f.c}e${f.e}`);
    const size = Math.abs(n);
    if (Number.isFinite(n) && size >= 1e-290 && size <= 1e290) return n;
  }
  if (f.e > 6e3 || f.e < -6e3) return null;
  return new FeelDecimal(f.c, f.e);
}
function parseDec(text) {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
  if (!m || !m[2] && !m[3]) return null;
  const frac = m[3] ?? "";
  const c = BigInt((m[2] || "0") + frac);
  return { c: m[1] === "-" ? -c : c, e: Number(m[4] ?? 0) - frac.length };
}
function toDec(n) {
  if (n instanceof FeelDecimal) return { c: n.coefficient, e: n.exponent };
  if (Number.isSafeInteger(n)) return { c: BigInt(n), e: 0 };
  return parseDec(String(n)) ?? { c: ZERO, e: 0 };
}
function align(a, b) {
  if (a.e === b.e) return [a.c, b.c, a.e];
  if (a.c === ZERO) return [ZERO, b.c, b.e];
  if (b.c === ZERO) return [a.c, ZERO, a.e];
  if (Math.abs(a.e - b.e) > 5e3) return a.e > b.e ? [a.c * pow10(80), b.c === ZERO ? ZERO : b.c < ZERO ? -ONE : ONE, a.e - 80] : [a.c === ZERO ? ZERO : a.c < ZERO ? -ONE : ONE, b.c * pow10(80), b.e - 80];
  return a.e > b.e ? [a.c * pow10(a.e - b.e), b.c, b.e] : [a.c, b.c * pow10(b.e - a.e), a.e];
}
function isNum(v) {
  return typeof v === "number" || v instanceof FeelDecimal;
}
function parseNum(text) {
  const d = parseDec(text);
  return d ? toNum(d) : null;
}
function numToNumber(n) {
  return typeof n === "number" ? n : n.toNumber();
}
function numToString(n) {
  if (n instanceof FeelDecimal) return n.toString();
  const d = toDec(n);
  return Number.isFinite(n) ? plain(d.c, d.e) : String(n);
}
function numCompare(a, b) {
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  const [x, y] = align(toDec(a), toDec(b));
  return x < y ? -1 : x > y ? 1 : 0;
}
function numNegate(a) {
  return typeof a === "number" ? -a : new FeelDecimal(-a.coefficient, a.exponent);
}
function numAbs(a) {
  return typeof a === "number" ? Math.abs(a) : new FeelDecimal(abs(a.coefficient), a.exponent);
}
function numIsInteger(a) {
  if (typeof a === "number") return Number.isInteger(a);
  return a.exponent >= 0;
}
function numAdd(a, b) {
  if (typeof a === "number" && typeof b === "number" && Number.isSafeInteger(a) && Number.isSafeInteger(b)) {
    const s = a + b;
    if (Number.isSafeInteger(s) && Math.abs(s) < 1e15) return s;
  }
  const [x, y, e] = align(toDec(a), toDec(b));
  return toNum({ c: x + y, e });
}
function numSubtract(a, b) {
  return numAdd(a, numNegate(b));
}
function numMultiply(a, b) {
  if (typeof a === "number" && typeof b === "number" && Number.isSafeInteger(a) && Number.isSafeInteger(b)) {
    const p = a * b;
    if (Number.isSafeInteger(p) && Math.abs(p) < 1e15) return p;
  }
  const x = toDec(a);
  const y = toDec(b);
  return toNum({ c: x.c * y.c, e: x.e + y.e });
}
function numDivide(a, b) {
  const x = toDec(a);
  const y = toDec(b);
  if (y.c === ZERO) return null;
  if (x.c === ZERO) return 0;
  const shift = Math.max(0, PRECISION + 3 + digitCount(y.c) - digitCount(x.c));
  const neg = x.c < ZERO !== y.c < ZERO;
  const top = abs(x.c) * pow10(shift);
  const bottom = abs(y.c);
  const q = top / bottom;
  const sticky = top % bottom !== ZERO;
  return toNum({ c: neg ? -q : q, e: x.e - y.e - shift }, sticky);
}
function numPower(a, b) {
  if (numIsInteger(b) && Math.abs(numToNumber(b)) <= 1e5) {
    let n = Math.abs(numToNumber(b));
    let result = 1;
    let base = a;
    while (n > 0 && result !== null && base !== null) {
      if (n % 2 === 1) result = numMultiply(result, base);
      n = Math.floor(n / 2);
      if (n > 0) base = numMultiply(base, base);
    }
    if (result === null || base === null) return null;
    return numToNumber(b) < 0 ? numDivide(1, result) : result;
  }
  const x = numToNumber(a);
  const y = numToNumber(b);
  const lost = (exact, binary2) => exact instanceof FeelDecimal && (!Number.isFinite(binary2) || binary2 === 0);
  if (lost(a, x) || lost(b, y)) return null;
  const v = Math.pow(x, y);
  return Number.isFinite(v) ? Number(v.toPrecision(SAFE_DIGITS)) : null;
}
function numRound(a, scale, mode) {
  const d = toDec(a);
  if (d.e >= -scale) return a;
  return toNum({ c: shiftRound(d.c, -scale - d.e, mode), e: -scale });
}
function numModulo(a, b) {
  const x = toDec(a);
  const y = toDec(b);
  if (y.c === ZERO) return null;
  if (x.c === ZERO) return 0;
  if (Math.abs(x.e - y.e) > 12e3) return null;
  const e = Math.min(x.e, y.e);
  const top = x.c * pow10(x.e - e);
  const bottom = y.c * pow10(y.e - e);
  let rest = top % bottom;
  if (rest !== ZERO && rest < ZERO !== bottom < ZERO) rest += bottom;
  return toNum({ c: rest, e });
}

// ../engine/src/feel/parser.ts
var FeelSyntaxError = class extends Error {
  constructor(message, start, end) {
    super(message);
    this.start = start;
    this.end = end;
    this.name = "FeelSyntaxError";
  }
};
var NAME_START = /[\p{L}_?\p{Extended_Pictographic}\u{D800}-\u{DBFF}]/u;
var NAME_PART = /[\p{L}\p{N}_?\p{Extended_Pictographic}\u{D800}-\u{DFFF}\u{FE0F}\u{200D}]/u;
var OPS = ["**", "<=", ">=", "!=", "..", "->", "+", "-", "*", "/", "(", ")", "[", "]", "{", "}", ",", ":", ".", "<", ">", "=", "@"];
var BUILTIN_MEMBERS = ["start included", "end included", "time offset"];
var BUILTIN_TYPES = ["date and time", "days and time duration", "years and months duration"];
function firstWord(name) {
  return /^[\p{L}_?\p{Extended_Pictographic}][\p{L}\p{N}_?\p{Extended_Pictographic}\u{FE0F}\u{200D}]*/u.exec(name)?.[0];
}
function normalizeName(name) {
  return name.trim().replace(/\s+/g, " ");
}
var SIMPLE_NAME = /^[\p{L}_?\p{Extended_Pictographic}][\p{L}\p{N}_?\p{Extended_Pictographic}\u{FE0F}\u{200D}]*$/u;
function buildNameIndex(names) {
  const index = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Set();
  for (const name of [...BUILTIN_MEMBERS, ...BUILTIN_TYPES, ...names]) {
    const norm = normalizeName(name);
    if (seen.has(norm) || SIMPLE_NAME.test(norm)) continue;
    seen.add(norm);
    const first = firstWord(norm);
    if (!first) continue;
    const list2 = index.get(first);
    if (list2) list2.push(norm.split(" "));
    else index.set(first, [norm.split(" ")]);
  }
  for (const list2 of index.values()) list2.sort((a, b) => b.join(" ").length - a.join(" ").length);
  return index;
}
var MAX_DEPTH = 250;
var Parser = class {
  constructor(src, options = {}) {
    this.src = src;
    this.pos = 0;
    /** Names that the expression itself defines (context keys, loop variables, parameters). */
    this.known = /* @__PURE__ */ new Map();
    this.noFilter = false;
    this.depth = 0;
    this.base = options.index ?? buildNameIndex(options.names ?? []);
    this.advance();
  }
  // ------------------------------------------------------------ names with spaces
  addName(name) {
    const norm = normalizeName(name);
    if (SIMPLE_NAME.test(norm)) return false;
    const first = firstWord(norm);
    if (!first) return false;
    if (this.base.get(first)?.some((p) => p.join(" ") === norm)) return false;
    const list2 = this.known.get(first) ?? [];
    if (list2.some((p) => p.join(" ") === norm)) return false;
    list2.push(norm.split(" "));
    list2.sort((a, b) => b.join(" ").length - a.join(" ").length);
    this.known.set(first, list2);
    return true;
  }
  removeName(name) {
    const norm = normalizeName(name);
    const first = firstWord(norm);
    if (!first) return;
    const list2 = this.known.get(first);
    if (!list2) return;
    const i = list2.findIndex((p) => p.join(" ") === norm);
    if (i >= 0) list2.splice(i, 1);
  }
  /** Runs `fn` with extra names in scope. */
  withNames(names, fn) {
    const added = names.filter((n) => this.addName(n));
    try {
      return fn();
    } finally {
      for (const n of added) this.removeName(n);
    }
  }
  /** If a known name with spaces starts at the current token, returns it and where it ends. */
  matchKnown() {
    if (this.tok.type !== "name") return void 0;
    const local = this.known.get(this.tok.text);
    const shared = this.base.get(this.tok.text);
    if (!local && !shared) return void 0;
    const a = local ? this.matchIn(local) : void 0;
    const b = shared ? this.matchIn(shared) : void 0;
    return a && b ? a.end >= b.end ? a : b : a ?? b;
  }
  matchIn(list2) {
    const src = this.src;
    outer: for (const parts2 of list2) {
      let p = this.tok.start;
      for (let i = 0; i < parts2.length; i++) {
        if (i > 0) {
          const ws = p;
          while (p < src.length && /\s/.test(src[p])) p++;
          if (p === ws) continue outer;
        }
        if (!src.startsWith(parts2[i], p)) continue outer;
        p += parts2[i].length;
      }
      const last = parts2[parts2.length - 1];
      if (p < src.length && NAME_PART.test(src[p]) && NAME_PART.test(last[last.length - 1])) continue;
      return { name: parts2.join(" "), end: p };
    }
    return void 0;
  }
  // ------------------------------------------------------------ lexer
  fail(message, start = this.tok.start, end = this.tok.end) {
    throw new FeelSyntaxError(message, start, Math.max(end, start));
  }
  lex(from) {
    const src = this.src;
    let p = from;
    for (; ; ) {
      while (p < src.length && /\s/.test(src[p])) p++;
      if (src.startsWith("//", p)) {
        while (p < src.length && src[p] !== "\n") p++;
      } else if (src.startsWith("/*", p)) {
        const end = src.indexOf("*/", p + 2);
        if (end < 0) this.fail("The comment is not closed with */", p, src.length);
        p = end + 2;
      } else break;
    }
    if (p >= src.length) return { type: "eof", text: "", start: src.length, end: src.length };
    const c = src[p];
    if (c >= "0" && c <= "9" || c === "." && src[p + 1] >= "0" && src[p + 1] <= "9") {
      const m = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(p, p + 400));
      return { type: "num", text: m[0], value: parseNum(m[0]) ?? Number(m[0]), start: p, end: p + m[0].length };
    }
    if (c === '"') return this.lexString(p, p);
    if (c === "@" && src[p + 1] === '"') {
      const s = this.lexString(p + 1, p);
      return { ...s, type: "temporal" };
    }
    if (NAME_START.test(c)) {
      let e = p + 1;
      while (e < src.length && NAME_PART.test(src[e])) e++;
      return { type: "name", text: src.slice(p, e), start: p, end: e };
    }
    for (const op of OPS) if (src.startsWith(op, p)) return { type: "op", text: op, start: p, end: p + op.length };
    return this.fail(`The character '${c}' is not allowed here`, p, p + 1);
  }
  lexString(quote2, start) {
    const src = this.src;
    let p = quote2 + 1;
    let value = "";
    for (; ; ) {
      if (p >= src.length) this.fail('The text is not closed with a quote (")', start, src.length);
      const c = src[p];
      if (c === '"') break;
      if (c === "\\") {
        const n = src[p + 1];
        const simple = { n: "\n", t: "	", r: "\r", '"': '"', "'": "'", "\\": "\\", "/": "/", b: "\b", f: "\f" };
        if (n in simple) {
          value += simple[n];
          p += 2;
        } else if (n === "u" && /^[0-9a-fA-F]{4}/.test(src.slice(p + 2, p + 6))) {
          value += String.fromCharCode(parseInt(src.slice(p + 2, p + 6), 16));
          p += 6;
        } else if (n === "U" && /^[0-9a-fA-F]{6}/.test(src.slice(p + 2, p + 8))) {
          value += String.fromCodePoint(parseInt(src.slice(p + 2, p + 8), 16));
          p += 8;
        } else {
          value += c;
          p++;
        }
      } else {
        value += c;
        p++;
      }
    }
    return { type: "str", text: src.slice(start, p + 1), value, start, end: p + 1 };
  }
  advance() {
    const prev = this.tok;
    this.tok = this.lex(this.pos);
    this.pos = this.tok.end;
    return prev;
  }
  reset(pos) {
    this.pos = pos;
    this.advance();
  }
  atEnd() {
    return this.tok.type === "eof";
  }
  isOp(text) {
    return this.tok.type === "op" && this.tok.text === text;
  }
  isKw(text) {
    return this.tok.type === "name" && this.tok.text === text;
  }
  eatOp(text) {
    if (this.isOp(text)) {
      this.advance();
      return true;
    }
    return false;
  }
  eatKw(text) {
    if (this.isKw(text)) {
      this.advance();
      return true;
    }
    return false;
  }
  describe() {
    return this.atEnd() ? "the end of the text" : `'${this.tok.text}'`;
  }
  expectOp(text, context) {
    if (!this.eatOp(text)) this.fail(`'${text}' is expected ${context}, but found ${this.describe()}`);
  }
  expectKw(text, context) {
    if (!this.eatKw(text)) this.fail(`'${text}' is expected ${context}, but found ${this.describe()}`);
  }
  // ------------------------------------------------------------ entry points
  parseExpression() {
    if (this.atEnd()) this.fail("The expression is empty");
    const n = this.expression();
    if (!this.atEnd()) this.fail(`Unexpected ${this.describe()} after the end of the expression`);
    return n;
  }
  /** Unary tests: the content of a decision table input cell or of allowed values. */
  parseUnaryTests() {
    const start = this.tok.start;
    if (this.atEnd()) return { type: "any", start: 0, end: this.src.length };
    if (this.isOp("-")) {
      const save = this.tok.start;
      this.advance();
      if (this.atEnd()) return { type: "any", start, end: this.src.length };
      this.reset(save);
    }
    if (this.isKw("not")) {
      const save = this.tok.start;
      this.advance();
      if (this.isOp("(")) {
        this.advance();
        try {
          const tests2 = this.unaryTestList();
          if (this.isOp(")")) {
            this.advance();
            if (this.atEnd()) return { type: "unaryTests", tests: tests2, negate: true, start, end: this.src.length };
          }
        } catch (e) {
          if (!(e instanceof FeelSyntaxError)) throw e;
        }
      }
      this.reset(save);
    }
    const tests = this.unaryTestList();
    if (!this.atEnd()) this.fail(`Unexpected ${this.describe()} after the end of the test`);
    return { type: "unaryTests", tests, negate: false, start, end: this.src.length };
  }
  unaryTestList() {
    const tests = [this.unaryTest()];
    while (this.eatOp(",")) tests.push(this.unaryTest());
    return tests;
  }
  unaryTest(narrow = false) {
    const t = this.tok;
    if (narrow && !(t.type === "op" && ["=", "!="].includes(t.text))) return this.additive();
    if (t.type === "op" && ["<", "<=", ">", ">=", "=", "!="].includes(t.text)) {
      this.advance();
      const expr = this.additive();
      return { type: "unaryCmp", op: t.text, expr, start: t.start, end: expr.end };
    }
    return this.expression();
  }
  // ------------------------------------------------------------ expressions
  expression() {
    if (++this.depth > MAX_DEPTH) this.fail(`The expression is nested too deeply (more than ${MAX_DEPTH} levels)`);
    try {
      return this.orExpr();
    } finally {
      this.depth--;
    }
  }
  orExpr() {
    let left = this.andExpr();
    while (this.isKw("or")) {
      this.advance();
      const right = this.andExpr();
      left = { type: "binary", op: "or", left, right, start: left.start, end: right.end };
    }
    return left;
  }
  andExpr() {
    let left = this.comparison();
    while (this.isKw("and")) {
      this.advance();
      const right = this.comparison();
      left = { type: "binary", op: "and", left, right, start: left.start, end: right.end };
    }
    return left;
  }
  comparison() {
    let left = this.additive();
    for (; ; ) {
      const t = this.tok;
      if (t.type === "op" && ["=", "!=", "<", "<=", ">", ">="].includes(t.text)) {
        this.advance();
        const right = this.additive();
        left = { type: "binary", op: t.text, left, right, start: left.start, end: right.end };
      } else if (this.isKw("between")) {
        this.advance();
        const low = this.additive();
        this.expectKw("and", "after the first value of 'between'");
        const high = this.additive();
        left = { type: "between", expr: left, low, high, start: left.start, end: high.end };
      } else if (this.isKw("in")) {
        this.advance();
        const tests = this.inTests();
        left = { type: "in", expr: left, tests, start: left.start, end: tests[tests.length - 1].end };
      } else if (this.isKw("instance")) {
        this.advance();
        this.expectKw("of", "after 'instance'");
        const of = this.typeNode();
        left = { type: "instanceOf", expr: left, of, start: left.start, end: this.tok.start };
      } else return left;
    }
  }
  inTests() {
    if (this.isOp("(")) {
      const save = this.tok.start;
      try {
        this.advance();
        const tests = this.unaryTestList();
        if (this.eatOp(")")) return tests;
      } catch (e) {
        if (!(e instanceof FeelSyntaxError)) throw e;
      }
      this.reset(save);
    }
    return [this.unaryTest(true)];
  }
  additive() {
    let left = this.multiplicative();
    while (this.isOp("+") || this.isOp("-")) {
      const op = this.advance().text;
      const right = this.multiplicative();
      left = { type: "binary", op, left, right, start: left.start, end: right.end };
    }
    return left;
  }
  multiplicative() {
    let left = this.exponent();
    while (this.isOp("*") || this.isOp("/")) {
      const op = this.advance().text;
      const right = this.exponent();
      left = { type: "binary", op, left, right, start: left.start, end: right.end };
    }
    return left;
  }
  exponent() {
    let left = this.unary();
    while (this.isOp("**")) {
      this.advance();
      const right = this.unary();
      left = { type: "binary", op: "**", left, right, start: left.start, end: right.end };
    }
    return left;
  }
  unary() {
    if (this.isOp("-")) {
      const t = this.advance();
      if (++this.depth > MAX_DEPTH) this.fail(`The expression is nested too deeply (more than ${MAX_DEPTH} levels)`);
      try {
        const expr = this.unary();
        return { type: "neg", expr, start: t.start, end: expr.end };
      } finally {
        this.depth--;
      }
    }
    return this.postfix();
  }
  postfix() {
    const noFilter = this.noFilter;
    this.noFilter = false;
    let node = this.primary();
    for (; ; ) {
      if (this.isOp(".")) {
        this.advance();
        const m = this.matchKnown();
        let name;
        let end;
        if (m) {
          name = m.name;
          end = m.end;
          this.reset(m.end);
        } else if (this.tok.type === "name") {
          name = this.tok.text;
          end = this.tok.end;
          this.advance();
        } else return this.fail(`A name is expected after '.', but found ${this.describe()}`);
        node = { type: "path", expr: node, name, start: node.start, end };
      } else if (this.isOp("[") && !noFilter) {
        this.advance();
        const filter2 = this.expression();
        const end = this.tok.end;
        this.expectOp("]", "to close the filter");
        node = { type: "filter", expr: node, filter: filter2, start: node.start, end };
      } else if (this.isOp("(")) {
        node = this.call(node);
      } else break;
    }
    this.noFilter = noFilter;
    return node;
  }
  call(fn) {
    this.advance();
    const args = [];
    let names;
    if (!this.isOp(")")) {
      for (; ; ) {
        const named = this.namedArgument();
        if (named !== void 0) {
          if (!names) {
            if (args.length) this.fail("Do not mix arguments with a name and arguments without a name");
            names = [];
          }
          names.push(named);
        } else if (names) this.fail("Do not mix arguments with a name and arguments without a name");
        args.push(this.expression());
        if (!this.eatOp(",")) break;
      }
    }
    const end = this.tok.end;
    this.expectOp(")", "to close the argument list");
    return { type: "call", fn, args, ...names ? { names } : {}, start: fn.start, end };
  }
  /** Reads `name :` in front of an argument, if it is there. */
  namedArgument() {
    if (this.tok.type !== "name") return void 0;
    const save = this.tok.start;
    const words = [];
    while (this.tok.type === "name") words.push(this.advance().text);
    if (this.isOp(":") && words.length) {
      this.advance();
      return words.join(" ");
    }
    this.reset(save);
    return void 0;
  }
  /** Reads a new name (it may have spaces) up to one of the stop tokens. */
  newName(stop, what) {
    if (this.tok.type === "str") return String(this.advance().value);
    const words = [];
    const start = this.tok.start;
    let end = start;
    while (!this.atEnd() && !stop(this)) {
      if (this.tok.type !== "name" && this.tok.type !== "num" && !(this.tok.type === "op" && ["+", "-", "*", "/", "."].includes(this.tok.text)))
        this.fail(`${this.describe()} is not allowed in ${what}`);
      end = this.tok.end;
      words.push(this.advance().text);
    }
    if (!words.length) this.fail(`${what[0].toUpperCase()}${what.slice(1)} is expected here, but found ${this.describe()}`);
    return normalizeName(this.src.slice(start, end));
  }
  primary() {
    const t = this.tok;
    switch (t.type) {
      case "eof":
        return this.fail("A value is expected here, but the text ends");
      case "num":
        this.advance();
        return { type: "num", value: t.value, start: t.start, end: t.end };
      case "str":
        this.advance();
        return { type: "str", value: t.value, start: t.start, end: t.end };
      case "temporal":
        this.advance();
        return { type: "temporal", value: t.value, start: t.start, end: t.end };
      case "name": {
        const m = this.matchKnown();
        if (m) {
          this.reset(m.end);
          return { type: "name", name: m.name, start: t.start, end: m.end };
        }
        switch (t.text) {
          case "true":
          case "false":
            this.advance();
            return { type: "bool", value: t.text === "true", start: t.start, end: t.end };
          case "null":
            this.advance();
            return { type: "null", start: t.start, end: t.end };
          case "if":
            return this.ifExpr();
          case "for":
            return this.forExpr();
          case "some":
          case "every":
            return this.quantified();
          case "function":
            return this.functionLiteral();
          case "then":
          case "else":
          case "in":
          case "return":
          case "satisfies":
          case "and":
          case "or":
          case "between":
          case "instance":
          case "of":
          case "external":
            return this.fail(`A value is expected here, but found the keyword '${t.text}'`);
        }
        this.advance();
        return { type: "name", name: t.text, start: t.start, end: t.end };
      }
    }
    switch (t.text) {
      case "(": {
        this.advance();
        const first = this.expression();
        if (this.isOp("..")) return this.rangeRest(t.start, first, false);
        this.expectOp(")", "to close '('");
        return first;
      }
      case "[": {
        this.advance();
        if (this.isOp("]")) {
          const end2 = this.advance().end;
          return { type: "list", items: [], start: t.start, end: end2 };
        }
        const first = this.expression();
        if (this.isOp("..")) return this.rangeRest(t.start, first, true);
        const items = [first];
        while (this.eatOp(",")) items.push(this.expression());
        const end = this.tok.end;
        this.expectOp("]", "to close the list");
        return { type: "list", items, start: t.start, end };
      }
      case "]": {
        this.advance();
        const first = this.expression();
        if (!this.isOp("..")) this.fail(`'..' is expected in the range, but found ${this.describe()}`);
        return this.rangeRest(t.start, first, false);
      }
      case "{":
        return this.contextLiteral();
      case "=":
      case "!=":
      case "<":
      case "<=":
      case ">":
      case ">=": {
        this.advance();
        const expr = this.additive();
        return { type: "unaryCmp", op: t.text, expr, start: t.start, end: expr.end };
      }
    }
    return this.fail(`A value is expected here, but found ${this.describe()}`);
  }
  rangeRest(start, low, lowInclusive) {
    this.advance();
    this.noFilter = true;
    const high = this.additive();
    this.noFilter = false;
    const t = this.tok;
    let highInclusive;
    if (this.isOp("]")) highInclusive = true;
    else if (this.isOp(")") || this.isOp("[")) highInclusive = false;
    else return this.fail(`']' or ')' is expected to close the range, but found ${this.describe()}`);
    this.advance();
    return { type: "range", low, high, lowInclusive, highInclusive, start, end: t.end };
  }
  contextLiteral() {
    const start = this.advance().start;
    const entries = [];
    const added = [];
    try {
      if (!this.isOp("}")) {
        for (; ; ) {
          const key = this.newName((p) => p.isOp(":"), "a context key");
          this.expectOp(":", "after the context key");
          const value = this.expression();
          entries.push({ key, value });
          if (this.addName(key)) added.push(key);
          if (!this.eatOp(",")) break;
        }
      }
      const end = this.tok.end;
      this.expectOp("}", "to close the context");
      return { type: "context", entries, start, end };
    } finally {
      for (const n of added) this.removeName(n);
    }
  }
  ifExpr() {
    const start = this.advance().start;
    const cond = this.expression();
    this.expectKw("then", "after the condition of 'if'");
    const then = this.expression();
    this.expectKw("else", "('if' always needs an 'else' part)");
    const els = this.expression();
    return { type: "if", cond, then, else: els, start, end: els.end };
  }
  iterators() {
    const list2 = [];
    const added = [];
    try {
      for (; ; ) {
        const name = this.newName((p) => p.isKw("in"), "a variable name");
        this.expectKw("in", "after the variable name");
        const first = this.expression();
        const it = { name, in: first };
        if (this.eatOp("..")) it.to = this.expression();
        list2.push(it);
        if (this.addName(name)) added.push(name);
        if (!this.eatOp(",")) break;
      }
    } finally {
      for (const n of added) this.removeName(n);
    }
    return list2;
  }
  forExpr() {
    const start = this.advance().start;
    const iterators = this.iterators();
    this.expectKw("return", "after the list of 'for'");
    const body = this.withNames(iterators.map((i) => i.name), () => this.expression());
    return { type: "for", iterators, body, start, end: body.end };
  }
  quantified() {
    const t = this.advance();
    const iterators = this.iterators();
    this.expectKw("satisfies", `after the list of '${t.text}'`);
    const body = this.withNames(iterators.map((i) => i.name), () => this.expression());
    return { type: "quantified", every: t.text === "every", iterators, body, start: t.start, end: body.end };
  }
  functionLiteral() {
    const start = this.advance().start;
    this.expectOp("(", "after 'function'");
    const params = [];
    if (!this.isOp(")")) {
      for (; ; ) {
        const name = this.newName((p) => p.isOp(":") || p.isOp(",") || p.isOp(")"), "a parameter name");
        const param = { name };
        if (this.eatOp(":")) param.type = this.typeNode();
        params.push(param);
        if (!this.eatOp(",")) break;
      }
    }
    this.expectOp(")", "to close the parameter list");
    const external = this.eatKw("external");
    const body = this.withNames(params.map((p) => p.name), () => this.expression());
    return { type: "function", params, body, external, start, end: body.end };
  }
  typeNode() {
    const m = this.matchKnown();
    if (m) {
      this.reset(m.end);
      return { kind: "named", name: m.name };
    }
    if (this.tok.type !== "name") this.fail(`A type name is expected here, but found ${this.describe()}`);
    const name = this.advance().text;
    if (this.isOp("<") && (name === "list" || name === "range" || name === "context" || name === "function")) {
      this.advance();
      if (name === "list" || name === "range") {
        const of = this.typeNode();
        this.expectOp(">", `to close ${name}<`);
        return { kind: name, of };
      }
      if (name === "context") {
        const fields = [];
        for (; ; ) {
          const field = this.newName((p) => p.isOp(":"), "a field name");
          this.expectOp(":", "after the field name");
          fields.push({ name: field, type: this.typeNode() });
          if (!this.eatOp(",")) break;
        }
        this.expectOp(">", "to close context<");
        return { kind: "context", fields };
      }
      const params = [];
      if (!this.isOp(">")) {
        for (; ; ) {
          params.push(this.typeNode());
          if (!this.eatOp(",")) break;
        }
      }
      this.expectOp(">", "to close function<");
      this.expectOp("->", "after the parameter types");
      return { kind: "function", params, result: this.typeNode() };
    }
    let full = name;
    while (this.isOp(".")) {
      this.advance();
      if (this.tok.type !== "name") this.fail(`A type name is expected after '.', but found ${this.describe()}`);
      full += "." + this.advance().text;
    }
    return { kind: "named", name: full };
  }
};

// ../engine/src/feel/values.ts
var FeelDate = class {
  constructor(year, month, day) {
    this.year = year;
    this.month = month;
    this.day = day;
  }
  toString() {
    return `${padYear(this.year)}-${pad2(this.month)}-${pad2(this.day)}`;
  }
};
var FeelTime = class {
  /** offset: seconds east of UTC, or null for a local time. zone: IANA zone name, or null. */
  constructor(hour, minute, second, offset = null, zone = null) {
    this.hour = hour;
    this.minute = minute;
    this.second = second;
    this.offset = offset;
    this.zone = zone;
  }
  toString() {
    return formatClock(this.hour, this.minute, this.second) + formatZone(this.offset, this.zone);
  }
};
var FeelDateTime = class {
  constructor(year, month, day, hour = 0, minute = 0, second = 0, offset = null, zone = null) {
    this.year = year;
    this.month = month;
    this.day = day;
    this.hour = hour;
    this.minute = minute;
    this.second = second;
    this.offset = offset;
    this.zone = zone;
  }
  toString() {
    return `${padYear(this.year)}-${pad2(this.month)}-${pad2(this.day)}T${formatClock(this.hour, this.minute, this.second)}${formatZone(this.offset, this.zone)}`;
  }
};
var FeelYMDuration = class {
  constructor(months) {
    this.months = months;
  }
  toString() {
    const m = Math.abs(this.months);
    const y = Math.floor(m / 12);
    const r = m % 12;
    return (this.months < 0 ? "-" : "") + "P" + (y ? `${y}Y` : "") + (r || !y ? `${r}M` : "");
  }
};
var FeelDTDuration = class {
  constructor(seconds) {
    this.seconds = seconds;
  }
  toString() {
    let s = Math.abs(this.seconds);
    const d = Math.floor(s / 86400);
    s -= d * 86400;
    const h2 = Math.floor(s / 3600);
    s -= h2 * 3600;
    const mi = Math.floor(s / 60);
    s = roundNumber(s - mi * 60);
    let out = (this.seconds < 0 ? "-" : "") + "P" + (d ? `${d}D` : "");
    if (h2 || mi || s || !d) out += "T" + (h2 ? `${h2}H` : "") + (mi ? `${mi}M` : "") + (s || !h2 && !mi && !d ? `${s}S` : "");
    return out;
  }
};
var FeelRange = class {
  /**
   * A null end means "no limit on this side" (for example `> 5` has no high end).
   * `form` tells how the range was written when that changes what it means: '=' and '!=' for the tests
   * `= 5` and `!= 5` used as a value, and 'null' for a range written with null as an end, such as
   * `[1..null]`. Such a range has an end that is not known, so no value is known to be inside it.
   */
  constructor(low, lowInclusive, high, highInclusive, form = "") {
    this.low = low;
    this.lowInclusive = lowInclusive;
    this.high = high;
    this.highInclusive = highInclusive;
    this.form = form;
  }
  toString() {
    if (this.form === "=" || this.form === "!=") return `${this.form} ${formatValue(this.low)}`;
    if (this.form === "null") return `${this.lowInclusive ? "[" : "("}${formatValue(this.low)}..${formatValue(this.high)}${this.highInclusive ? "]" : ")"}`;
    if (this.low === null && this.high !== null) return `${this.highInclusive ? "<=" : "<"} ${formatValue(this.high)}`;
    if (this.high === null && this.low !== null) return `${this.lowInclusive ? ">=" : ">"} ${formatValue(this.low)}`;
    return `${this.lowInclusive ? "[" : "("}${formatValue(this.low)}..${formatValue(this.high)}${this.highInclusive ? "]" : ")"}`;
  }
};
var FeelFunction = class {
  constructor(name, parameters, invoke) {
    this.name = name;
    this.parameters = parameters;
    this.invoke = invoke;
  }
  toString() {
    return `function ${this.name}(${this.parameters.join(", ")})`;
  }
};
function roundNumber(x) {
  if (!Number.isFinite(x)) return x;
  if (Number.isInteger(x) && Math.abs(x) < 9007199254740992) return x;
  return Number(x.toPrecision(15));
}
function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}
function padYear(y) {
  const a = Math.abs(y);
  return (y < 0 ? "-" : "") + (a < 1e3 ? String(a).padStart(4, "0") : String(a));
}
function formatClock(h2, m, s) {
  const whole = Math.floor(s);
  const frac = Number((s - whole).toFixed(9));
  return `${pad2(h2)}:${pad2(m)}:${pad2(whole)}${frac ? String(frac).slice(1) : ""}`;
}
function formatOffset(offset) {
  if (offset === 0) return "Z";
  const a = Math.abs(offset);
  const h2 = Math.floor(a / 3600);
  const m = Math.floor(a % 3600 / 60);
  const s = a % 60;
  return `${offset < 0 ? "-" : "+"}${pad2(h2)}:${pad2(m)}${s ? ":" + pad2(s) : ""}`;
}
function formatZone(offset, zone) {
  if (zone) return `@${zone}`;
  return offset === null ? "" : formatOffset(offset);
}
function daysFromCivil(y, m, d) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function civilFromDays(z) {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: y + (month <= 2 ? 1 : 0), month, day };
}
function isLeapYear(y) {
  return y % 4 === 0 && y % 100 !== 0 || y % 400 === 0;
}
function daysInMonth(y, m) {
  return m === 2 ? isLeapYear(y) ? 29 : 28 : [4, 6, 9, 11].includes(m) ? 30 : 31;
}
function isValidDate(y, m, d) {
  return Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d) && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}
function zoneOffset(zone, localSeconds2, atInstant = false) {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric"
    });
    const offsetAt = (utcSeconds) => {
      const parts2 = {};
      let beforeChrist = false;
      for (const p of fmt.formatToParts(new Date(utcSeconds * 1e3))) {
        if (p.type === "era") beforeChrist = p.value.startsWith("B");
        else if (p.type !== "literal") parts2[p.type] = Number(p.value);
      }
      if (beforeChrist) parts2.year = 1 - parts2.year;
      const local = daysFromCivil(parts2.year, parts2.month, parts2.day) * 86400 + parts2.hour % 24 * 3600 + parts2.minute * 60 + parts2.second;
      return local - Math.floor(utcSeconds);
    };
    if (atInstant) return offsetAt(localSeconds2);
    let offset = offsetAt(localSeconds2);
    offset = offsetAt(localSeconds2 - offset);
    return offset;
  } catch {
    return null;
  }
}
function localSeconds(v) {
  const days = daysFromCivil(v.year, v.month, v.day);
  return v instanceof FeelDateTime ? days * 86400 + v.hour * 3600 + v.minute * 60 + v.second : days * 86400;
}
function offsetOf(v) {
  if (v.zone) {
    const local = v instanceof FeelDateTime ? localSeconds(v) : v.hour * 3600 + v.minute * 60 + v.second + 86400 * 365 * 30;
    return zoneOffset(v.zone, Math.floor(local)) ?? 0;
  }
  return v.offset ?? 0;
}
function epochSeconds(v) {
  return v instanceof FeelDateTime ? localSeconds(v) - offsetOf(v) : localSeconds(v);
}
function dateTimeFromLocalSeconds(total, offset, zone) {
  const days = Math.floor(total / 86400);
  let rest = roundNumber(total - days * 86400);
  const c = civilFromDays(days);
  const h2 = Math.floor(rest / 3600);
  rest -= h2 * 3600;
  const mi = Math.floor(rest / 60);
  return new FeelDateTime(c.year, c.month, c.day, h2, mi, roundNumber(rest - mi * 60), offset, zone);
}
function timeSeconds(t) {
  return t.hour * 3600 + t.minute * 60 + t.second;
}
function timeFromSeconds(total, offset, zone) {
  let s = roundNumber((total % 86400 + 86400) % 86400);
  const h2 = Math.floor(s / 3600);
  s -= h2 * 3600;
  const mi = Math.floor(s / 60);
  return new FeelTime(h2, mi, roundNumber(s - mi * 60), offset, zone);
}
var DATE_RE = /^(-?(?:\d{4}|[1-9]\d{4,8}))-(\d{2})-(\d{2})$/;
var TIME_RE = /^(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2}(?::\d{2})?|@[A-Za-z0-9_+\-/]+)?$/;
var DURATION_RE = /^(-)?P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d*)?)S)?)?$/;
function parseDate(s) {
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return isValidDate(y, mo, d) && Math.abs(y) <= 999999999 ? new FeelDate(y, mo, d) : null;
}
function parseTime(s) {
  const m = TIME_RE.exec(s);
  if (!m) return null;
  const h2 = Number(m[1]);
  const mi = Number(m[2]);
  const sec = Number(m[3]) + (m[4] ? Number(m[4]) : 0);
  if (h2 > 23 || mi > 59 || sec >= 60) return null;
  let offset = null;
  let zone = null;
  const z = m[5];
  if (z) {
    if (z === "Z") offset = 0;
    else if (z[0] === "@") {
      zone = z.slice(1);
      if (zoneOffset(zone, 0) === null) return null;
    } else {
      const p = z.slice(1).split(":").map(Number);
      if (p[0] > 18 || p[1] > 59) return null;
      offset = (z[0] === "-" ? -1 : 1) * (p[0] * 3600 + p[1] * 60 + (p[2] ?? 0));
    }
  }
  return new FeelTime(h2, mi, sec, offset, zone);
}
function parseDateTime(s) {
  const i = s.indexOf("T");
  if (i < 0) {
    const d2 = parseDate(s);
    return d2 ? new FeelDateTime(d2.year, d2.month, d2.day) : null;
  }
  let d = parseDate(s.slice(0, i));
  let rest = s.slice(i + 1);
  if (d && /^24:00:00(\.0+)?/.test(rest)) {
    const c = civilFromDays(daysFromCivil(d.year, d.month, d.day) + 1);
    d = new FeelDate(c.year, c.month, c.day);
    rest = "00" + rest.slice(2);
  }
  const t = parseTime(rest);
  return d && t ? new FeelDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone) : null;
}
function parseDuration(s) {
  const m = DURATION_RE.exec(s);
  if (!m || s === "P" || s === "-P" || s.endsWith("T")) return null;
  const sign = m[1] ? -1 : 1;
  const hasYM = m[2] !== void 0 || m[3] !== void 0;
  const hasDT = m[4] !== void 0 || m[5] !== void 0 || m[6] !== void 0 || m[7] !== void 0;
  if (hasYM && hasDT) return null;
  if (hasYM) return new FeelYMDuration(sign * (Number(m[2] ?? 0) * 12 + Number(m[3] ?? 0)));
  if (hasDT) return new FeelDTDuration(sign * (Number(m[4] ?? 0) * 86400 + Number(m[5] ?? 0) * 3600 + Number(m[6] ?? 0) * 60 + Number(m[7] ?? 0)));
  return null;
}
function typeOf(v) {
  if (v === null || v === void 0) return "null";
  switch (typeof v) {
    case "boolean":
      return "boolean";
    case "number":
      return "number";
    case "string":
      return "string";
  }
  if (Array.isArray(v)) return "list";
  if (v instanceof FeelDecimal) return "number";
  if (v instanceof FeelDate) return "date";
  if (v instanceof FeelTime) return "time";
  if (v instanceof FeelDateTime) return "date and time";
  if (v instanceof FeelYMDuration) return "years and months duration";
  if (v instanceof FeelDTDuration) return "days and time duration";
  if (v instanceof FeelRange) return "range";
  if (v instanceof FeelFunction) return "function";
  return "context";
}
function isContext(v) {
  return typeOf(v) === "context";
}
function feelEquals(a, b) {
  const ta = typeOf(a);
  const tb = typeOf(b);
  if (ta === "null" || tb === "null") return ta === tb;
  if (ta !== tb) return null;
  switch (ta) {
    case "number":
      return numCompare(a, b) === 0;
    case "boolean":
    case "string":
      return a === b;
    case "list": {
      const la = a;
      const lb = b;
      if (la.length !== lb.length) return false;
      for (let i = 0; i < la.length; i++) if (feelEquals(la[i], lb[i]) !== true) return false;
      return true;
    }
    case "context": {
      const ca = a;
      const cb = b;
      const ka = Object.keys(ca);
      if (ka.length !== Object.keys(cb).length) return false;
      for (const k of ka) if (!(k in cb) || feelEquals(ca[k], cb[k]) !== true) return false;
      return true;
    }
    case "range": {
      const ra = a;
      const rb = b;
      return ra.form === rb.form && ra.lowInclusive === rb.lowInclusive && ra.highInclusive === rb.highInclusive && feelEquals(ra.low, rb.low) === true && feelEquals(ra.high, rb.high) === true;
    }
    case "function":
      return a === b;
    case "time":
    case "date and time": {
      const c = feelCompare(a, b);
      if (c === null || c === 0) return c === null ? null : true;
      const ms = (v) => (v instanceof FeelDateTime ? epochSeconds(v) : timeSeconds(v) - offsetOf(v)) * 1e3;
      return Math.abs(c) < 1e-3 && Math.floor(ms(a) + 1e-3) === Math.floor(ms(b) + 1e-3);
    }
    default: {
      const c = feelCompare(a, b);
      return c === null ? null : c === 0;
    }
  }
}
function feelCompare(a, b) {
  const ta = typeOf(a);
  if (ta !== typeOf(b)) return null;
  switch (ta) {
    case "number":
      return numCompare(a, b);
    case "string":
      return a === b ? 0 : a < b ? -1 : 1;
    case "boolean":
      return null;
    case "date":
      return epochSeconds(a) - epochSeconds(b);
    case "date and time":
      return epochSeconds(a) - epochSeconds(b);
    case "time": {
      const x = a;
      const y = b;
      return timeSeconds(x) - offsetOf(x) - (timeSeconds(y) - offsetOf(y));
    }
    case "years and months duration":
      return a.months - b.months;
    case "days and time duration":
      return a.seconds - b.seconds;
  }
  return null;
}
function rangeIncludes(r, v) {
  if (v === null || r.form === "null") return null;
  if (r.form === "!=") {
    const eq = feelEquals(v, r.low);
    return eq === null ? null : !eq;
  }
  if (r.low !== null) {
    const c = feelCompare(v, r.low);
    if (c === null) return null;
    if (c < 0 || c === 0 && !r.lowInclusive) return false;
  }
  if (r.high !== null) {
    const c = feelCompare(v, r.high);
    if (c === null) return null;
    if (c > 0 || c === 0 && !r.highInclusive) return false;
  }
  return true;
}
var NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
function formatNumber(n) {
  if (typeof n === "number" && !Number.isFinite(n)) return String(n);
  return numToString(n);
}
function formatValue(v) {
  switch (typeOf(v)) {
    case "null":
      return "null";
    case "boolean":
      return String(v);
    case "number":
      return formatNumber(v);
    case "string":
      return JSON.stringify(v);
    case "list":
      return `[${v.map(formatValue).join(", ")}]`;
    case "context": {
      const c = v;
      return `{${Object.keys(c).map((k) => `${NAME_RE.test(k) ? k : JSON.stringify(k)}: ${formatValue(c[k])}`).join(", ")}}`;
    }
    case "date":
      return `date("${v}")`;
    case "time":
      return `time("${v}")`;
    case "date and time":
      return `date and time("${v}")`;
    case "years and months duration":
    case "days and time duration":
      return `duration("${v}")`;
    default:
      return String(v);
  }
}
function valueToString(v) {
  const t = typeOf(v);
  if (t === "string") return v;
  if (t === "date" || t === "time" || t === "date and time" || t === "years and months duration" || t === "days and time duration") return String(v);
  return formatValue(v);
}
function toJson(v) {
  switch (typeOf(v)) {
    case "null":
      return null;
    case "number":
      return v instanceof FeelDecimal ? v.toNumber() : v;
    case "boolean":
    case "string":
      return v;
    case "list":
      return v.map(toJson);
    case "context": {
      const out = {};
      const c = v;
      for (const k of Object.keys(c)) out[k] = toJson(c[k]);
      return out;
    }
    default:
      return String(v);
  }
}
function fromJson(v) {
  if (v === null || v === void 0) return null;
  switch (typeof v) {
    case "boolean":
    case "string":
      return v;
    case "number":
      return Number.isFinite(v) ? v : null;
    case "bigint":
      return Number(v);
    case "function":
      return null;
  }
  if (Array.isArray(v)) return v.map(fromJson);
  if (v instanceof FeelDecimal || v instanceof FeelDate || v instanceof FeelTime || v instanceof FeelDateTime || v instanceof FeelYMDuration || v instanceof FeelDTDuration || v instanceof FeelRange || v instanceof FeelFunction)
    return v;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : dateTimeFromLocalSeconds(v.getTime() / 1e3, 0, null);
  }
  const out = {};
  for (const k of Object.keys(v)) out[k] = fromJson(v[k]);
  return out;
}

// ../engine/src/feel/builtins.ts
var isNum2 = (v) => typeof v === "number";
var isStr = (v) => typeof v === "string";
var isInt = (v) => typeof v === "number" && Number.isInteger(v);
var show = (v) => `${formatValue(v).slice(0, 40)} (${typeOf(v)})`;
function bad(rt, name, message) {
  return rt.warn("BAD_ARGUMENT", `${name}: ${message}`);
}
function typed(name, kinds, fn, min = kinds.length) {
  return (a, rt) => {
    if (a.length < min) return bad(rt, name, `needs ${min} argument${min === 1 ? "" : "s"}, but got ${a.length}.`);
    for (let i = 0; i < kinds.length && i < a.length; i++) {
      const want = kinds[i];
      if (!want) continue;
      const v = a[i];
      if (v === null) {
        if (i < min) return null;
        continue;
      }
      let t = typeOf(v);
      if (want !== "list" && want !== "any" && Array.isArray(v) && v.length === 1) {
        a = a.slice();
        a[i] = v[0];
        t = typeOf(a[i]);
      } else if (want === "list" && t !== "list") {
        a = a.slice();
        a[i] = [v];
        t = "list";
      }
      if (want === "integer" && t === "number" && !isInt(a[i])) {
        a = a.slice();
        a[i] = Math.trunc(numToNumber(a[i]));
      }
      const x = a[i];
      const ok = want === "integer" ? isInt(x) : want === "date" ? t === "date" || t === "date and time" : want === "any" ? true : t === want;
      if (!ok) return bad(rt, name, `argument ${i + 1} must be ${want === "integer" ? "a whole number" : `of type ${want}`}, but it is ${show(v)}.`);
    }
    const plain2 = a.map((v, i) => v instanceof FeelDecimal && kinds[i] === "number" ? v.toNumber() : v);
    for (let i = 0; i < plain2.length; i++) {
      const p = plain2[i];
      if (a[i] instanceof FeelDecimal && typeof p === "number" && (!Number.isFinite(p) || p === 0))
        return bad(rt, name, `argument ${i + 1} (${show(a[i])}) is too large or too small for this function.`);
    }
    return fn(plain2, rt);
  };
}
var listArg = (a) => a.length === 1 && Array.isArray(a[0]) ? a[0] : a;
function numbers(name, a, rt) {
  const list2 = listArg(a);
  for (const v of list2) {
    if (!isNum(v)) {
      if (v !== null) bad(rt, name, `all items must be numbers, but one is ${show(v)}.`);
      else bad(rt, name, "one item of the list is null.");
      return null;
    }
  }
  return list2;
}
function fold(list2, start, step) {
  let total = start;
  for (const n of list2) {
    if (total === null) return null;
    total = step(total, n);
  }
  return total;
}
var rounding = (name, mode, scaleOptional) => ({
  params: [["n", "scale"]],
  fn: (a, rt) => {
    const n = a[0] ?? null;
    const scale = a[1] ?? null;
    if (n === null || scale === null && !scaleOptional) return a.length < (scaleOptional ? 1 : 2) ? bad(rt, name, `needs ${scaleOptional ? 1 : 2} argument${scaleOptional ? "" : "s"}, but got ${a.length}.`) : null;
    if (a.length >= 2 && scale === null) return null;
    if (!isNum(n)) return bad(rt, name, `argument 1 must be of type number, but it is ${show(n)}.`);
    if (scale !== null && (!isNum(scale) || numToNumber(scale) < -6111 || numToNumber(scale) > 6176)) return bad(rt, name, `argument 2 must be a whole number between -6111 and 6176, but it is ${show(scale)}.`);
    return numRound(n, scale === null ? 0 : Math.trunc(numToNumber(scale)), mode);
  }
});
function toRegExp(rt, name, pattern, flags, global) {
  let f = global ? "gu" : "u";
  let free = false;
  if (isStr(flags)) {
    for (const c of flags) {
      if (c === "i" || c === "s" || c === "m") f += c;
      else if (c === "x") free = true;
      else if (c !== "q") return bad(rt, name, `the flag "${c}" is not known. Use i, s, m or x.`);
    }
  }
  const p = isStr(flags) && flags.includes("q") ? pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : fromXPath(pattern, free);
  if (p === null) return bad(rt, name, `the pattern "${pattern}" is not a valid regular expression.`);
  try {
    return new RegExp(p, f);
  } catch {
    try {
      return new RegExp(p, f.replace("u", ""));
    } catch (e) {
      return bad(rt, name, `the pattern "${pattern}" is not a valid regular expression.`);
    }
  }
}
var BLOCKS = {
  BasicLatin: "\\u0000-\\u007F",
  "Latin-1Supplement": "\\u0080-\\u00FF",
  "LatinExtended-A": "\\u0100-\\u017F",
  "LatinExtended-B": "\\u0180-\\u024F",
  IPAExtensions: "\\u0250-\\u02AF",
  Greek: "\\u0370-\\u03FF",
  GreekandCoptic: "\\u0370-\\u03FF",
  Cyrillic: "\\u0400-\\u04FF",
  Armenian: "\\u0530-\\u058F",
  Hebrew: "\\u0590-\\u05FF",
  Arabic: "\\u0600-\\u06FF",
  Devanagari: "\\u0900-\\u097F",
  Thai: "\\u0E00-\\u0E7F",
  GeneralPunctuation: "\\u2000-\\u206F",
  CurrencySymbols: "\\u20A0-\\u20CF",
  Hiragana: "\\u3040-\\u309F",
  Katakana: "\\u30A0-\\u30FF",
  CJKUnifiedIdeographs: "\\u4E00-\\u9FFF"
};
function fromXPath(pattern, free) {
  const s = Array.from(pattern);
  let i = 0;
  let out = "";
  const open = [];
  let groups = 0;
  const closed = /* @__PURE__ */ new Set();
  const digit = (c) => c !== void 0 && c >= "0" && c <= "9";
  const escape = (inClass) => {
    if (free && !inClass) while (s[i + 1] !== void 0 && /\s/.test(s[i + 1])) s.splice(i + 1, 1);
    const c = s[i + 1];
    if (c === void 0) return null;
    if (digit(c)) {
      if (inClass || c === "0") return null;
      let n = Number(c);
      i += 2;
      while (digit(s[i]) && closed.has(n * 10 + Number(s[i]))) n = n * 10 + Number(s[i++]);
      return closed.has(n) ? `(?:\\${n})` : null;
    }
    if (c === "p" || c === "P") {
      if (s[i + 2] !== "{") return null;
      const end = s.indexOf("}", i);
      if (end < 0) return null;
      let prop = s.slice(i + 3, end).join("");
      if (free) prop = prop.replace(/\s+/g, "");
      if (/\s/.test(prop)) return null;
      i = end + 1;
      if (prop.startsWith("Is")) {
        const block = BLOCKS[prop.slice(2)];
        if (!block) return null;
        if (inClass) return c === "p" ? block : null;
        return `[${c === "P" ? "^" : ""}${block}]`;
      }
      return `\\${c}{${prop}}`;
    }
    i += 2;
    const nameChars = c === "i" || c === "I" ? "\\p{L}_:" : "\\p{L}\\p{N}._:\\-";
    if (c === "i" || c === "c") return inClass ? nameChars : `[${nameChars}]`;
    if (c === "I" || c === "C") return inClass ? null : `[^${nameChars}]`;
    if (c === "-") return inClass ? "\\-" : "-";
    return "\\" + c;
  };
  const charClass = () => {
    i++;
    let body = "";
    if (s[i] === "^") {
      body = "^";
      i++;
    }
    for (; ; ) {
      const c = s[i];
      if (c === void 0) return null;
      if (c === "]") {
        i++;
        return `[${body}]`;
      }
      if (c === "-" && s[i + 1] === "[") {
        i++;
        const away = charClass();
        if (away === null || s[i] !== "]") return null;
        i++;
        return `(?:(?!${away})[${body}])`;
      }
      if (c === "\\") {
        const e = escape(true);
        if (e === null) return null;
        body += e;
      } else {
        body += c === "[" ? "\\[" : c;
        i++;
      }
    }
  };
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const e = escape(false);
      if (e === null) return null;
      out += e;
    } else if (c === "[") {
      const k = charClass();
      if (k === null) return null;
      out += k;
    } else if (c === "(") {
      open.push(s[i + 1] === "?" ? 0 : ++groups);
      out += c;
      i++;
    } else if (c === ")") {
      const g = open.pop();
      if (g) closed.add(g);
      out += c;
      i++;
    } else if (free && /\s/.test(c)) {
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}
var chars = (s) => Array.from(s);
function toDate(v) {
  if (v instanceof FeelDate) return v;
  if (v instanceof FeelDateTime) return new FeelDate(v.year, v.month, v.day);
  return null;
}
var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var weekday = (d) => ((daysFromCivil(d.year, d.month, d.day) + 3) % 7 + 7) % 7 + 1;
var dayOfYear = (d) => daysFromCivil(d.year, d.month, d.day) - daysFromCivil(d.year, 1, 1) + 1;
function weekOfYear(d) {
  const days = daysFromCivil(d.year, d.month, d.day);
  const thursday = days - (weekday(d) - 1) + 3;
  const y = civilFromDays(thursday).year;
  return Math.floor((thursday - daysFromCivil(y, 1, 1)) / 7) + 1;
}
var R = (v) => v instanceof FeelRange;
function rangeFn(name, fn) {
  return {
    params: [["a", "b"], ["point", "range"], ["range", "point"], ["range1", "range2"], ["point1", "point2"]],
    fn: (a, rt) => {
      if (a.length < 2 || a[0] === null || a[1] === null) return null;
      class Incomparable extends Error {
      }
      const cmp = (x, y) => {
        const c = feelCompare(x, y);
        if (c === null) throw new Incomparable();
        return c;
      };
      try {
        const r = fn(a[0], a[1], (x, y) => cmp(x, y) < 0, (x, y) => cmp(x, y) === 0);
        if (r === void 0) return bad(rt, name, `cannot be used on ${show(a[0])} and ${show(a[1])}.`);
        return r;
      } catch (e) {
        if (e instanceof Incomparable) return bad(rt, name, `cannot compare ${show(a[0])} with ${show(a[1])}.`);
        throw e;
      }
    }
  };
}
var before = (a, b, lt, eq) => {
  if (R(a) && R(b)) return lt(a.high, b.low) || eq(a.high, b.low) && (!a.highInclusive || !b.lowInclusive);
  if (R(a)) return lt(a.high, b) || eq(a.high, b) && !a.highInclusive;
  if (R(b)) return lt(a, b.low) || eq(a, b.low) && !b.lowInclusive;
  return lt(a, b);
};
var flip = (fn) => (a, b, lt, eq) => fn(b, a, lt, eq);
var meets = (a, b, _lt, eq) => R(a) && R(b) ? a.highInclusive && b.lowInclusive && eq(a.high, b.low) : void 0;
var overlapsBefore = (a, b, lt, eq) => R(a) && R(b) ? (lt(a.low, b.low) || eq(a.low, b.low) && a.lowInclusive && !b.lowInclusive) && (lt(b.low, a.high) || eq(a.high, b.low) && a.highInclusive && b.lowInclusive) && (lt(a.high, b.high) || eq(a.high, b.high) && (!a.highInclusive || b.highInclusive)) : void 0;
var finishes = (a, b, lt, eq) => {
  if (!R(b)) return void 0;
  if (!R(a)) return b.highInclusive && eq(a, b.high);
  return a.highInclusive === b.highInclusive && eq(a.high, b.high) && (lt(b.low, a.low) || eq(a.low, b.low) && (!a.lowInclusive || b.lowInclusive));
};
var includes = (a, b, lt, eq) => {
  if (!R(a)) return void 0;
  if (!R(b)) return rangeIncludes(a, b) === true;
  return (lt(a.low, b.low) || eq(a.low, b.low) && (a.lowInclusive || !b.lowInclusive)) && (lt(b.high, a.high) || eq(a.high, b.high) && (a.highInclusive || !b.highInclusive));
};
var starts = (a, b, lt, eq) => {
  if (!R(b)) return void 0;
  if (!R(a)) return b.lowInclusive && eq(a, b.low);
  return a.lowInclusive === b.lowInclusive && eq(a.low, b.low) && (lt(a.high, b.high) || eq(a.high, b.high) && (!a.highInclusive || b.highInclusive));
};
var B = {
  // ---- conversion
  date: {
    params: [["from"], ["year", "month", "day"]],
    fn: (a, rt) => {
      if (a.length >= 3) {
        if (a[0] === null || a[1] === null || a[2] === null) return null;
        if (!isInt(a[0]) || !isInt(a[1]) || !isInt(a[2]) || !isValidDate(a[0], a[1], a[2]) || Math.abs(a[0]) > 999999999)
          return bad(rt, "date", `${a.map((x) => formatValue(x)).join(", ")} is not a valid year, month and day.`);
        return new FeelDate(a[0], a[1], a[2]);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseDate(v) ?? bad(rt, "date", `"${v}" is not a valid date. Write it as "2026-01-31".`);
      return toDate(v) ?? bad(rt, "date", `cannot make a date from ${show(v)}.`);
    }
  },
  time: {
    params: [["from"], ["hour", "minute", "second", "offset"]],
    fn: (a, rt) => {
      if (a.length >= 3) {
        if (a[0] === null || a[1] === null || a[2] === null) return null;
        const off = a[3] ?? null;
        if (!isInt(a[0]) || !isInt(a[1]) || !isNum2(a[2]) || a[0] < 0 || a[0] > 23 || a[1] < 0 || a[1] > 59 || a[2] < 0 || a[2] >= 60 || off !== null && !(off instanceof FeelDTDuration))
          return bad(rt, "time", `${a.map((x) => formatValue(x)).join(", ")} is not a valid hour, minute, second and offset.`);
        return new FeelTime(a[0], a[1], a[2], off ? off.seconds : null);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseTime(v) ?? bad(rt, "time", `"${v}" is not a valid time. Write it as "13:45:00".`);
      if (v instanceof FeelTime) return v;
      if (v instanceof FeelDateTime) return new FeelTime(v.hour, v.minute, v.second, v.offset, v.zone);
      if (v instanceof FeelDate) return new FeelTime(0, 0, 0, 0);
      return bad(rt, "time", `cannot make a time from ${show(v)}.`);
    }
  },
  "date and time": {
    params: [["from"], ["date", "time"]],
    fn: (a, rt) => {
      if (a.length >= 2) {
        const d = toDate(a[0]);
        const t = a[1];
        if (a[0] === null || t === null) return null;
        if (!d || !(t instanceof FeelTime)) return bad(rt, "date and time", `needs a date and a time, but got ${show(a[0])} and ${show(t)}.`);
        return new FeelDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone);
      }
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isStr(v)) return parseDateTime(v) ?? bad(rt, "date and time", `"${v}" is not a valid date and time. Write it as "2026-01-31T13:45:00".`);
      if (v instanceof FeelDateTime) return v;
      if (v instanceof FeelDate) return new FeelDateTime(v.year, v.month, v.day);
      return bad(rt, "date and time", `cannot make a date and time from ${show(v)}.`);
    }
  },
  duration: {
    params: [["from"]],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      if (v instanceof FeelYMDuration || v instanceof FeelDTDuration) return v;
      if (!isStr(v)) return bad(rt, "duration", `needs a text such as "P1D" or "P2Y6M", but got ${show(v)}.`);
      return parseDuration(v) ?? bad(rt, "duration", `"${v}" is not a valid duration. Write it as "P1DT2H" (days and time) or "P2Y6M" (years and months).`);
    }
  },
  "years and months duration": {
    params: [["from", "to"]],
    fn: typed("years and months duration", ["date", "date"], (a) => {
      const from = a[0];
      const to = a[1];
      let months = (to.year - from.year) * 12 + (to.month - from.month);
      const cmp = to.day - from.day;
      if (months > 0 && cmp < 0) months--;
      else if (months < 0 && cmp > 0) months++;
      return new FeelYMDuration(months);
    })
  },
  number: {
    params: [["from", "grouping separator", "decimal separator"]],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      const group = a[1] ?? null;
      const dec = a[2] ?? null;
      if (group !== null && (!isStr(group) || !["", " ", ",", "."].includes(group))) return bad(rt, "number", `the grouping separator must be a space, a comma or a period, but it is ${show(group)}.`);
      if (dec !== null && (!isStr(dec) || ![".", ","].includes(dec))) return bad(rt, "number", `the decimal separator must be a period or a comma, but it is ${show(dec)}.`);
      if (group !== null && group === dec) return bad(rt, "number", "the grouping separator and the decimal separator must be different.");
      if (isNum(v)) return v;
      if (!isStr(v)) return bad(rt, "number", `cannot make a number from ${show(v)}.`);
      let s = v.trim();
      if (isStr(group) && group !== "") s = s.split(group).join("");
      if (isStr(dec) && dec !== ".") s = s.replace(dec, ".");
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s)) return bad(rt, "number", `"${v}" is not a number.`);
      return parseNum(s);
    }
  },
  string: { params: [["from"]], fn: (a) => a[0] === null || a[0] === void 0 ? null : valueToString(a[0]) },
  context: {
    params: [["entries"]],
    fn: (a, rt) => {
      const list2 = a[0];
      if (list2 === null || list2 === void 0) return null;
      const out = {};
      for (const e of Array.isArray(list2) ? list2 : [list2]) {
        if (!isContext(e) || !isStr(e.key) || !("value" in e)) return bad(rt, "context", 'each entry must be a context with "key" and "value".');
        if (Object.prototype.hasOwnProperty.call(out, e.key)) return bad(rt, "context", `the key "${e.key}" is there two times.`);
        out[e.key] = e.value;
      }
      return out;
    }
  },
  // ---- boolean
  not: { params: [["negand"]], fn: (a) => typeof a[0] === "boolean" ? !a[0] : null },
  // ---- string
  substring: {
    params: [["string", "start position", "length"]],
    fn: typed(
      "substring",
      ["string", "integer", "integer"],
      (a, rt) => {
        const c = chars(a[0]);
        const start = a[1];
        if (start === 0) return bad(rt, "substring", "the start position cannot be 0. Positions start at 1.");
        const from = start > 0 ? start - 1 : Math.max(0, c.length + start);
        const len = a[2] ?? null;
        if (isNum2(len) && len < 0) return bad(rt, "substring", "the length cannot be negative.");
        return c.slice(from, len === null ? void 0 : from + len).join("");
      },
      2
    )
  },
  "string length": { params: [["string"]], fn: typed("string length", ["string"], (a) => chars(a[0]).length) },
  "upper case": { params: [["string"]], fn: typed("upper case", ["string"], (a) => a[0].toUpperCase()) },
  "lower case": { params: [["string"]], fn: typed("lower case", ["string"], (a) => a[0].toLowerCase()) },
  "substring before": {
    params: [["string", "match"]],
    fn: typed("substring before", ["string", "string"], (a) => {
      const i = a[0].indexOf(a[1]);
      return i < 0 ? "" : a[0].slice(0, i);
    })
  },
  "substring after": {
    params: [["string", "match"]],
    fn: typed("substring after", ["string", "string"], (a) => {
      const i = a[0].indexOf(a[1]);
      return i < 0 ? "" : a[0].slice(i + a[1].length);
    })
  },
  replace: {
    params: [["input", "pattern", "replacement", "flags"]],
    fn: typed(
      "replace",
      ["string", "string", "string", "string"],
      (a, rt) => {
        const re = toRegExp(rt, "replace", a[1], a[3] ?? null, true);
        return re ? a[0].replace(re, a[2].replace(/\$0/g, "$$&")) : null;
      },
      3
    )
  },
  contains: { params: [["string", "match"]], fn: typed("contains", ["string", "string"], (a) => a[0].includes(a[1])) },
  "starts with": { params: [["string", "match"]], fn: typed("starts with", ["string", "string"], (a) => a[0].startsWith(a[1])) },
  "ends with": { params: [["string", "match"]], fn: typed("ends with", ["string", "string"], (a) => a[0].endsWith(a[1])) },
  matches: {
    params: [["input", "pattern", "flags"]],
    fn: typed(
      "matches",
      ["string", "string", "string"],
      (a, rt) => {
        const re = toRegExp(rt, "matches", a[1], a[2] ?? null, false);
        return re ? re.test(a[0]) : null;
      },
      2
    )
  },
  split: {
    params: [["string", "delimiter"]],
    fn: typed("split", ["string", "string"], (a, rt) => {
      const re = toRegExp(rt, "split", a[1], null, true);
      return re ? a[0].split(re) : null;
    })
  },
  "string join": {
    params: [["list", "delimiter"]],
    fn: typed(
      "string join",
      ["list", "string", "string", "string"],
      (a, rt) => {
        const items = a[0].filter((x) => x !== null);
        if (!items.every(isStr)) return bad(rt, "string join", "all items of the list must be text.");
        return (a[2] ?? "") + items.join(a[1] ?? "") + (a[3] ?? "");
      },
      1
    )
  },
  // ---- list
  "list contains": {
    params: [["list", "element"]],
    fn: typed("list contains", ["list", "any"], (a) => a[0].some((x) => feelEquals(x, a[1] ?? null) === true), 1)
  },
  count: { params: [["list"]], fn: typed("count", ["list"], (a) => a[0].length) },
  min: { params: [["list"], ["c1", "cs..."]], fn: (a, rt) => extreme("min", a, rt, -1) },
  max: { params: [["list"], ["c1", "cs..."]], fn: (a, rt) => extreme("max", a, rt, 1) },
  sum: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const n = numbers("sum", a, rt);
      return n === null || n.length === 0 ? null : fold(n, 0, numAdd);
    }
  },
  mean: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const n = numbers("mean", a, rt);
      if (n === null || n.length === 0) return null;
      const total = fold(n, 0, numAdd);
      return total === null ? null : numDivide(total, n.length);
    }
  },
  product: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const n = numbers("product", a, rt);
      return n === null || n.length === 0 ? null : fold(n, 1, numMultiply);
    }
  },
  median: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const exact = numbers("median", a, rt);
      if (exact === null || exact.length === 0) return null;
      const s = [...exact].sort(numCompare);
      const mid = s.length >> 1;
      if (s.length % 2) return s[mid];
      const sum = numAdd(s[mid - 1], s[mid]);
      return sum === null ? null : numDivide(sum, 2);
    }
  },
  stddev: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      const exact = numbers("stddev", a, rt);
      if (exact === null) return null;
      if (exact.length < 2) return bad(rt, "stddev", "needs two numbers or more.");
      const total = fold(exact, 0, numAdd);
      const mean = total === null ? null : numDivide(total, exact.length);
      if (mean === null) return null;
      let squares = 0;
      const distances = [];
      for (const x of exact) {
        const d = numSubtract(x, mean);
        if (d !== null) distances.push(Math.abs(numToNumber(d)));
        const sq = d === null ? null : numMultiply(d, d);
        squares = squares === null || sq === null ? null : numAdd(squares, sq);
      }
      const variance = squares === null ? null : numDivide(squares, exact.length - 1);
      const v = variance === null ? NaN : numToNumber(variance);
      if (v > 1e-280 && v < 1e280) return roundNumber(Math.sqrt(v));
      const largest = Math.max(...distances);
      if (distances.length !== exact.length || !Number.isFinite(largest)) return bad(rt, "stddev", "the numbers are too large or too small for this function.");
      if (largest === 0) return exact.every((x) => numCompare(x, mean) === 0) ? 0 : bad(rt, "stddev", "the numbers are too large or too small for this function.");
      const scaled = distances.reduce((sum, d) => sum + d / largest * (d / largest), 0);
      const result = largest * Math.sqrt(scaled / (exact.length - 1));
      return Number.isFinite(result) ? roundNumber(result) : bad(rt, "stddev", "the result is too large for a number.");
    }
  },
  mode: {
    params: [["list"], ["n1", "ns..."]],
    fn: (a, rt) => {
      if (a.length === 0) return bad(rt, "mode", "needs a list or one or more numbers.");
      const exact = numbers("mode", a, rt);
      if (exact === null) return null;
      const sorted = [...exact].sort(numCompare);
      const groups = [];
      for (const x of sorted) {
        const last = groups[groups.length - 1];
        if (last && numCompare(last.value, x) === 0) last.count++;
        else groups.push({ value: x, count: 1 });
      }
      const top = Math.max(0, ...groups.map((g) => g.count));
      return groups.filter((g) => g.count === top).map((g) => g.value);
    }
  },
  all: { params: [["list"], ["b1", "bs..."]], fn: (a, rt) => a.length === 0 ? bad(rt, "all", "needs a list or one or more values.") : allAny(listArg(a), true) },
  any: { params: [["list"], ["b1", "bs..."]], fn: (a, rt) => a.length === 0 ? bad(rt, "any", "needs a list or one or more values.") : allAny(listArg(a), false) },
  sublist: {
    params: [["list", "start position", "length"]],
    fn: typed(
      "sublist",
      ["list", "integer", "integer"],
      (a, rt) => {
        const list2 = a[0];
        const start = a[1];
        if (start === 0 || Math.abs(start) > list2.length) return bad(rt, "sublist", `the start position ${start} is outside the list (${list2.length} items).`);
        const from = start > 0 ? start - 1 : list2.length + start;
        const len = a[2] ?? null;
        return list2.slice(from, len === null ? void 0 : from + len);
      },
      2
    )
  },
  append: { params: [["list", "item..."]], fn: (a) => a[0] === null ? null : [...Array.isArray(a[0]) ? a[0] : [a[0]], ...a.slice(1)] },
  concatenate: {
    params: [["list..."]],
    fn: (a) => {
      const out = [];
      for (const l of a) {
        if (l === null) return null;
        if (Array.isArray(l)) out.push(...l);
        else out.push(l);
      }
      return out;
    }
  },
  "insert before": {
    params: [["list", "position", "newItem"]],
    fn: typed("insert before", ["list", "integer", "any"], (a, rt) => {
      const list2 = a[0];
      const pos = a[1];
      if (pos === 0 || Math.abs(pos) > list2.length) return bad(rt, "insert before", `the position ${pos} is outside the list (${list2.length} items).`);
      const i = pos > 0 ? pos - 1 : list2.length + pos;
      return [...list2.slice(0, i), a[2] ?? null, ...list2.slice(i)];
    }, 2)
  },
  remove: {
    params: [["list", "position"]],
    fn: typed("remove", ["list", "integer"], (a, rt) => {
      const list2 = a[0];
      const pos = a[1];
      if (pos === 0 || Math.abs(pos) > list2.length) return bad(rt, "remove", `the position ${pos} is outside the list (${list2.length} items).`);
      const i = pos > 0 ? pos - 1 : list2.length + pos;
      return [...list2.slice(0, i), ...list2.slice(i + 1)];
    })
  },
  "list replace": {
    params: [["list", "position", "newItem"], ["list", "match", "newItem"]],
    fn: (a, rt) => {
      const first = a[0] ?? null;
      const where = a[1] ?? null;
      if (first === null || where === null) return null;
      const list2 = Array.isArray(first) ? first : [first];
      if (where instanceof FeelFunction) {
        if (where.parameters.length !== 2) return bad(rt, "list replace", `the match function must have 2 parameters (the item and the new item), but it has ${where.parameters.length}.`);
        const out = [];
        for (const item of list2) {
          const hit = where.invoke([item, a[2] ?? null]);
          if (typeof hit !== "boolean") return bad(rt, "list replace", `the match function must give true or false, but it gave ${show(hit)}.`);
          out.push(hit ? a[2] ?? null : item);
        }
        return out;
      }
      if (!isNum(where)) return bad(rt, "list replace", `the position must be a number or a function, but it is ${show(where)}.`);
      const at = Math.trunc(numToNumber(where));
      if (at === 0 || Math.abs(at) > list2.length) return bad(rt, "list replace", `the position ${formatValue(where)} is outside the list (${list2.length} items).`);
      const i = at > 0 ? at - 1 : list2.length + at;
      return list2.map((item, n) => n === i ? a[2] ?? null : item);
    }
  },
  reverse: { params: [["list"]], fn: typed("reverse", ["list"], (a) => [...a[0]].reverse()) },
  "index of": {
    params: [["list", "match"]],
    fn: typed("index of", ["list", "any"], (a) => {
      const out = [];
      a[0].forEach((x, i) => {
        if (feelEquals(x, a[1] ?? null) === true) out.push(i + 1);
      });
      return out;
    }, 1)
  },
  union: { params: [["list..."]], fn: (a) => a.some((l) => l === null) ? null : distinct(a.flatMap((l) => Array.isArray(l) ? l : [l])) },
  "distinct values": { params: [["list"]], fn: typed("distinct values", ["list"], (a) => distinct(a[0])) },
  flatten: {
    params: [["list"]],
    fn: typed("flatten", ["list"], (a) => {
      const out = [];
      const walk = (l) => l.forEach((x) => Array.isArray(x) ? walk(x) : out.push(x));
      walk(a[0]);
      return out;
    })
  },
  sort: {
    params: [["list", "precedes"]],
    fn: typed(
      "sort",
      ["list", "function"],
      (a, rt) => {
        const list2 = [...a[0]];
        const precedes = a[1];
        let failed = false;
        list2.sort((x, y) => {
          if (precedes) return precedes.invoke([x, y]) === true ? -1 : precedes.invoke([y, x]) === true ? 1 : 0;
          const c = feelCompare(x, y);
          if (c === null) failed = true;
          return c ?? 0;
        });
        return failed ? bad(rt, "sort", "the items of the list cannot be compared with each other.") : list2;
      },
      1
    )
  },
  // ---- numbers
  decimal: rounding("decimal", "even", false),
  floor: rounding("floor", "floor", true),
  ceiling: rounding("ceiling", "ceiling", true),
  "round up": rounding("round up", "up", true),
  "round down": rounding("round down", "down", true),
  "round half up": rounding("round half up", "halfUp", true),
  "round half down": rounding("round half down", "halfDown", true),
  abs: {
    params: [["n"]],
    fn: (a, rt) => {
      const v = a[0] ?? null;
      if (v === null) return null;
      if (isNum(v)) return numAbs(v);
      if (v instanceof FeelYMDuration) return new FeelYMDuration(Math.abs(v.months));
      if (v instanceof FeelDTDuration) return new FeelDTDuration(Math.abs(v.seconds));
      return bad(rt, "abs", `needs a number or a duration, but got ${show(v)}.`);
    }
  },
  modulo: {
    params: [["dividend", "divisor"]],
    fn: (a, rt) => {
      const x = a[0] ?? null;
      const y = a[1] ?? null;
      if (x === null || y === null) return null;
      if (!isNum(x) || !isNum(y)) return bad(rt, "modulo", `needs two numbers, but got ${show(x)} and ${show(y)}.`);
      const r = numModulo(x, y);
      return r === null ? bad(rt, "modulo", "the divisor cannot be 0.") : r;
    }
  },
  sqrt: {
    params: [["number"]],
    fn: typed("sqrt", ["number"], (a, rt) => a[0] < 0 ? bad(rt, "sqrt", "the number cannot be negative.") : roundNumber(Math.sqrt(a[0])))
  },
  log: {
    params: [["number"]],
    fn: typed("log", ["number"], (a, rt) => a[0] <= 0 ? bad(rt, "log", "the number must be more than 0.") : roundNumber(Math.log(a[0])))
  },
  exp: { params: [["number"]], fn: typed("exp", ["number"], (a) => roundNumber(Math.exp(a[0]))) },
  odd: { params: [["number"]], fn: (a, rt) => parity("odd", a, rt, 1) },
  even: { params: [["number"]], fn: (a, rt) => parity("even", a, rt, 0) },
  // ---- date and time
  now: {
    params: [[]],
    fn: (_a, rt) => dateTimeFromLocalSeconds(Math.floor(rt.now().getTime() / 1e3), 0, null)
  },
  today: {
    params: [[]],
    fn: (_a, rt) => {
      const d = rt.now();
      return new FeelDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
  },
  "day of week": { params: [["date"]], fn: typed("day of week", ["date"], (a) => DAYS[weekday(a[0]) - 1]) },
  "day of year": { params: [["date"]], fn: typed("day of year", ["date"], (a) => dayOfYear(a[0])) },
  "week of year": { params: [["date"]], fn: typed("week of year", ["date"], (a) => weekOfYear(a[0])) },
  "month of year": { params: [["date"]], fn: typed("month of year", ["date"], (a) => MONTHS[a[0].month - 1]) },
  is: {
    params: [["value1", "value2"]],
    fn: (a) => {
      const x = a[0] ?? null;
      const y = a[1] ?? null;
      if (typeOf(x) !== typeOf(y)) return false;
      if (x instanceof FeelTime && y instanceof FeelTime) return String(x) === String(y);
      if (x instanceof FeelDateTime && y instanceof FeelDateTime) return String(x) === String(y);
      return feelEquals(x, y) === true;
    }
  },
  // ---- ranges
  range: {
    params: [["from"]],
    fn: (a, rt) => {
      const text = a[0] ?? null;
      if (text === null) return null;
      if (!isStr(text)) return bad(rt, "range", `needs a text such as "[1..5)", but got ${show(text)}.`);
      const made = /^\s*[[(\]]/.test(text) ? rt.parseRange(text) : null;
      if (!R(made)) return bad(rt, "range", `"${text}" is not a valid range. Write it as "[1..5)" with fixed values.`);
      if (made.low !== null && made.high !== null && (feelCompare(made.low, made.high) ?? 0) > 0) return bad(rt, "range", `"${text}" starts after its end.`);
      return made;
    }
  },
  before: rangeFn("before", before),
  after: rangeFn("after", flip(before)),
  meets: rangeFn("meets", meets),
  "met by": rangeFn("met by", flip(meets)),
  overlaps: rangeFn(
    "overlaps",
    (a, b, lt, eq) => R(a) && R(b) ? (lt(b.low, a.high) || eq(a.high, b.low) && a.highInclusive && b.lowInclusive) && (lt(a.low, b.high) || eq(a.low, b.high) && a.lowInclusive && b.highInclusive) : void 0
  ),
  "overlaps before": rangeFn("overlaps before", overlapsBefore),
  "overlaps after": rangeFn("overlaps after", flip(overlapsBefore)),
  finishes: rangeFn("finishes", finishes),
  "finished by": rangeFn("finished by", flip(finishes)),
  includes: rangeFn("includes", includes),
  during: rangeFn("during", flip(includes)),
  starts: rangeFn("starts", starts),
  "started by": rangeFn("started by", flip(starts)),
  coincides: rangeFn("coincides", (a, b) => R(a) === R(b) ? feelEquals(a, b) === true : void 0),
  // ---- context
  "get value": {
    params: [["m", "key"]],
    fn: (a, rt) => {
      const m = a[0] ?? null;
      const key = a[1] ?? null;
      if (m === null || key === null) return null;
      if (!isContext(m)) return bad(rt, "get value", `the first argument must be a context, but it is ${show(m)}.`);
      let cur = m;
      for (const k of Array.isArray(key) ? key : [key]) {
        if (!isStr(k) || cur === null || !isContext(cur)) return null;
        cur = Object.prototype.hasOwnProperty.call(cur, k) ? cur[k] : null;
      }
      return cur;
    }
  },
  "get entries": {
    params: [["m"]],
    fn: typed("get entries", ["context"], (a) => Object.keys(a[0]).map((key) => ({ key, value: a[0][key] })))
  },
  "context put": {
    params: [["context", "key", "value"], ["context", "keys", "value"]],
    fn: (a, rt) => {
      const ctx = a[0] ?? null;
      const key = a[1] ?? null;
      if (ctx === null || key === null) return null;
      if (a.length < 3) return bad(rt, "context put", `needs 3 arguments (the context, the key and the value), but got ${a.length}.`);
      const named = a.names;
      if (named?.includes("key") && Array.isArray(key)) return bad(rt, "context put", 'the argument "key" must be one text. Use "keys" for a list of keys.');
      if (!isContext(ctx)) return bad(rt, "context put", `the first argument must be a context, but it is ${show(ctx)}.`);
      const put = (c, keys2) => {
        const k = keys2[0];
        if (!isStr(k)) return bad(rt, "context put", "a key must be text.");
        if (keys2.length === 1) return { ...c, [k]: a[2] ?? null };
        const inner = c[k];
        if (inner === null || inner === void 0 || !isContext(inner)) return bad(rt, "context put", `"${k}" is not a context.`);
        const next = put(inner, keys2.slice(1));
        return next === null ? null : { ...c, [k]: next };
      };
      const keys = Array.isArray(key) ? key : [key];
      return keys.length ? put(ctx, keys) : bad(rt, "context put", "the list of keys is empty.");
    }
  },
  "context merge": {
    params: [["contexts"]],
    fn: typed("context merge", ["list"], (a, rt) => {
      const out = {};
      for (const c of a[0]) {
        if (c === null || !isContext(c)) return bad(rt, "context merge", "all items of the list must be contexts.");
        Object.assign(out, c);
      }
      return out;
    })
  }
};
function parity(name, a, rt, want) {
  const v = a[0] ?? null;
  if (v === null) return null;
  if (!isNum(v) || !numIsInteger(v)) return bad(rt, name, `needs a whole number, but got ${show(v)}.`);
  const rest = numModulo(numAbs(v), 2);
  return rest === null ? null : numCompare(rest, want) === 0;
}
function extreme(name, a, rt, sign) {
  const list2 = listArg(a);
  if (list2.length === 0) return null;
  let best = list2[0];
  for (const v of list2) {
    if (v === null) return bad(rt, name, "one item of the list is null.");
    const c = feelCompare(v, best);
    if (c === null) return bad(rt, name, `cannot compare ${show(v)} with ${show(best)}.`);
    if (c * sign > 0) best = v;
  }
  return best;
}
function allAny(list2, all) {
  let sawOther = false;
  for (const v of list2) {
    if (v === !all) return !all;
    if (v !== all) sawOther = true;
  }
  return sawOther ? null : all;
}
function distinct(list2) {
  const out = [];
  for (const v of list2) if (!out.some((x) => feelEquals(x, v) === true)) out.push(v);
  return out;
}
var BUILTINS = B;
var BUILTIN_NAMES = Object.keys(B);

// ../engine/src/feel/interp.ts
var Runtime = class {
  constructor(now = () => /* @__PURE__ */ new Date()) {
    this.now = now;
    this.warnings = [];
    /** While > 0, warnings are dropped (used for trial evaluation). */
    this.muted = 0;
    this.builtinCache = /* @__PURE__ */ new Map();
  }
  /** Reads a range from text, for the function range(). Only fixed values are allowed. */
  parseRange(text) {
    try {
      const node = new Parser(text).parseExpression();
      if (node.type !== "range" && node.type !== "unaryCmp") return null;
      const ends = node.type === "range" ? [node.low, node.high] : [node.expr];
      const fixed = (n) => ["num", "str", "temporal"].includes(n.type) || n.type === "neg" && n.expr.type === "num" || n.type === "call" && n.fn.type === "name" && ["date", "time", "date and time", "duration"].includes(n.fn.name) && n.args.every((x) => x.type === "str");
      if (!ends.every(fixed)) return null;
      this.muted++;
      try {
        return evaluate(node, new Scope({}), this);
      } finally {
        this.muted--;
      }
    } catch {
      return null;
    }
  }
  warn(code, message, span) {
    if (this.muted === 0) this.warnings.push({ code, message, span: span ?? this.span });
    return null;
  }
  builtin(name) {
    let f = this.builtinCache.get(name);
    if (f) return f;
    const b = BUILTINS[name];
    if (!b || !Object.prototype.hasOwnProperty.call(BUILTINS, name)) return void 0;
    const open = b.params.some((sig) => sig.some((p) => p.endsWith("...")));
    const most = Math.max(...b.params.map((sig) => sig.length));
    f = new FeelFunction(name, b.params[0] ?? [], (args) => {
      if (!open && args.length > most) return this.warn("BAD_ARGUMENT", `${name}: takes ${most} argument${most === 1 ? "" : "s"} at most, but got ${args.length}.`);
      return b.fn(args, this);
    });
    f.signatures = b.params;
    this.builtinCache.set(name, f);
    return f;
  }
};
var Scope = class {
  constructor(vars, parent) {
    this.vars = vars;
    this.parent = parent;
  }
  lookup(name) {
    for (let s = this; s; s = s.parent) {
      if (Object.prototype.hasOwnProperty.call(s.vars, name)) return s.vars[name];
    }
    return void 0;
  }
};
var describe = (v) => `${formatValue(v).slice(0, 40)} (${typeOf(v)})`;
function evaluate(node, scope, rt) {
  switch (node.type) {
    case "num":
    case "str":
    case "bool":
      return node.value;
    case "null":
      return null;
    case "name": {
      const v = scope.lookup(node.name);
      if (v !== void 0) return v;
      const b = rt.builtin(node.name);
      if (b) return b;
      if (node.name.includes(".")) {
        const parts2 = node.name.split(".").map((p) => p.trim());
        for (let k = parts2.length - 1; k >= 1; k--) {
          const head = scope.lookup(parts2.slice(0, k).join("."));
          if (head === void 0) continue;
          return parts2.slice(k).reduce((at, p) => member(at, p, rt, node), head);
        }
      }
      return rt.warn("UNKNOWN_NAME", node.name === "?" ? "'?' can only be used in a test of an input value." : `The name "${node.name}" is not known here.`, node);
    }
    case "temporal": {
      const v = parseDate(node.value) ?? parseDateTime(node.value) ?? parseTime(node.value) ?? parseDuration(node.value);
      return v ?? rt.warn("BAD_LITERAL", `@"${node.value}" is not a valid date, time or duration.`, node);
    }
    case "list":
      return node.items.map((i) => evaluate(i, scope, rt));
    case "context": {
      const ctx = {};
      const inner = new Scope(ctx, scope);
      for (const e of node.entries) {
        if (Object.prototype.hasOwnProperty.call(ctx, e.key)) return rt.warn("DUPLICATE_KEY", `The key "${e.key}" is in the context two times.`, node);
        ctx[e.key] = evaluate(e.value, inner, rt);
      }
      return ctx;
    }
    case "range": {
      const low = evaluate(node.low, scope, rt);
      const high = evaluate(node.high, scope, rt);
      if (low !== null && high !== null && feelCompare(low, high) === null)
        return rt.warn("BAD_RANGE", `The two ends of the range are of different kinds: ${describe(low)} and ${describe(high)}.`, node);
      return new FeelRange(low, node.lowInclusive, high, node.highInclusive, low === null || high === null ? "null" : "");
    }
    case "unaryCmp": {
      const v = evaluate(node.expr, scope, rt);
      switch (node.op) {
        case "<":
          return new FeelRange(null, false, v, false);
        case "<=":
          return new FeelRange(null, false, v, true);
        case ">":
          return new FeelRange(v, false, null, false);
        case ">=":
          return new FeelRange(v, true, null, false);
        default:
          return new FeelRange(v, true, v, true, node.op === "=" ? "=" : "!=");
      }
    }
    case "neg": {
      const v = evaluate(node.expr, scope, rt);
      if (v === null) return null;
      if (isNum(v)) return numNegate(v);
      if (v instanceof FeelYMDuration) return new FeelYMDuration(-v.months);
      if (v instanceof FeelDTDuration) return new FeelDTDuration(-v.seconds);
      return rt.warn("BAD_OPERAND", `'-' needs a number or a duration, but got ${describe(v)}.`, node);
    }
    case "binary":
      return binary(node, scope, rt);
    case "between": {
      const v = evaluate(node.expr, scope, rt);
      const low = evaluate(node.low, scope, rt);
      const high = evaluate(node.high, scope, rt);
      if (v === null || low === null || high === null) return null;
      const a = feelCompare(v, low);
      const b = feelCompare(v, high);
      if (a === null || b === null) return rt.warn("BAD_OPERAND", `'between' cannot compare ${describe(v)} with ${describe(low)} and ${describe(high)}.`, node);
      return a >= 0 && b <= 0;
    }
    case "in": {
      const v = evaluate(node.expr, scope, rt);
      return matchTests(node.tests, v, scope, rt);
    }
    case "instanceOf":
      return instanceOf(evaluate(node.expr, scope, rt), node.of, rt, node);
    case "path":
      return member(evaluate(node.expr, scope, rt), node.name, rt, node);
    case "filter":
      return filter(node, scope, rt);
    case "call":
      return call(node, scope, rt);
    case "if": {
      const c = evaluate(node.cond, scope, rt);
      if (c !== null && typeof c !== "boolean") rt.warn("BAD_CONDITION", `The condition of 'if' must be true or false, but it is ${describe(c)}.`, node.cond);
      return evaluate(c === true ? node.then : node.else, scope, rt);
    }
    case "for": {
      const results = [];
      const ok = iterate(node.iterators, 0, scope, rt, { partial: results }, (inner) => {
        results.push(evaluate(node.body, inner, rt));
        return true;
      });
      return ok ? results : null;
    }
    case "quantified": {
      let sawNull = false;
      let decided = null;
      const ok = iterate(node.iterators, 0, scope, rt, {}, (inner) => {
        const r = evaluate(node.body, inner, rt);
        if (r === !node.every) {
          decided = !node.every;
          return false;
        }
        if (r !== node.every) sawNull = true;
        return true;
      });
      if (!ok) return null;
      if (decided !== null) return decided;
      return sawNull ? null : node.every;
    }
    case "function": {
      if (node.external) return rt.warn("UNSUPPORTED", "External functions (Java, PMML) are not supported.", node);
      const params = node.params.map((p) => p.name);
      return new FeelFunction("function", params, (args) => {
        const vars = {};
        for (let i = 0; i < params.length; i++) {
          let value = args[i] ?? null;
          const type = node.params[i].type;
          if (value !== null && type) {
            if (Array.isArray(value) && value.length === 1 && type.kind !== "list" && conformsTo(value, type, rt) === false && conformsTo(value[0], type, rt) === true) value = value[0];
            else if (!Array.isArray(value) && type.kind === "list" && conformsTo([value], type, rt) === true) value = [value];
            if (conformsTo(value, type, rt) === false)
              return rt.warn("BAD_ARGUMENT", `The function was called with ${describe(value)} for the parameter "${params[i]}", which does not fit its declared type. So the call gives null.`, node);
          }
          vars[params[i]] = value;
        }
        return evaluate(node.body, new Scope(vars, scope), rt);
      });
    }
    case "unaryTests":
    case "any":
      return rt.warn("BAD_EXPRESSION", "A test of an input value cannot be used as an expression.", node);
  }
}
function binary(node, scope, rt) {
  const chain = [];
  let first = node;
  while (first.type === "binary") {
    chain.push(first);
    first = first.left;
  }
  let value = evaluate(first, scope, rt);
  for (let i = chain.length - 1; i >= 0; i--) value = applyBinary(chain[i], value, scope, rt);
  return value;
}
function applyBinary(node, l, scope, rt) {
  const op = node.op;
  if (op === "and" || op === "or") {
    const stop = op === "or";
    if (l === stop) return stop;
    const r2 = evaluate(node.right, scope, rt);
    if (r2 === stop) return stop;
    return typeof l === "boolean" && typeof r2 === "boolean" ? !stop : null;
  }
  const r = evaluate(node.right, scope, rt);
  if (op === "=" || op === "!=") {
    const eq = feelEquals(l, r);
    if (eq === null) return rt.warn("BAD_COMPARE", `'${op}' cannot compare ${describe(l)} with ${describe(r)}: they are of different kinds.`, node);
    return op === "=" ? eq : !eq;
  }
  if (l === null || r === null) return null;
  if (op === "<" || op === "<=" || op === ">" || op === ">=") {
    const c = feelCompare(l, r);
    if (c === null) return rt.warn("BAD_COMPARE", `'${op}' cannot compare ${describe(l)} with ${describe(r)}.`, node);
    return compareResult(op, c);
  }
  const v = arithmetic(op, l, r);
  if (v === void 0) {
    const word = { "+": "add", "-": "subtract", "*": "multiply", "/": "divide", "**": "raise to a power" }[op];
    return rt.warn("BAD_OPERAND", `'${op}' cannot ${word} ${describe(l)} and ${describe(r)}.`, node);
  }
  if (v === null) return rt.warn("NO_RESULT", op === "/" ? "Division by zero." : `'${op}' has no valid result for ${describe(l)} and ${describe(r)}.`, node);
  return v;
}
function compareResult(op, c) {
  switch (op) {
    case "<":
      return c < 0;
    case "<=":
      return c <= 0;
    case ">":
      return c > 0;
    case ">=":
      return c >= 0;
    case "=":
      return c === 0;
    default:
      return c !== 0;
  }
}
function addMonths(d, months) {
  const total = d.year * 12 + (d.month - 1) + months;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  const day = Math.min(d.day, daysInMonth(y, m));
  if (d instanceof FeelDateTime) return new FeelDateTime(y, m, day, d.hour, d.minute, d.second, d.offset, d.zone);
  return new FeelDate(y, m, day);
}
function addSeconds(d, seconds) {
  if (d instanceof FeelDate) {
    const c = civilFromDays(daysFromCivil(d.year, d.month, d.day) + Math.floor(seconds / 86400));
    return new FeelDate(c.year, c.month, c.day);
  }
  if (d instanceof FeelTime) return timeFromSeconds(timeSeconds(d) + seconds, d.offset, d.zone);
  if (d.zone) {
    const instant = localSeconds(d) - offsetOf(d) + seconds;
    const offset = zoneOffset(d.zone, Math.floor(instant), true);
    if (offset !== null) return dateTimeFromLocalSeconds(instant + offset, d.offset, d.zone);
  }
  return dateTimeFromLocalSeconds(localSeconds(d) + seconds, d.offset, d.zone);
}
function arithmetic(op, l, r) {
  if (isNum(l) && isNum(r)) {
    switch (op) {
      case "+":
        return numAdd(l, r);
      case "-":
        return numSubtract(l, r);
      case "*":
        return numMultiply(l, r);
      case "/":
        return numDivide(l, r);
      default:
        return numPower(l, r);
    }
  }
  if (l instanceof FeelDecimal) l = l.toNumber();
  if (r instanceof FeelDecimal) r = r.toNumber();
  const isDate = (v) => v instanceof FeelDate || v instanceof FeelDateTime;
  if (op === "+") {
    if (typeof l === "string" && typeof r === "string") return l + r;
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return new FeelYMDuration(l.months + r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return new FeelDTDuration(roundNumber(l.seconds + r.seconds));
    if (isDate(l) && r instanceof FeelYMDuration) return addMonths(l, r.months);
    if (isDate(r) && l instanceof FeelYMDuration) return addMonths(r, l.months);
    if ((isDate(l) || l instanceof FeelTime) && r instanceof FeelDTDuration) return addSeconds(l, r.seconds);
    if ((isDate(r) || r instanceof FeelTime) && l instanceof FeelDTDuration) return addSeconds(r, l.seconds);
    return void 0;
  }
  if (op === "-") {
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return new FeelYMDuration(l.months - r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return new FeelDTDuration(roundNumber(l.seconds - r.seconds));
    if (isDate(l) && isDate(r)) {
      const zoned = (v) => !(v instanceof FeelDateTime) || v.offset !== null || v.zone !== null;
      if (l instanceof FeelDateTime || r instanceof FeelDateTime) {
        if (zoned(l) !== zoned(r)) return null;
      }
      return new FeelDTDuration(roundNumber(epochSeconds(l) - epochSeconds(r)));
    }
    if (l instanceof FeelTime && r instanceof FeelTime) return new FeelDTDuration(roundNumber(timeSeconds(l) - offsetOf(l) - (timeSeconds(r) - offsetOf(r))));
    if (isDate(l) && r instanceof FeelYMDuration) return addMonths(l, -r.months);
    if ((isDate(l) || l instanceof FeelTime) && r instanceof FeelDTDuration) return addSeconds(l, -r.seconds);
    return void 0;
  }
  if (op === "*") {
    if (l instanceof FeelYMDuration && typeof r === "number") return new FeelYMDuration(Math.trunc(l.months * r));
    if (r instanceof FeelYMDuration && typeof l === "number") return new FeelYMDuration(Math.trunc(r.months * l));
    if (l instanceof FeelDTDuration && typeof r === "number") return new FeelDTDuration(roundNumber(l.seconds * r));
    if (r instanceof FeelDTDuration && typeof l === "number") return new FeelDTDuration(roundNumber(r.seconds * l));
    return void 0;
  }
  if (op === "/") {
    if (l instanceof FeelYMDuration && typeof r === "number") return r === 0 ? null : new FeelYMDuration(Math.trunc(l.months / r));
    if (l instanceof FeelDTDuration && typeof r === "number") return r === 0 ? null : new FeelDTDuration(roundNumber(l.seconds / r));
    if (l instanceof FeelYMDuration && r instanceof FeelYMDuration) return r.months === 0 ? null : roundNumber(l.months / r.months);
    if (l instanceof FeelDTDuration && r instanceof FeelDTDuration) return r.seconds === 0 ? null : roundNumber(l.seconds / r.seconds);
    return void 0;
  }
  return void 0;
}
function member(base, name, rt, span) {
  if (base === null) return null;
  if (Array.isArray(base)) return base.map((item) => member(item, name, rt, span));
  if (isContext(base)) {
    if (Object.prototype.hasOwnProperty.call(base, name)) return base[name];
    return rt.warn("UNKNOWN_FIELD", `There is no field "${name}" here. The fields are: ${Object.keys(base).join(", ") || "(none)"}.`, span);
  }
  const offset = (v) => v.offset === null && !v.zone ? null : new FeelDTDuration(offsetOf(v));
  if (base instanceof FeelDate || base instanceof FeelDateTime) {
    switch (name) {
      case "year":
        return base.year;
      case "month":
        return base.month;
      case "day":
        return base.day;
      case "weekday":
        return ((daysFromCivil(base.year, base.month, base.day) + 3) % 7 + 7) % 7 + 1;
    }
  }
  if (base instanceof FeelTime || base instanceof FeelDateTime) {
    switch (name) {
      case "hour":
        return base.hour;
      case "minute":
        return base.minute;
      case "second":
        return base.second;
      case "time offset":
        return offset(base);
      case "timezone":
        return base.zone;
    }
  }
  if (base instanceof FeelYMDuration) {
    if (name === "years") return Math.trunc(base.months / 12);
    if (name === "months") return base.months % 12;
  }
  if (base instanceof FeelDTDuration) {
    const s = base.seconds;
    switch (name) {
      case "days":
        return Math.trunc(s / 86400);
      case "hours":
        return Math.trunc(s % 86400 / 3600);
      case "minutes":
        return Math.trunc(s % 3600 / 60);
      case "seconds":
        return roundNumber(s % 60);
    }
  }
  if (base instanceof FeelRange) {
    switch (name) {
      case "start":
        return base.low;
      case "end":
        return base.high;
      case "start included":
        return base.lowInclusive;
      case "end included":
        return base.highInclusive;
    }
  }
  return rt.warn("UNKNOWN_FIELD", `A value of type ${typeOf(base)} has no field "${name}".`, span);
}
function filter(node, scope, rt) {
  const base = evaluate(node.expr, scope, rt);
  if (base === null) return null;
  const list2 = Array.isArray(base) ? base : [base];
  rt.muted++;
  let index;
  try {
    index = evaluate(node.filter, scope, rt);
  } finally {
    rt.muted--;
  }
  if (typeof index === "number") {
    if (!Number.isInteger(index) || index === 0) return rt.warn("BAD_INDEX", `A list position must be a whole number and not 0, but it is ${index}.`, node.filter);
    const i = index > 0 ? index - 1 : list2.length + index;
    return i >= 0 && i < list2.length ? list2[i] : null;
  }
  const out = [];
  for (const item of list2) {
    const vars = isContext(item) ? { item, ...item } : { item };
    const r = evaluate(node.filter, new Scope(vars, scope), rt);
    if (typeof r === "number" && Number.isInteger(r) && r !== 0) {
      const i = r > 0 ? r - 1 : list2.length + r;
      return i >= 0 && i < list2.length ? list2[i] : null;
    }
    if (r === true) out.push(item);
  }
  return out;
}
function call(node, scope, rt) {
  const fnName = node.fn.type === "name" ? node.fn.name : node.fn.type === "path" ? node.fn.name : "the function";
  let fn = evaluate(node.fn, scope, rt);
  if (!(fn instanceof FeelFunction) && fn !== null && node.fn.type === "name") fn = rt.builtin(node.fn.name) ?? fn;
  const args = node.args.map((a) => evaluate(a, scope, rt));
  if (!(fn instanceof FeelFunction)) {
    if (fn !== null) rt.warn("NOT_A_FUNCTION", `"${fnName}" is not a function, it is ${describe(fn)}.`, node.fn);
    return null;
  }
  let positional = args;
  if (node.names) {
    const signatures = fn.signatures ?? [fn.parameters];
    const names = node.names;
    const sig = signatures.find((s) => names.every((n) => s.includes(n) || s.includes(n + "...")));
    if (!sig) {
      const known2 = signatures.map((s) => `(${s.join(", ")})`).join(" or ");
      return rt.warn("BAD_ARGUMENT", `"${fnName}" has no parameter with one of these names: ${names.join(", ")}. Its parameters are ${known2}.`, node);
    }
    const places = names.map((n) => sig.indexOf(n) >= 0 ? sig.indexOf(n) : sig.indexOf(n + "..."));
    positional = Array.from({ length: Math.max(...places) + 1 }, () => null);
    names.forEach((_n, i) => positional[places[i]] = args[i]);
    positional.names = names;
  }
  const before2 = rt.span;
  rt.span = node;
  try {
    return fn.invoke(positional);
  } finally {
    rt.span = before2;
  }
}
function iterate(iterators, index, scope, rt, extra, body) {
  let stopped = false;
  const step = (i, s) => {
    if (i === iterators.length) {
      if (!body(s)) stopped = true;
      return true;
    }
    const it = iterators[i];
    let values;
    const first = evaluate(it.in, s, rt);
    if (it.to) {
      const last = evaluate(it.to, s, rt);
      if (first instanceof FeelDate && last instanceof FeelDate) {
        const from = daysFromCivil(first.year, first.month, first.day);
        const to = daysFromCivil(last.year, last.month, last.day);
        if (Math.abs(to - from) > 1e6) {
          rt.warn("BAD_ITERATION", "The range in the loop is too large (more than 1,000,000 steps).", it.in);
          return false;
        }
        const days = [];
        for (let n = from; from <= to ? n <= to : n >= to; n += from <= to ? 1 : -1) {
          const c = civilFromDays(n);
          days.push(new FeelDate(c.year, c.month, c.day));
        }
        for (const v of days) {
          if (!step(i + 1, new Scope({ [it.name]: v }, s))) return false;
          if (stopped) return true;
        }
        return true;
      }
      if (typeof first !== "number" || typeof last !== "number" || !Number.isSafeInteger(first) || !Number.isSafeInteger(last)) {
        rt.warn("BAD_ITERATION", `A range in a loop needs two whole numbers, but got ${describe(first)} and ${describe(last)}.`, it.in);
        return false;
      }
      if (Math.abs(last - first) > 1e6) {
        rt.warn("BAD_ITERATION", "The range in the loop is too large (more than 1,000,000 steps).", it.in);
        return false;
      }
      values = [];
      if (first <= last) for (let n = first; n <= last; n++) values.push(n);
      else for (let n = first; n >= last; n--) values.push(n);
    } else if (Array.isArray(first)) values = first;
    else if (first instanceof FeelRange && typeof first.low === "number" && typeof first.high === "number") {
      if (!Number.isSafeInteger(Math.floor(first.low)) || !Number.isSafeInteger(Math.ceil(first.high))) {
        rt.warn("BAD_ITERATION", `A range in a loop needs numbers that are not larger than 9007199254740991, but got ${describe(first.low)} and ${describe(first.high)}.`, it.in);
        return false;
      }
      if (first.high - first.low > 1e6) {
        rt.warn("BAD_ITERATION", "The range in the loop is too large (more than 1,000,000 steps).", it.in);
        return false;
      }
      if (first.low > first.high) {
        rt.warn("BAD_ITERATION", `The range ${first} starts after its end, so a loop cannot go through it.`, it.in);
        return false;
      }
      values = [];
      for (let n = first.lowInclusive ? first.low : first.low + 1; first.highInclusive ? n <= first.high : n < first.high; n++) values.push(n);
    } else if (first instanceof FeelRange) {
      rt.warn("BAD_ITERATION", `A loop can go through a range of whole numbers only, but the range is ${first}.`, it.in);
      return false;
    } else if (first === null) {
      rt.warn("BAD_ITERATION", `"${it.name}" cannot go through the list, because the list is null.`, it.in);
      return false;
    } else values = [first];
    for (const v of values) {
      if (!step(i + 1, new Scope({ [it.name]: v }, s))) return false;
      if (stopped) return true;
    }
    return true;
  };
  return step(index, new Scope(extra, scope));
}
function instanceOf(v, t, rt, span) {
  const r = conformsTo(v, t, rt);
  if (r === null) return rt.warn("UNKNOWN_TYPE", `The type "${t.kind === "named" ? t.name : t.kind}" is not known.`, span);
  return r;
}
var TYPE_ALIASES = {
  dateTime: "date and time",
  dayTimeDuration: "days and time duration",
  yearMonthDuration: "years and months duration",
  "days and time duration": "days and time duration",
  "years and months duration": "years and months duration"
};
function conformsTo(v, t, rt) {
  const kind = typeOf(v);
  switch (t.kind) {
    case "named": {
      const name = TYPE_ALIASES[t.name] ?? t.name;
      if (name === "Null") return v === null;
      if (name === "Any") return v !== null;
      if (["number", "string", "boolean", "date", "time", "date and time", "days and time duration", "years and months duration", "context", "list", "function", "range"].includes(name))
        return kind === name;
      if (name === "duration") return kind === "days and time duration" || kind === "years and months duration";
      const check = rt.resolveType?.(name);
      return check ? check(v) : null;
    }
    case "list":
      if (!Array.isArray(v)) return false;
      for (const item of v) {
        const r = conformsTo(item, t.of, rt);
        if (r !== true) return r;
      }
      return true;
    case "range":
      if (!(v instanceof FeelRange)) return false;
      return conformsTo(v.low ?? v.high, t.of, rt);
    case "context":
      if (!isContext(v)) return false;
      for (const f of t.fields) {
        if (!Object.prototype.hasOwnProperty.call(v, f.name)) return false;
        if (v[f.name] === null) continue;
        const r = conformsTo(v[f.name], f.type, rt);
        if (r !== true) return r;
      }
      return true;
    case "function":
      return v instanceof FeelFunction;
  }
}
function usesInput(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(usesInput);
  const n = node;
  if (n.type === "name" && n.name === "?") return true;
  for (const key of Object.keys(n)) if (key !== "start" && key !== "end" && typeof n[key] === "object" && usesInput(n[key])) return true;
  return false;
}
function matchTests(tests, value, scope, rt) {
  let sawNull = false;
  for (const t of tests) {
    const r = matchTest(t, value, scope, rt);
    if (r === true) return true;
    if (r === null) sawNull = true;
  }
  return sawNull ? null : false;
}
function matchTest(test, value, scope, rt) {
  if (test.type === "any") return true;
  if (test.type === "unaryTests") {
    const r = matchTests(test.tests, value, scope, rt);
    return test.negate ? r === null ? null : !r : r;
  }
  if (test.type === "unaryCmp") {
    const limit = evaluate(test.expr, scope, rt);
    if (test.op === "=" || test.op === "!=") {
      const eq2 = feelEquals(value, limit);
      return eq2 === null ? null : test.op === "=" ? eq2 : !eq2;
    }
    if (value === null || limit === null) return null;
    const c = feelCompare(value, limit);
    if (c === null) return rt.warn("BAD_COMPARE", `The test '${test.op} ${formatValue(limit)}' cannot be used on ${describe(value)}.`, test);
    return compareResult(test.op, c);
  }
  const inner = new Scope({ "?": value }, scope);
  const v = evaluate(test, inner, rt);
  if (usesInput(test)) {
    if (v === null || typeof v === "boolean") return v;
    return rt.warn("BAD_TEST", `A test with '?' must give true or false, but it gives ${describe(v)}.`, test);
  }
  if (v instanceof FeelRange) {
    const r = rangeIncludes(v, value);
    if (r === null && value !== null && v.form !== "null") rt.warn("BAD_COMPARE", `The range ${v} cannot be used on ${describe(value)}.`, test);
    return r;
  }
  if (Array.isArray(v)) {
    if (Array.isArray(value) && feelEquals(value, v) === true) return true;
    for (const item of v) {
      if (item instanceof FeelRange ? rangeIncludes(item, value) === true : feelEquals(value, item) === true) return true;
    }
    return false;
  }
  if (typeof v === "boolean" && typeof value !== "boolean" && value !== null) return v;
  const eq = feelEquals(value, v);
  if (eq === null) return rt.warn("BAD_COMPARE", `The test value ${describe(v)} cannot be compared with the input ${describe(value)}.`, test);
  return eq;
}
function evaluateTests(node, value, scope, rt) {
  return matchTest(node, value, scope, rt);
}

// ../engine/src/feel/names.ts
function findUnknownNames(root, isKnown, isKnownMember, intoFilters = false) {
  const found = [];
  const walk = (node, locals) => {
    switch (node.type) {
      case "name":
        if (node.name !== "?" && !locals.has(node.name) && !isKnown(node.name)) found.push({ name: node.name, span: { start: node.start, end: node.end } });
        return;
      case "context": {
        const inner = new Set(locals);
        for (const e of node.entries) {
          walk(e.value, inner);
          inner.add(e.key);
        }
        return;
      }
      case "for":
      case "quantified": {
        const inner = new Set(locals);
        if (node.type === "for") inner.add("partial");
        for (const it of node.iterators) {
          walk(it.in, inner);
          if (it.to) walk(it.to, inner);
          inner.add(it.name);
        }
        walk(node.body, inner);
        return;
      }
      case "function": {
        const inner = new Set(locals);
        for (const p of node.params) inner.add(p.name);
        walk(node.body, inner);
        return;
      }
      case "filter":
        walk(node.expr, locals);
        if (intoFilters) walk(node.filter, /* @__PURE__ */ new Set([...locals, "item"]));
        return;
      case "path":
        if (isKnownMember && node.expr.type === "name" && !locals.has(node.expr.name) && isKnown(node.expr.name) && !isKnownMember(node.expr.name, node.name)) {
          found.push({ name: `${node.expr.name}.${node.name}`, span: { start: node.start, end: node.end } });
          return;
        }
        walk(node.expr, locals);
        return;
      case "call":
        walk(node.fn, locals);
        node.args.forEach((a) => walk(a, locals));
        return;
      case "list":
        node.items.forEach((a) => walk(a, locals));
        return;
      case "range":
        walk(node.low, locals);
        walk(node.high, locals);
        return;
      case "unaryCmp":
      case "neg":
      case "instanceOf":
        walk(node.expr, locals);
        return;
      case "binary":
        walk(node.left, locals);
        walk(node.right, locals);
        return;
      case "between":
        walk(node.expr, locals);
        walk(node.low, locals);
        walk(node.high, locals);
        return;
      case "in":
        walk(node.expr, locals);
        node.tests.forEach((a) => walk(a, locals));
        return;
      case "if":
        walk(node.cond, locals);
        walk(node.then, locals);
        walk(node.else, locals);
        return;
      case "unaryTests":
        node.tests.forEach((a) => walk(a, locals));
        return;
    }
  };
  walk(root, /* @__PURE__ */ new Set());
  return found;
}

// ../engine/src/feel/index.ts
var NameSet = class _NameSet {
  static {
    this.ids = /* @__PURE__ */ new Map();
  }
  /** The names with spaces as an index for the parser. Built once. */
  get index() {
    return this.built ??= buildNameIndex(this.names);
  }
  constructor(names) {
    const set = new Set(BUILTIN_NAMES);
    for (const n of names) {
      const t = n.trim().replace(/\s+/g, " ");
      if (t) set.add(t);
    }
    this.names = [...set].sort();
    const key = this.names.join("");
    let id = _NameSet.ids.get(key);
    if (id === void 0) {
      if (_NameSet.ids.size > 200) _NameSet.ids.clear();
      id = nextNameSetId++;
      _NameSet.ids.set(key, id);
    }
    this.id = id;
  }
};
var nextNameSetId = 1;
var cache = /* @__PURE__ */ new Map();
function compile(source, mode, names) {
  const key = `${names.id}${mode}${source}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out = { mode, source };
  try {
    const p = new Parser(source, { index: names.index });
    out.node = mode === "expression" ? p.parseExpression() : p.parseUnaryTests();
  } catch (e) {
    if (e instanceof RangeError) {
      out.error = { severity: "error", code: "FEEL_SYNTAX", message: "The expression is nested too deeply.", span: { start: 0, end: source.length }, source };
    } else if (!(e instanceof FeelSyntaxError)) throw e;
    else
      out.error = {
        severity: "error",
        code: "FEEL_SYNTAX",
        message: e.message.endsWith(".") ? e.message : e.message + ".",
        span: { start: e.start, end: e.end },
        source
      };
  }
  if (cache.size > 2e4) cache.clear();
  cache.set(key, out);
  return out;
}
var ERROR_CODES = /* @__PURE__ */ new Set([
  "FEEL_SYNTAX",
  "UNKNOWN_NAME",
  "NOT_A_FUNCTION",
  "UNKNOWN_TYPE",
  "UNSUPPORTED",
  "BAD_EXPRESSION",
  "CYCLE",
  "BROKEN_LINK",
  "IMPORT_MISSING",
  "IMPORT_NAMESPACE_MISMATCH",
  "IMPORT_ELEMENT_MISSING",
  "NO_LOGIC",
  "RECURSION",
  "TOO_DEEP",
  "HIT_POLICY_UNIQUE",
  "HIT_POLICY_ANY",
  "HIT_POLICY_PRIORITY",
  "HIT_POLICY_COLLECT"
]);
function warningToIssue(w, extra = {}) {
  return {
    severity: ERROR_CODES.has(w.code) ? "error" : "warning",
    code: w.code,
    message: w.message,
    ...w.span ? { span: { start: w.span.start, end: w.span.end } } : {},
    ...w.source !== void 0 ? { source: w.source } : {},
    ...extra
  };
}
function collectNames(v, into, depth = 0) {
  if (depth > 6 || v === null) return;
  if (Array.isArray(v)) {
    for (const item of v.slice(0, 20)) collectNames(item, into, depth + 1);
  } else if (isContext(v)) {
    for (const k of Object.keys(v)) {
      into.add(k);
      collectNames(v[k], into, depth + 1);
    }
  }
}
function prepare(context, extraNames) {
  const vars = fromJson(context ?? {});
  const set = new Set(extraNames ?? []);
  collectNames(vars, set);
  return { vars, names: new NameSet(set) };
}
function runtime(options) {
  const now = options?.now;
  return new Runtime(now ? () => now : void 0);
}
function safely(run, rt) {
  try {
    return run();
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return rt.warn("TOO_DEEP", "The expression is nested too deeply, or a function calls itself too many times. The result is null.");
  }
}
function evaluateFeel(text, context, options) {
  const { vars, names } = prepare(context, options?.names);
  const c = compile(text, "expression", names);
  if (!c.node) return { value: null, json: null, issues: [c.error] };
  const rt = runtime(options);
  const value = safely(() => evaluate(c.node, new Scope(vars), rt), rt);
  return { value, json: toJson(value), issues: rt.warnings.map((w) => warningToIssue(w, { source: text })) };
}
function evaluateUnaryTests(text, input, context, options) {
  const { vars, names } = prepare(context, options?.names);
  const c = compile(text, "unaryTests", names);
  if (!c.node) return { matches: null, issues: [c.error] };
  const rt = runtime(options);
  const matches = safely(() => evaluateTests(c.node, fromJson(input), new Scope(vars), rt), rt);
  return { matches, issues: rt.warnings.map((w) => warningToIssue(w, { source: text })) };
}
function renameInFeel(text, from, to, opts = {}) {
  const name = from.trim().replace(/\s+/g, " ");
  if (!name || !text.trim()) return text;
  const c = compile(text, opts.mode ?? "expression", new NameSet([...opts.names ?? [], name]));
  if (!c.node) return null;
  const spans = findUnknownNames(c.node, (n) => n !== name, void 0, true).map((u) => u.span).sort((a, b) => b.start - a.start);
  let out = text;
  for (const s of spans) out = out.slice(0, s.start) + to + out.slice(s.end);
  return out;
}
function renameFieldInFeel(text, from, to, types, opts = {}) {
  if (!text.trim()) return { text, unsure: 0 };
  const c = compile(text, opts.mode ?? "expression", new NameSet([...opts.names ?? [], from]));
  if (!c.node) return null;
  const spans = [];
  let unsure = 0;
  const hit = (start, end) => spans.push({ start, end });
  const memberStart = (from2) => {
    let p = from2;
    const skip = (brackets) => {
      for (; ; ) {
        if (/\s/.test(text[p] ?? "")) p++;
        else if (text.startsWith("/*", p)) {
          const end = text.indexOf("*/", p + 2);
          p = end < 0 ? text.length : end + 2;
        } else if (text.startsWith("//", p)) {
          const end = text.indexOf("\n", p);
          p = end < 0 ? text.length : end + 1;
        } else if (brackets && text[p] === ")") p++;
        else return;
      }
    };
    skip(true);
    if (text[p] === ".") p++;
    skip(false);
    return p;
  };
  const nameType = (node, frames) => {
    if (node.name === "?") return opts.input;
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if ("locals" in f) {
        if (f.locals.has(node.name)) return f.locals.get(node.name);
        continue;
      }
      if (node.name === "item" && !(f.item !== void 0 && types.has?.(f.item, "item"))) return f.item;
      if (f.item === void 0) {
        if (node.name === from && types.ofName(from) === void 0) {
          unsure++;
          return void 0;
        }
        continue;
      }
      if (node.name === from && types.isOwner(f.item)) {
        const outside = types.isName?.(from) || frames.slice(0, i).some((o) => "locals" in o && o.locals.has(from));
        if (outside) unsure++;
        else hit(node.start, node.end);
        return types.field(f.item, from);
      }
      if (node.name === to && types.isOwner(f.item)) unsure++;
      const t = types.field(f.item, node.name);
      if (t !== void 0 || types.has?.(f.item, node.name)) return t;
    }
    return types.ofName(node.name);
  };
  const walk = (node, frames) => {
    switch (node.type) {
      case "name":
        return nameType(node, frames);
      case "path": {
        const base = walk(node.expr, frames);
        if (base === void 0) {
          if (node.name === from) unsure++;
          return void 0;
        }
        if (node.name === from && types.isOwner(base)) {
          hit(memberStart(node.expr.end), node.end);
        }
        return types.field(base, node.name);
      }
      case "filter": {
        const base = walk(node.expr, frames);
        walk(node.filter, [...frames, { item: base }]);
        return base;
      }
      case "context": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        for (const e of node.entries) locals.set(e.key, walk(e.value, inner));
        return void 0;
      }
      case "for":
      case "quantified": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        if (node.type === "for") locals.set("partial", void 0);
        for (const it of node.iterators) {
          const t = walk(it.in, inner);
          if (it.to) walk(it.to, inner);
          locals.set(it.name, it.to ? void 0 : t);
        }
        const body = walk(node.body, inner);
        return node.type === "for" ? body : void 0;
      }
      case "function": {
        const locals = /* @__PURE__ */ new Map();
        for (const p of node.params) locals.set(p.name, void 0);
        walk(node.body, [...frames, { locals }]);
        return void 0;
      }
      case "call": {
        node.args.forEach((a) => walk(a, frames));
        const fn = node.fn;
        if (fn.type === "name") {
          const local = frames.some((f) => "locals" in f && f.locals.has(fn.name));
          return local ? void 0 : types.resultOf?.(fn.name);
        }
        walk(fn, frames);
        return void 0;
      }
      case "list": {
        const all = node.items.map((a) => walk(a, frames));
        return all.every((t) => t === all[0]) ? all[0] : void 0;
      }
      case "if": {
        walk(node.cond, frames);
        const a = walk(node.then, frames);
        const b = walk(node.else, frames);
        return a === b ? a : void 0;
      }
      case "range":
        walk(node.low, frames);
        walk(node.high, frames);
        return void 0;
      case "unaryCmp":
      case "neg":
      case "instanceOf":
        walk(node.expr, frames);
        return void 0;
      case "binary":
        walk(node.left, frames);
        walk(node.right, frames);
        return void 0;
      case "between":
        walk(node.expr, frames);
        walk(node.low, frames);
        walk(node.high, frames);
        return void 0;
      case "in":
        walk(node.expr, frames);
        node.tests.forEach((a) => walk(a, frames));
        return void 0;
      case "unaryTests":
        node.tests.forEach((a) => walk(a, frames));
        return void 0;
      default:
        return void 0;
    }
  };
  const type = walk(c.node, opts.item ? [{ item: opts.item.type }, ...opts.inside?.size ? [{ locals: opts.inside }] : []] : []);
  let out = text;
  for (const s of spans.sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + to + out.slice(s.end);
  return { text: out, unsure, type };
}
function checkFeel(text, opts = {}) {
  const c = compile(text, opts.mode ?? "expression", new NameSet(opts.names ?? []));
  return c.error ? [c.error] : [];
}
var BUILTIN_SET = new Set(BUILTIN_NAMES);
function unknownNamesInFeel(text, opts) {
  const known2 = new Set(opts.names);
  const c = compile(text, opts.mode ?? "expression", new NameSet([.../* @__PURE__ */ new Set([...known2, ...opts.fields ?? []])]));
  if (!c.node) return [c.error];
  const member2 = opts.members ? (base, name) => {
    const list2 = opts.members(base);
    return list2 === void 0 || new Set(list2).has(name);
  } : void 0;
  return findUnknownNames(c.node, (n) => known2.has(n) || BUILTIN_SET.has(n), member2).map((u) => {
    const dot = u.name.indexOf(".");
    const field = dot > 0 && member2 && known2.has(u.name.slice(0, dot));
    return {
      severity: "error",
      code: field ? "UNKNOWN_FIELD" : "UNKNOWN_NAME",
      message: field ? `There is no field "${u.name.slice(dot + 1)}" in "${u.name.slice(0, dot)}".` : `The name "${u.name}" is not known here.`,
      span: u.span,
      source: text
    };
  });
}

// ../engine/src/feel/types.ts
var ANY = { kind: "any" };
var NULL = { kind: "null" };
var NUMBER = { kind: "number" };
var STRING = { kind: "string" };
var BOOLEAN = { kind: "boolean" };
var SIMPLE = /* @__PURE__ */ new Set(["number", "string", "boolean", "date", "time", "date and time", "days and time duration", "years and months duration"]);
var listOf = (of) => ({ kind: "list", of });
var isSimple = (t) => SIMPLE.has(t.kind);
var PROPERTIES = {
  date: { year: NUMBER, month: NUMBER, day: NUMBER, weekday: NUMBER },
  time: { hour: NUMBER, minute: NUMBER, second: NUMBER, "time offset": { kind: "days and time duration" }, timezone: STRING },
  "date and time": { year: NUMBER, month: NUMBER, day: NUMBER, weekday: NUMBER, hour: NUMBER, minute: NUMBER, second: NUMBER, "time offset": { kind: "days and time duration" }, timezone: STRING },
  "years and months duration": { years: NUMBER, months: NUMBER },
  "days and time duration": { days: NUMBER, hours: NUMBER, minutes: NUMBER, seconds: NUMBER }
};
var WORDS = {
  number: "a number",
  string: "a string",
  boolean: "a boolean",
  date: "a date",
  time: "a time",
  "date and time": "a date and time",
  "days and time duration": "a days and time duration",
  "years and months duration": "a years and months duration"
};
function typeText(t, depth = 0) {
  switch (t.kind) {
    case "any":
      return "not known";
    case "null":
      return "null";
    case "list":
      return t.name ?? `list of ${t.of.kind === "any" ? "values" : typeText(t.of, depth + 1)}`;
    case "context": {
      if (t.name) return t.name;
      const names = Object.keys(t.fields);
      if (depth > 0 || !names.length) return "context";
      return `context with ${names.length === 1 ? "the field" : "the fields"} ${names.slice(0, 6).join(", ")}${names.length > 6 ? ", ..." : ""}`;
    }
    case "range":
      return `range of ${t.of.kind === "any" ? "values" : typeText(t.of, depth + 1)}`;
    case "function":
      return t.params ? `function (${t.params.map((p) => p.name).join(", ")})${t.result.kind === "any" ? "" : ` that gives ${typeText(t.result, depth + 1)}`}` : "function";
    default:
      return t.name && t.name !== t.kind ? `${t.name} (${t.kind})` : t.kind;
  }
}
function aType(t) {
  if (isSimple(t)) return WORDS[t.kind];
  if (t.kind === "list") return "a list";
  if (t.kind === "context") return t.name ? `a value of the type ${t.name}` : "a context";
  if (t.kind === "range") return "a range";
  if (t.kind === "function") return "a function";
  return t.kind === "null" ? "null" : "a value";
}
function fieldsOfType(t) {
  if (t.kind === "list") return fieldsOfType(t.of).map((f) => ({ name: f.name, type: listOf(f.type) }));
  if (t.kind === "context") return Object.keys(t.fields).map((name) => ({ name, type: t.fields[name] }));
  if (t.kind === "range") return [{ name: "start", type: t.of }, { name: "end", type: t.of }, { name: "start included", type: BOOLEAN }, { name: "end included", type: BOOLEAN }];
  const p = PROPERTIES[t.kind];
  return p ? Object.keys(p).map((name) => ({ name, type: p[name] })) : [];
}
function same2(a, b, depth = 0) {
  if (a.kind !== b.kind || depth > 12) return false;
  if (a.kind === "list" && b.kind === "list") return same2(a.of, b.of, depth + 1);
  if (a.kind === "range" && b.kind === "range") return same2(a.of, b.of, depth + 1);
  if (a.kind === "context" && b.kind === "context") {
    const ka = Object.keys(a.fields);
    return ka.length === Object.keys(b.fields).length && ka.every((k) => b.fields[k] !== void 0 && same2(a.fields[k], b.fields[k], depth + 1));
  }
  return a.kind !== "function";
}
function unify(a, b) {
  if (a.kind === "null") return b;
  if (b.kind === "null") return a;
  if (a.kind === "any" || b.kind === "any") return ANY;
  if (a.kind === "list" && b.kind === "list") return listOf(unify(a.of, b.of));
  return same2(a, b) ? oneOf(a, b) : ANY;
}
function oneOf(a, b, depth = 0) {
  if (depth > 12) return a;
  if (a.kind === "list" && b.kind === "list") return listOf(oneOf(a.of, b.of, depth + 1));
  if (a.kind === "range" && b.kind === "range") return { ...a, of: oneOf(a.of, b.of, depth + 1) };
  if (a.kind !== "context" || b.kind !== "context") return a;
  const fields = {};
  for (const k of Object.keys(a.fields)) fields[k] = oneOf(a.fields[k], b.fields[k] ?? a.fields[k], depth + 1);
  const { name: _name, ...rest } = a;
  return { ...rest, fields, ...a.name !== void 0 && a.name === b.name ? { name: a.name } : {} };
}
function clash(a, b) {
  return isSimple(a) && isSimple(b) && a.kind !== b.kind;
}
var DTD = "days and time duration";
var YMD = "years and months duration";
var DT = "date and time";
function arithmetic2(op, a, b) {
  const duration = (t) => t === DTD || t === YMD;
  switch (op) {
    case "+":
      if (a === b && (a === "number" || a === "string" || duration(a))) return a;
      if ((a === "date" || a === DT) && duration(b)) return a;
      if (duration(a) && (b === "date" || b === DT)) return b;
      if (a === "time" && b === DTD) return "time";
      if (a === DTD && b === "time") return "time";
      return void 0;
    case "-":
      if (a === b && (a === "number" || duration(a))) return a;
      if (a === b && (a === "date" || a === DT || a === "time")) return DTD;
      if (a === "date" && b === DT || a === DT && b === "date") return DTD;
      if ((a === "date" || a === DT) && duration(b)) return a;
      if (a === "time" && b === DTD) return "time";
      return void 0;
    case "*":
      if (a === "number" && b === "number") return "number";
      if (duration(a) && b === "number") return a;
      if (a === "number" && duration(b)) return b;
      return void 0;
    case "/":
      if (a === "number" && b === "number") return "number";
      if (duration(a) && b === "number") return a;
      if (duration(a) && a === b) return "number";
      return void 0;
    case "**":
      return a === "number" && b === "number" ? "number" : void 0;
    default:
      return void 0;
  }
}
var OP_WORD = { "+": "add", "-": "subtract", "*": "multiply", "/": "divide", "**": "raise" };
var SIGNATURES = {
  date: [["s", "date"], ["date", "date"], ["n n n", "date"]],
  time: [["s", "time"], ["time", "time"], ["date", "time"], ["n n n dur?", "time"]],
  "date and time": [["s", DT], ["date", DT], ["date time", DT]],
  duration: [["s", "any"]],
  "years and months duration": [["date date", YMD]],
  number: [["any any? any?", "number"]],
  string: [["any", "string"]],
  context: [["any", "any"]],
  not: [["b", "boolean"]],
  substring: [["s n n?", "string"]],
  "string length": [["s", "number"]],
  "upper case": [["s", "string"]],
  "lower case": [["s", "string"]],
  "substring before": [["s s", "string"]],
  "substring after": [["s s", "string"]],
  replace: [["s s s s?", "string"]],
  contains: [["s s", "boolean"]],
  "starts with": [["s s", "boolean"]],
  "ends with": [["s s", "boolean"]],
  matches: [["s s s?", "boolean"]],
  split: [["s s", "list:string"]],
  "string join": [["list s? s?", "string"]],
  "list contains": [["list any", "boolean"]],
  count: [["any*", "number"]],
  min: [["any*", "elem"]],
  max: [["any*", "elem"]],
  sum: [["nums*", "number"]],
  mean: [["nums*", "number"]],
  product: [["nums*", "number"]],
  median: [["nums*", "number"]],
  stddev: [["nums*", "number"]],
  mode: [["nums*", "list:number"]],
  all: [["any*", "boolean"]],
  any: [["any*", "boolean"]],
  sublist: [["list n n?", "list0"]],
  append: [["list any*", "lists"]],
  concatenate: [["list*", "lists"]],
  "insert before": [["list n any", "any"]],
  remove: [["list n", "list0"]],
  "list replace": [["list any any", "any"]],
  reverse: [["list", "list0"]],
  "index of": [["list any", "list:number"]],
  union: [["list*", "lists"]],
  "distinct values": [["list", "list0"]],
  flatten: [["list", "list:any"]],
  sort: [["list fn?", "list0"]],
  decimal: [["n n", "number"]],
  floor: [["n n?", "number"]],
  ceiling: [["n n?", "number"]],
  "round up": [["n n?", "number"]],
  "round down": [["n n?", "number"]],
  "round half up": [["n n?", "number"]],
  "round half down": [["n n?", "number"]],
  abs: [["numdur", "arg0"]],
  modulo: [["n n", "number"]],
  sqrt: [["n", "number"]],
  log: [["n", "number"]],
  exp: [["n", "number"]],
  odd: [["n", "boolean"]],
  even: [["n", "boolean"]],
  now: [["", DT]],
  today: [["", "date"]],
  "day of week": [["date", "string"]],
  "month of year": [["date", "string"]],
  "day of year": [["date", "number"]],
  "week of year": [["date", "number"]],
  is: [["any any", "boolean"]],
  range: [["s", "any"]],
  "get value": [["any any", "any"]],
  "get entries": [["any", "list:any"]],
  "context put": [["any*", "any"]],
  "context merge": [["any*", "any"]]
};
for (const name of ["before", "after", "meets", "met by", "overlaps", "overlaps before", "overlaps after", "finishes", "finished by", "includes", "during", "starts", "started by", "coincides"]) SIGNATURES[name] = [["any any", "boolean"]];
var paramCache = /* @__PURE__ */ new Map();
function paramsOf(text) {
  let p = paramCache.get(text);
  if (!p) {
    p = text.split(" ").filter(Boolean).map((t) => ({ token: t.replace(/[?*]$/, ""), optional: t.endsWith("?"), rest: t.endsWith("*") }));
    paramCache.set(text, p);
  }
  return p;
}
var PARAM_WORD = { n: "a number", s: "a string", b: "a boolean", date: "a date", time: "a time", dur: "a duration", numdur: "a number or a duration", nums: "a number" };
function accepts(token2, arg) {
  if (token2 === "nums") return arg.kind === "list" ? !isSimple(arg.of) || arg.of.kind === "number" : !isSimple(arg) || arg.kind === "number";
  if (!isSimple(arg)) return true;
  switch (token2) {
    case "n":
      return arg.kind === "number";
    case "s":
      return arg.kind === "string";
    case "b":
      return arg.kind === "boolean";
    case "date":
      return arg.kind === "date" || arg.kind === DT;
    case "time":
      return arg.kind === "time" || arg.kind === DT;
    case "dur":
      return arg.kind === DTD || arg.kind === YMD;
    case "numdur":
      return arg.kind === "number" || arg.kind === DTD || arg.kind === YMD;
    default:
      return true;
  }
}
function resultOf(token2, args) {
  const items = (t) => t.kind === "list" ? t.of : t;
  switch (token2) {
    case "any":
      return ANY;
    case "arg0":
      return args[0] && isSimple(args[0]) ? args[0] : ANY;
    case "elem":
      return args.length ? args.map(items).reduce(unify) : ANY;
    case "list0":
      return !args[0] || args[0].kind === "any" || args[0].kind === "null" ? listOf(ANY) : args[0].kind === "list" ? args[0] : listOf(args[0]);
    case "lists":
      return listOf(args.length ? args.map(items).reduce((a, b) => a.kind === "any" || b.kind === "any" ? ANY : unify(a, b)) : ANY);
    default:
      if (token2.startsWith("list:")) return listOf(resultOf(token2.slice(5), args));
      return SIMPLE.has(token2) ? { kind: token2 } : ANY;
  }
}
function fromTypeNode(t, scope) {
  if (!t) return ANY;
  switch (t.kind) {
    case "named": {
      if (SIMPLE.has(t.name)) return { kind: t.name };
      return scope.name(`\0type ${t.name}`) ?? ANY;
    }
    case "list":
      return listOf(fromTypeNode(t.of, scope));
    case "range":
      return { kind: "range", of: fromTypeNode(t.of, scope) };
    case "context": {
      const fields = {};
      for (const f of t.fields) fields[f.name] = fromTypeNode(f.type, scope);
      return { kind: "context", fields };
    }
    case "function":
      return { kind: "function", result: fromTypeNode(t.result, scope) };
  }
}
function checkTypes(root, scope, isBuiltin = (n) => SIGNATURES[n] !== void 0) {
  const warnings = [];
  const seen = [];
  const warn = (node, message) => {
    if (!warnings.some((w) => w.span.start === node.start && w.span.end === node.end)) warnings.push({ message, span: { start: node.start, end: node.end } });
  };
  const nameType = (name, frames) => {
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if ("locals" in f) {
        if (f.locals.has(name)) return f.locals.get(name);
        continue;
      }
      const item = f.item;
      if (item.kind === "context") {
        if (item.fields[name] !== void 0) return item.fields[name];
        if (name === "item") return item;
        if (item.open) return ANY;
        continue;
      }
      if (name === "item") return item;
      if (!isSimple(item)) return ANY;
    }
    return scope.name(name) ?? ANY;
  };
  const member2 = (base, name, node) => {
    switch (base.kind) {
      case "any":
      case "null":
        return ANY;
      case "list":
        return listOf(member2(base.of, name, node));
      case "context": {
        const t = base.fields[name];
        if (t !== void 0) return t;
        if (base.open) return ANY;
        const names = Object.keys(base.fields);
        warn(node, `${base.name ? `The type ${base.name}` : "This context"} has no field "${name}". ${names.length ? `Its fields are: ${names.join(", ")}.` : "It has no fields."}`);
        return ANY;
      }
      case "range": {
        if (name === "start" || name === "end") return base.of;
        if (name === "start included" || name === "end included") return BOOLEAN;
        warn(node, `A range has no field "${name}". Its fields are: start, end, start included, end included. The result is null.`);
        return ANY;
      }
      case "function":
        return ANY;
      default: {
        const p = PROPERTIES[base.kind];
        if (p?.[name]) return p[name];
        warn(node, p ? `${cap(WORDS[base.kind])} has no field "${name}". Its fields are: ${Object.keys(p).join(", ")}. The result is null.` : `${cap(WORDS[base.kind])} has no fields, so ".${name}" gives null.`);
        return ANY;
      }
    }
  };
  const test = (input, node, frames) => {
    switch (node.type) {
      case "any":
        return;
      case "unaryTests":
        node.tests.forEach((t) => test(input, t, frames));
        return;
      case "unaryCmp": {
        const t = walk(node.expr, frames);
        if (clash(input, t)) warn(node, `The value is ${aType(input)}, and it is compared with ${aType(t)}. This test never matches.`);
        return;
      }
      case "range": {
        const of = walk(node, frames);
        if (of.kind === "range" && clash(input, of.of)) warn(node, `The value is ${aType(input)}, and the range is of ${typeText(of.of)} values. This test never matches.`);
        return;
      }
      case "list":
        if (input.kind !== "list") {
          node.items.forEach((t) => test(input, t, frames));
          seen.push({ node, type: listOf(ANY) });
          return;
        }
        walk(node, frames);
        return;
      default: {
        const t = walk(node, frames);
        if (t.kind === "boolean" && input.kind !== "boolean") return;
        if (clash(input, t)) warn(node, `The value is ${aType(input)}, and it is compared with ${aType(t)}. This test never matches.`);
      }
    }
  };
  const call2 = (node, frames) => {
    const args = node.args.map((a) => walk(a, frames));
    const fn = node.fn;
    let callee;
    let builtin;
    if (fn.type === "name") {
      const local = frames.some((f) => "locals" in f && f.locals.has(fn.name));
      const known2 = local ? nameType(fn.name, frames) : scope.name(fn.name);
      if (known2) callee = known2;
      else if (isBuiltin(fn.name) && SIGNATURES[fn.name]) builtin = fn.name;
      seen.push({ node: fn, type: callee ?? (builtin ? { kind: "function", result: ANY } : ANY) });
    } else callee = walk(fn, frames);
    if (builtin) {
      const sigs = SIGNATURES[builtin];
      if (node.names) return sigs.every((s) => s[1] === sigs[0][1]) ? resultOf(sigs[0][1], []) : ANY;
      const fitting = sigs.filter(([text2]) => {
        const p = paramsOf(text2);
        const min = p.filter((x) => !x.optional && !x.rest).length;
        return args.length >= min && (p.some((x) => x.rest) || args.length <= p.length);
      });
      if (!fitting.length) return sigs.every((s) => s[1] === sigs[0][1]) ? resultOf(sigs[0][1], args) : ANY;
      const paramAt = (text2, i2) => {
        const p = paramsOf(text2);
        return p[Math.min(i2, p.length - 1)];
      };
      const good = fitting.find(([text2]) => args.every((a, i2) => accepts(paramAt(text2, i2).token, a)));
      if (good) return resultOf(good[1], args);
      const [text, result] = fitting[0];
      const i = args.findIndex((a, k) => !accepts(paramAt(text, k).token, a));
      const token2 = paramAt(text, i).token;
      const what = token2 === "nums" && args[i].kind === "list" ? "a list of numbers" : PARAM_WORD[token2];
      warn(node.args[i], `Parameter ${i + 1} of "${builtin}" must be ${what}, but it gets ${args[i].kind === "list" ? `a list of ${typeText(args[i].of)} values` : aType(args[i])}. The result is null.`);
      return resultOf(result, args);
    }
    if (callee?.kind !== "function") return ANY;
    if (callee.params) {
      const params = callee.params;
      node.args.forEach((arg, i) => {
        const p = node.names ? params.find((x) => x.name === node.names[i]) : params[i];
        if (!p) return;
        const fault = misfit(args[i], p.type);
        if (fault) warn(arg, `The parameter "${p.name}"${callee.name ? ` of "${callee.name}"` : ""} has the type ${typeText(p.type)}, but it gets ${fault}. The call then gives null.`);
      });
    }
    return callee.result;
  };
  const walk = (node, frames) => {
    const type2 = typeOf2(node, frames);
    seen.push({ node, type: type2 });
    return type2;
  };
  const typeOf2 = (node, frames) => {
    switch (node.type) {
      case "num":
        return NUMBER;
      case "str":
        return STRING;
      case "bool":
        return BOOLEAN;
      case "null":
        return NULL;
      case "any":
        return ANY;
      case "temporal": {
        const v = node.value.trim();
        if (/^-?P/.test(v)) return { kind: /[DT]/.test(v.replace(/^-?P/, "")) ? DTD : YMD };
        if (/^-?\d{4,}-\d\d-\d\dT/.test(v)) return { kind: DT };
        if (/^-?\d{4,}-\d\d-\d\d$/.test(v)) return { kind: "date" };
        if (/^\d\d:\d\d/.test(v)) return { kind: "time" };
        return ANY;
      }
      case "name":
        return node.name === "?" ? scope.input ?? ANY : nameType(node.name, frames);
      case "list":
        return listOf(node.items.length ? node.items.map((i) => walk(i, frames)).reduce(unify) : ANY);
      case "context": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        const fields = {};
        for (const e of node.entries) {
          const t = walk(e.value, inner);
          locals.set(e.key, t);
          fields[e.key] = t;
        }
        return { kind: "context", fields };
      }
      case "range": {
        const low = walk(node.low, frames);
        const high = walk(node.high, frames);
        return { kind: "range", of: unify(low, high) };
      }
      case "unaryCmp":
        return { kind: "range", of: walk(node.expr, frames) };
      case "neg": {
        const t = walk(node.expr, frames);
        if (t.kind === "number" || t.kind === DTD || t.kind === YMD) return t;
        if (isSimple(t)) warn(node, `A minus sign does not work in front of ${aType(t)}. The result is null.`);
        return ANY;
      }
      case "binary": {
        const a = walk(node.left, frames);
        const b = walk(node.right, frames);
        if (node.op === "and" || node.op === "or") {
          const decides = (n) => n.type === "bool" && n.value === (node.op === "or");
          if (isSimple(a) && a.kind !== "boolean" && !decides(node.right)) warn(node.left, `"${node.op}" needs true or false on each side, but the left side is ${aType(a)}.`);
          if (isSimple(b) && b.kind !== "boolean" && !decides(node.left)) warn(node.right, `"${node.op}" needs true or false on each side, but the right side is ${aType(b)}.`);
          return BOOLEAN;
        }
        if (["=", "!=", "<", "<=", ">", ">="].includes(node.op)) {
          if (clash(a, b)) warn(node, `${cap(aType(a))} is compared with ${aType(b)}. The result is null, so the comparison is never true.`);
          else if (a.kind === "boolean" && b.kind === "boolean" && node.op !== "=" && node.op !== "!=") warn(node, `"${node.op}" does not work with true and false. The result is null.`);
          return BOOLEAN;
        }
        if (!isSimple(a) || !isSimple(b)) return ANY;
        const r = arithmetic2(node.op, a.kind, b.kind);
        if (r) return { kind: r };
        warn(node, a.kind === b.kind ? `"${node.op}" does not work with two ${typeText(a)} values. The result is null.` : `"${node.op}" cannot ${OP_WORD[node.op]} ${aType(a)} and ${aType(b)}. The result is null.`);
        return ANY;
      }
      case "between": {
        const t = walk(node.expr, frames);
        const low = walk(node.low, frames);
        const high = walk(node.high, frames);
        if (clash(t, low)) warn(node.low, `${cap(aType(t))} is compared with ${aType(low)}. The result is null.`);
        else if (clash(t, high)) warn(node.high, `${cap(aType(t))} is compared with ${aType(high)}. The result is null.`);
        return BOOLEAN;
      }
      case "in": {
        const t = walk(node.expr, frames);
        node.tests.forEach((x) => test(t, x, frames));
        return BOOLEAN;
      }
      case "instanceOf":
        walk(node.expr, frames);
        return BOOLEAN;
      case "path":
        return member2(walk(node.expr, frames), node.name, node);
      case "filter": {
        const base = walk(node.expr, frames);
        const item = base.kind === "list" ? base.of : base.kind === "null" ? ANY : base;
        const f = walk(node.filter, [...frames, { item }]);
        if (f.kind === "number") return item;
        if (f.kind === "boolean") return listOf(item);
        return ANY;
      }
      case "call":
        return call2(node, frames);
      case "if": {
        const c = walk(node.cond, frames);
        if (isSimple(c) && c.kind !== "boolean") warn(node.cond, `The condition of "if" is ${aType(c)}, not true or false. So the result is always the "else" part.`);
        return unify(walk(node.then, frames), walk(node.else, frames));
      }
      case "for":
      case "quantified": {
        const locals = /* @__PURE__ */ new Map();
        const inner = [...frames, { locals }];
        for (const it of node.iterators) {
          const t = walk(it.in, inner);
          if (it.to) {
            walk(it.to, inner);
            locals.set(it.name, NUMBER);
          } else locals.set(it.name, t.kind === "list" ? t.of : t.kind === "range" ? t.of : t.kind === "null" ? ANY : t);
        }
        if (node.type === "quantified") {
          walk(node.body, inner);
          return BOOLEAN;
        }
        locals.set("partial", listOf(ANY));
        return listOf(walk(node.body, inner));
      }
      case "function": {
        const locals = /* @__PURE__ */ new Map();
        const params = node.params.map((p) => ({ name: p.name, type: fromTypeNode(p.type, scope) }));
        for (const p of params) locals.set(p.name, p.type);
        const result = node.external ? ANY : walk(node.body, [...frames, { locals }]);
        return { kind: "function", params, result };
      }
      case "unaryTests":
        node.tests.forEach((t) => test(scope.input ?? ANY, t, frames));
        return BOOLEAN;
    }
  };
  const type = walk(root, scope.item ? [{ item: scope.item }] : []);
  return {
    type,
    warnings,
    at(pos) {
      let best;
      for (const s of seen) {
        if (s.node.start > pos || s.node.end < pos) continue;
        if (!best || s.node.end - s.node.start < best.node.end - best.node.start) best = s;
      }
      return best ? { type: best.type, span: { start: best.node.start, end: best.node.end } } : void 0;
    }
  };
}
var cap = (s) => s[0].toUpperCase() + s.slice(1);
function misfit(got, want, depth = 0) {
  if (depth > 12 || got.kind === "any" || got.kind === "null" || want.kind === "any" || want.kind === "null") return void 0;
  if (isSimple(want)) {
    if (isSimple(got)) return got.kind === want.kind || got.kind === "date" && want.kind === DT ? void 0 : aType(got);
    return got.kind === "context" ? aType(got) : void 0;
  }
  if (want.kind === "list") {
    const item = got.kind === "list" ? got.of : got;
    const inner = misfit(item, want.of, depth + 1);
    return inner && (got.kind === "list" ? `a list of ${typeText(item)} values` : inner);
  }
  if (want.kind === "context") {
    if (isSimple(got)) return aType(got);
    if (got.kind !== "context") return void 0;
    for (const name of Object.keys(want.fields)) {
      if (got.fields[name] === void 0) continue;
      const inner = misfit(got.fields[name], want.fields[name], depth + 1);
      if (inner) return `${inner} for the field "${name}"`;
    }
  }
  return void 0;
}

// ../engine/src/type-check.ts
var SIMPLE2 = {
  number: "number",
  string: "string",
  boolean: "boolean",
  date: "date",
  time: "time",
  "date and time": "date and time",
  dateTime: "date and time",
  "days and time duration": "days and time duration",
  dayTimeDuration: "days and time duration",
  "years and months duration": "years and months duration",
  yearMonthDuration: "years and months duration"
};
var BOOLEAN2 = { kind: "boolean" };
var NUMBER2 = { kind: "number" };
var listOf2 = (of) => ({ kind: "list", of });
var known = (t) => !!t && t.kind !== "any" && t.kind !== "null";
var TypeChecker = class {
  constructor(cellLabel2) {
    this.cellLabel = cellLabel2;
    this.refs = /* @__PURE__ */ new Map();
    this.busyRefs = /* @__PURE__ */ new Set();
    this.elements = /* @__PURE__ */ new Map();
    this.busy = /* @__PURE__ */ new Set();
  }
  /** The type that a `typeRef` of a model names. */
  ofRef(unit, typeRef, depth = 0) {
    const ref = typeRef?.trim();
    if (!ref || ref === "Any" || depth > 12) return ANY;
    if (SIMPLE2[ref]) return { kind: SIMPLE2[ref] };
    const list2 = /^list<(.*)>$/.exec(ref);
    if (list2) return listOf2(this.ofRef(unit, list2[1], depth + 1));
    if (/^(context|function|range)</.test(ref)) return ANY;
    const found = unit.lookupType(ref);
    if (!found) return ANY;
    const key = `${found.unit.model.namespace}${found.item.id ?? ""}${found.item.name}`;
    const done = this.refs.get(key);
    if (done) return done;
    if (this.busyRefs.has(key)) return ANY;
    this.busyRefs.add(key);
    const t = this.ofItem(found.unit, found.item, found.item.name, depth);
    this.busyRefs.delete(key);
    this.refs.set(key, t);
    return t;
  }
  ofItem(unit, item, name, depth) {
    if (item.functionItem) return ANY;
    let t;
    if (item.components.length) {
      const fields = {};
      for (const c of item.components) fields[normalizeName(c.name)] = this.ofItem(unit, c, void 0, depth + 1);
      t = { kind: "context", fields, ...name ? { name } : {} };
    } else if (item.typeRef) {
      const base = this.ofRef(unit, item.typeRef, depth + 1);
      t = name && isSimple(base) ? { ...base, name } : base;
    } else return ANY;
    return item.isCollection ? listOf2(t) : t;
  }
  /** The type of the value that an element gives to the logic that uses it. */
  elementType(unit, e) {
    const key = unit.key(e.id);
    const done = this.elements.get(key);
    if (done) return done;
    if (this.busy.has(key)) return e.kind === "bkm" ? this.bkmType(unit, e, ANY) : ANY;
    this.busy.add(key);
    let t = ANY;
    if (e.kind === "inputData") t = this.ofRef(unit, e.variable.typeRef);
    else if (e.kind === "decision") {
      const declared = this.ofRef(unit, e.variable.typeRef);
      t = known(declared) ? declared : e.expression ? this.check(unit, e) : ANY;
    } else if (e.kind === "bkm") {
      const logic = e.encapsulatedLogic;
      const declared = logic ? [this.ofRef(unit, logic.typeRef), this.ofRef(unit, logic.body?.typeRef)].find(known) : void 0;
      const feel = !logic?.functionKind || logic.functionKind === "FEEL";
      const made = declared ?? (logic?.body && feel ? this.check(unit, e) : ANY);
      t = this.bkmType(unit, e, made.kind === "function" ? made.result : made);
    } else if (e.kind === "decisionService") {
      const params = [...e.inputData, ...e.inputDecisions].map((ref) => {
        const target = unit.resolve(ref);
        const typed2 = target && (target.e.kind === "inputData" || target.e.kind === "decision") ? this.ofRef(target.unit, target.e.variable.typeRef) : ANY;
        return { name: normalizeName(target?.e.name ?? ref), type: typed2 };
      });
      const outs = e.outputDecisions.map((ref) => unit.resolve(ref));
      let result = ANY;
      if (outs.length === 1 && outs[0]) result = this.elementType(outs[0].unit, outs[0].e);
      else if (outs.length > 1 && outs.every((o) => o && o.e.name === normalizeName(o.e.name))) {
        const fields = {};
        for (const o of outs) fields[o.e.name] = this.elementType(o.unit, o.e);
        result = { kind: "context", fields };
      }
      t = { kind: "function", params, result, name: e.name };
    }
    this.busy.delete(key);
    this.elements.set(key, t);
    return t;
  }
  bkmType(unit, e, result) {
    const params = (e.encapsulatedLogic?.parameters ?? []).map((p) => ({ name: normalizeName(p.name), type: this.ofRef(unit, p.typeRef) }));
    return { kind: "function", params, result, name: e.name };
  }
  /** The names that the logic of an element can use, with their types. */
  scopeOf(unit, e) {
    const names = /* @__PURE__ */ new Map();
    const imported = /* @__PURE__ */ new Map();
    const bind = (ref) => {
      const found = ref === void 0 ? void 0 : unit.resolve(ref);
      if (!found) return;
      const name = normalizeName(found.e.name);
      const t = this.elementType(found.unit, found.e);
      if (found.unit === unit) {
        names.set(name, t);
        return;
      }
      for (const alias of unit.aliasesOf(found.unit)) {
        if (alias === "") {
          if (!unit.byName.has(name)) names.set(name, t);
        } else {
          if (!imported.has(alias)) imported.set(alias, {});
          imported.get(alias)[name] = t;
        }
      }
    };
    if (e.kind === "decision") {
      for (const r of e.informationRequirements) {
        bind(r.requiredInput);
        bind(r.requiredDecision);
      }
    }
    if (e.kind === "decision" || e.kind === "bkm") for (const k of e.knowledgeRequirements) bind(k.requiredKnowledge);
    if (e.kind === "bkm") names.set(normalizeName(e.name), this.busy.has(unit.key(e.id)) ? this.bkmType(unit, e, ANY) : this.elementType(unit, e));
    for (const [alias, fields] of imported) names.set(alias, { kind: "context", fields, open: true });
    return names;
  }
  /** Reads one FEEL text with the names given. */
  text(unit, text, mode, names, more = {}) {
    if (!text.trim()) return void 0;
    if (unit.links.some((l) => !l.unit && (l.name === "" || text.includes(l.name)))) return void 0;
    const c = unit.compile(text, mode);
    if (c.error || !c.node) return void 0;
    return checkTypes(c.node, { name: (n) => n.startsWith("\0type ") ? this.ofRef(unit, n.slice(6)) : names(n), ...more });
  }
  /**
   * Reads the logic of a decision or a BKM. It gives the type of the result, and it puts the places where the
   * types do not fit into `issues`.
   */
  check(unit, e, issues) {
    const expr = e.kind === "decision" ? e.expression : e.encapsulatedLogic;
    if (!expr) return ANY;
    const scope = this.scopeOf(unit, e);
    const where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
    const warn = (message, cell, at) => {
      if (!issues) return;
      const label = this.cellLabel(cell);
      issues.push({ severity: "warning", code: "TYPE", message: label + message, ...where, ...cell ? { cell } : {}, ...at ? { span: { start: at.start, end: at.end }, source: at.text } : {} });
    };
    const feel = (text, mode, cell, ctx, input) => {
      if (ctx.blind) return ANY;
      const r = this.text(unit, text, mode, (n) => ctx.locals.get(n) ?? scope.get(n), { input, item: ctx.item });
      if (!r) return ANY;
      for (const w of r.warnings) warn(w.message, cell, { text, ...w.span });
      return r.type;
    };
    const fit2 = (got2, want2, what, x, cell) => {
      const fault = want2 && misfit(got2, want2);
      if (!fault) return;
      const at = x?.kind === "literal" ? { text: x.text, start: x.text.length - x.text.trimStart().length, end: x.text.trimEnd().length } : void 0;
      warn(`The value is ${fault}, but ${what} is ${typeText(want2)}. A value that does not fit its type becomes null.`, cell, at);
    };
    const table = (x, ctx, want2) => {
      const inputs = x.inputs.map((i, column2) => feel(i.expression.text, "expression", { column: column2, part: "inputExpression" }, ctx));
      x.inputs.forEach((i, column2) => i.inputValues && feel(i.inputValues.text, "unaryTests", { column: column2, part: "inputExpression" }, ctx, inputs[column2]));
      const many = x.hitPolicy === "RULE ORDER" || x.hitPolicy === "OUTPUT ORDER" || x.hitPolicy === "COLLECT" && !x.aggregation;
      const one = want2?.kind === "list" ? want2.of : want2;
      const wants = x.outputs.map((o) => {
        const own2 = this.ofRef(unit, o.typeRef);
        if (known(own2)) return { type: own2, what: "the type of the column" };
        if (!one || x.hitPolicy === "COLLECT" && x.aggregation) return void 0;
        if (x.outputs.length === 1) return { type: one, what: `the type of "${e.name}"` };
        const field = one.kind === "context" ? one.fields[normalizeName(o.name ?? "")] : void 0;
        return field ? { type: field, what: `the type of the field "${o.name}"` } : void 0;
      });
      const columns = x.outputs.map(() => []);
      x.outputs.forEach((o, column2) => {
        if (o.outputValues) feel(o.outputValues.text, "unaryTests", { column: column2, part: "defaultOutput" }, ctx, wants[column2]?.type);
        if (o.defaultOutputEntry?.text.trim()) {
          const t = feel(o.defaultOutputEntry.text, "expression", { column: column2, part: "defaultOutput" }, ctx);
          fit2(t, wants[column2]?.type, wants[column2]?.what ?? "", o.defaultOutputEntry, { column: column2, part: "defaultOutput" });
          columns[column2].push(t);
        }
      });
      x.rules.forEach((r, rule) => {
        r.inputEntries.forEach((c, column2) => column2 < inputs.length && feel(c.text, "unaryTests", { rule, column: column2, part: "input" }, ctx, inputs[column2]));
        r.outputEntries.forEach((c, column2) => {
          if (column2 >= x.outputs.length) return;
          const t = feel(c.text, "expression", { rule, column: column2, part: "output" }, ctx);
          fit2(t, wants[column2]?.type, wants[column2]?.what ?? "", { kind: "literal", text: c.text }, { rule, column: column2, part: "output" });
          columns[column2].push(c.text.trim() ? t : ANY);
        });
      });
      const column = (i) => {
        const own2 = this.ofRef(unit, x.outputs[i].typeRef);
        return known(own2) ? own2 : columns[i].length ? columns[i].reduce(unify) : ANY;
      };
      if (!x.outputs.length) return ANY;
      if (x.hitPolicy === "COLLECT" && x.aggregation) {
        if (x.aggregation === "COUNT") return NUMBER2;
        const t = column(0);
        return x.aggregation === "SUM" ? t.kind === "number" ? t : ANY : isSimple(t) ? t : ANY;
      }
      let row;
      if (x.outputs.length === 1) row = column(0);
      else if (x.outputs.some((o) => !o.name?.trim())) row = ANY;
      else {
        const fields = {};
        x.outputs.forEach((o, i) => fields[normalizeName(o.name)] = column(i));
        row = { kind: "context", fields };
      }
      return many ? listOf2(row) : row;
    };
    const visit = (x, ctx, want2) => {
      const declared = x.kind === "function" ? void 0 : this.ofRef(unit, x.typeRef);
      const got2 = value(x, ctx, known(declared) ? declared : want2);
      if (x.kind !== "decisionTable") fit2(got2, declared, "the type of the expression", x);
      return known(declared) ? declared : got2;
    };
    const deeper = (ctx) => ({ locals: new Map(ctx.locals), ...ctx.item || ctx.blind ? { blind: true } : {} });
    const value = (x, ctx, want2) => {
      switch (x.kind) {
        case "literal":
          return feel(x.text, "expression", void 0, ctx);
        case "decisionTable":
          return table(x, ctx, want2);
        case "function": {
          const inner = deeper(ctx);
          const params = x.parameters.map((p) => ({ name: normalizeName(p.name), type: this.ofRef(unit, p.typeRef) }));
          for (const p of params) inner.locals.set(p.name, p.type);
          const declared = this.ofRef(unit, x.typeRef);
          const feelKind = !x.functionKind || x.functionKind === "FEEL";
          const body = x.body && feelKind ? visit(x.body, inner, known(declared) ? declared : void 0) : ANY;
          if (x.body && feelKind && x.body.kind !== "decisionTable") fit2(body, declared, "the type of the result of the function", x.body);
          return { kind: "function", params, result: known(declared) ? declared : body };
        }
        case "context": {
          const inner = deeper(ctx);
          const fields = {};
          for (const entry of x.entries) {
            const declared = entry.variable ? this.ofRef(unit, entry.variable.typeRef) : void 0;
            const t = entry.expression ? visit(entry.expression, inner, entry.variable ? known(declared) ? declared : void 0 : want2) : ANY;
            if (!entry.variable) return t;
            if (entry.expression?.kind !== "decisionTable") fit2(t, declared, `the type of the entry "${entry.variable.name}"`, entry.expression);
            const name = normalizeName(entry.variable.name);
            const type = known(declared) ? declared : t;
            inner.locals.set(name, type);
            fields[name] = type;
          }
          return { kind: "context", fields };
        }
        case "invocation": {
          const callee = x.callee ? visit(x.callee, ctx) : ANY;
          for (const b of x.bindings) {
            if (!b.expression) continue;
            const t = visit(b.expression, ctx);
            const p = callee.kind === "function" ? callee.params?.find((q) => q.name === normalizeName(b.parameter.name)) : void 0;
            if (p && callee.kind === "function") fit2(t, p.type, `the type of the parameter "${p.name}"${callee.name ? ` of "${callee.name}"` : ""}`, b.expression);
          }
          return callee.kind === "function" ? callee.result : ANY;
        }
        case "list":
          return listOf2(x.items.length ? x.items.map((i) => visit(i, ctx)).reduce(unify) : ANY);
        case "relation": {
          const columns = x.columns.map((c) => ({ name: normalizeName(c.name), declared: this.ofRef(unit, c.typeRef), seen: [] }));
          for (const r of x.rows) {
            r.cells.forEach((cell, i) => {
              const t = visit(cell, ctx);
              if (!columns[i]) return;
              fit2(t, columns[i].declared, `the type of the column "${columns[i].name}"`, cell);
              columns[i].seen.push(t);
            });
          }
          const fields = {};
          for (const c of columns) fields[c.name] = known(c.declared) ? c.declared : c.seen.length ? c.seen.reduce(unify) : ANY;
          return listOf2({ kind: "context", fields });
        }
        case "conditional": {
          const c = x.if.expression ? visit(x.if.expression, ctx) : ANY;
          if (isSimple(c) && c.kind !== "boolean") {
            const t = x.if.expression?.kind === "literal" ? x.if.expression.text : void 0;
            warn(`The box "if" gives ${typeText(c)}, not true or false. So the result is null.`, void 0, t === void 0 ? void 0 : { text: t, start: t.length - t.trimStart().length, end: t.trimEnd().length });
          }
          const a = x.then.expression ? visit(x.then.expression, ctx, want2) : ANY;
          const b = x.else.expression ? visit(x.else.expression, ctx, want2) : ANY;
          return unify(a, b);
        }
        case "filter": {
          const base = x.in.expression ? visit(x.in.expression, ctx) : ANY;
          const item = base.kind === "list" ? base.of : base.kind === "null" ? ANY : base;
          const m = x.match.expression ? visit(x.match.expression, ctx.blind || ctx.item ? deeper(ctx) : { locals: ctx.locals, item }) : ANY;
          return m.kind === "number" ? item : m.kind === "boolean" ? listOf2(item) : ANY;
        }
        case "for":
        case "some":
        case "every": {
          const base = x.in.expression ? visit(x.in.expression, ctx) : ANY;
          const inner = deeper(ctx);
          inner.locals.set(normalizeName(x.variable || "item"), base.kind === "list" || base.kind === "range" ? base.of : base.kind === "null" ? ANY : base);
          const body = x.body.expression ? visit(x.body.expression, inner) : ANY;
          return x.kind === "for" ? listOf2(body) : BOOLEAN2;
        }
        case "unsupported":
          return ANY;
      }
    };
    const want = e.kind === "decision" ? this.ofRef(unit, e.variable.typeRef) : void 0;
    const got = visit(expr, { locals: /* @__PURE__ */ new Map() }, known(want) ? want : void 0);
    if (e.kind === "decision" && expr.kind !== "decisionTable" && expr.kind !== "function") fit2(got, want, `the type of "${e.name}"`, expr);
    return got;
  }
};
function modelTypesOf(unit, cellLabel2) {
  const checker = new TypeChecker(cellLabel2);
  let warnings;
  return { warnings: () => warnings ??= typeWarningsOf(unit, checker), feel: (text, opts = {}) => feelTypesOf(unit, checker, text, opts) };
}
function typeWarningsOf(unit, checker) {
  const issues = [];
  for (const e of unit.model.drgElements) if (e.kind === "decision" || e.kind === "bkm") checker.check(unit, e, issues);
  const seen = /* @__PURE__ */ new Set();
  return issues.filter((i) => {
    const key = `${i.elementId}${JSON.stringify(i.cell ?? null)}${i.span?.start}${i.span?.end}${i.source ?? ""}${i.message}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
function feelTypesOf(unit, checker, text, opts) {
  const element = opts.element === void 0 ? void 0 : unit.byId.get(opts.element) ?? unit.byName.get(normalizeName(opts.element));
  const scope = element ? checker.scopeOf(unit, element) : /* @__PURE__ */ new Map();
  const named = opts.names ?? [];
  for (const n of [...named.filter((x) => x.element), ...named.filter((x) => !x.element)]) {
    const name = normalizeName(n.name);
    const e = n.element ? unit.byName.get(name) : void 0;
    let t = e ? checker.elementType(unit, e) : checker.ofRef(unit, n.typeRef);
    const from = n.itemOf ?? n.valueText;
    if (!e && !n.element && !known(t) && from?.trim()) {
      const base = checker.text(unit, from, "expression", (x) => scope.get(x))?.type ?? ANY;
      t = n.itemOf === void 0 ? base : base.kind === "list" || base.kind === "range" ? base.of : base.kind === "null" ? ANY : base;
    }
    if (e || !n.element) scope.set(name, n.parameters && !e ? { kind: "function", params: n.parameters.map((p) => ({ name: normalizeName(p.name), type: checker.ofRef(unit, p.typeRef) })), result: t, name: n.name } : t);
    else if (n.parameters) scope.set(name, { kind: "function", params: n.parameters.map((p) => ({ name: normalizeName(p.name), type: checker.ofRef(unit, p.typeRef) })), result: t, name: n.name });
    else if (known(t) || !scope.has(name)) scope.set(name, t);
  }
  let input = checker.ofRef(unit, opts.inputTypeRef);
  if (!known(input) && opts.inputText) input = checker.text(unit, opts.inputText, "expression", (n) => scope.get(n))?.type ?? ANY;
  const r = checker.text(unit, text, opts.mode ?? "expression", (n) => scope.get(n), { input });
  if (!r) return { type: ANY, warnings: [], at: () => void 0 };
  return {
    type: r.type,
    warnings: r.warnings.map((w) => ({ severity: "warning", code: "TYPE", message: w.message, span: w.span, source: text })),
    at: (pos) => r.at(pos)
  };
}

// ../engine/src/engine.ts
var own = (o, key) => typeof o === "object" && o !== null && !Array.isArray(o) && Object.prototype.hasOwnProperty.call(o, key);
function dateAsDateTime(value, typeRef) {
  return value instanceof FeelDate && SIMPLE_TYPES[typeRef] === "date and time" ? new FeelDateTime(value.year, value.month, value.day, 0, 0, 0, 0) : value;
}
var SIMPLE_TYPES = {
  number: "number",
  string: "string",
  boolean: "boolean",
  date: "date",
  time: "time",
  "date and time": "date and time",
  dateTime: "date and time",
  "days and time duration": "days and time duration",
  dayTimeDuration: "days and time duration",
  "years and months duration": "years and months duration",
  yearMonthDuration: "years and months duration"
};
var list = (items) => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
var ruleNumbers = (rules) => list(rules.map((r) => String(r + 1)));
function createEngine(model, options = {}) {
  return new EngineImpl(model, options);
}
function modelNames(model, options = {}) {
  return new EngineImpl(model, options).names.names;
}
function validateModel(model, options = {}) {
  return new EngineImpl(model, options).validate();
}
function typeWarnings(model, options = {}) {
  return modelTypes(model, options).warnings();
}
function feelTypes(model, text, opts = {}, options = {}) {
  return modelTypes(model, options).feel(text, opts);
}
function modelTypes(model, options = {}) {
  return modelTypesOf(new EngineImpl(model, options), cellLabel);
}
var EngineImpl = class _EngineImpl {
  constructor(model, options, root) {
    this.model = model;
    this.options = options;
    this.byId = /* @__PURE__ */ new Map();
    this.byName = /* @__PURE__ */ new Map();
    this.types = /* @__PURE__ */ new Map();
    /** All loaded models by namespace: the main model and every model it imports, directly or through other models. */
    this.units = /* @__PURE__ */ new Map();
    /** The DMN imports of this model, each with the engine of the imported model when that model was supplied. */
    this.links = [];
    /** The ways from the main model to this model, as lists of import names. The shortest way is first. */
    this.paths = [];
    /** The import name of this model as the main model sees it: '' for the main model, `outer.inner` for a nested import. */
    this.importName = "";
    /** Problems with the imports of all loaded models (kept on the main engine). */
    this.importIssues = [];
    this.ownNames = /* @__PURE__ */ new Set();
    const names = this.ownNames;
    for (const e of model.drgElements) {
      this.byId.set(e.id, e);
      const name = normalizeName(e.name);
      if (!this.byName.has(name)) this.byName.set(name, e);
      names.add(name);
      if (e.kind === "bkm" && e.encapsulatedLogic) collectExpressionNames(e.encapsulatedLogic, names);
      if (e.kind === "decision" && e.expression) collectExpressionNames(e.expression, names);
    }
    const addType = (t) => {
      names.add(t.name);
      t.components.forEach(addType);
    };
    for (const t of model.itemDefinitions) {
      this.types.set(t.name, t);
      addType(t);
    }
    this.root = root ?? this;
    if (root) this.units = root.units;
    else this.link();
  }
  /** The names that FEEL text can use. All loaded models share one set, so that `rates.Base rate` can be read everywhere. */
  get names() {
    const root = this.root;
    if (!root.sharedNames) {
      const all = /* @__PURE__ */ new Set();
      for (const unit of root.units.values()) {
        unit.ownNames.forEach((n) => all.add(n));
        unit.links.forEach((l) => l.name && all.add(l.name));
      }
      root.sharedNames = new NameSet(all);
    }
    return root.sharedNames;
  }
  // ------------------------------------------------------------ imported models
  /** Loads the imported models (also the models that those import) and notes the problems. Only for the main model. */
  link() {
    this.units.set(this.model.namespace, this);
    const source = this.options.imports;
    const supply = (imp, from) => {
      if (!source) return void 0;
      if (typeof source === "function") {
        try {
          return source(imp, from) ?? void 0;
        } catch {
          return void 0;
        }
      }
      if (Object.prototype.hasOwnProperty.call(source, imp.namespace)) return source[imp.namespace] ?? void 0;
      return Object.values(source).find((m) => m && m.namespace === imp.namespace);
    };
    const pending = [];
    const queue = [this];
    for (let unit = queue.shift(); unit; unit = queue.shift()) {
      for (const imp of unit.model.imports) {
        if (!isDmnImport(imp)) continue;
        let target = this.units.get(imp.namespace);
        if (!target) {
          const found = supply(imp, unit.model);
          if (!found)
            pending.push({
              unit,
              issue: importIssue("error", "IMPORT_MISSING", `The model "${unit.model.name}" imports the model ${describeImport(imp)}, but that model is not loaded. Add the file of that model.`, imp)
            });
          else if (found.namespace !== imp.namespace)
            pending.push({
              unit,
              issue: importIssue(
                "error",
                "IMPORT_NAMESPACE_MISMATCH",
                `The import ${describeImport(imp)} of the model "${unit.model.name}" got a model with another namespace: "${found.name}" has the namespace ${found.namespace || "(empty)"}. Correct the namespace of the import, or choose the right file.`,
                imp
              )
            });
          else {
            target = new _EngineImpl(found, {}, this);
            this.units.set(imp.namespace, target);
            queue.push(target);
          }
        }
        unit.links.push({ imp, name: normalizeName(imp.name), ...target ? { unit: target } : {} });
      }
    }
    this.paths = [[]];
    let count = 1;
    const walk = (unit, path, on) => {
      for (const l of unit.links) {
        if (!l.unit || on.has(l.unit) || count >= 500) continue;
        const next = [...path, l.name];
        l.unit.paths.push(next);
        count++;
        on.add(l.unit);
        walk(l.unit, next, on);
        on.delete(l.unit);
      }
    };
    walk(this, [], /* @__PURE__ */ new Set([this]));
    for (const unit of this.units.values()) {
      unit.paths.sort((a, b) => a.length - b.length);
      unit.importName = (unit.paths[0] ?? []).filter((p) => p !== "").join(".");
    }
    const state = /* @__PURE__ */ new Map();
    const visit = (unit, trail) => {
      state.set(unit, 1);
      for (const l of unit.links) {
        if (!l.unit) continue;
        if (state.get(l.unit) === 1) {
          const loop = [...trail.slice(trail.indexOf(l.unit)), unit, l.unit].map((x) => `"${x.model.name}"`);
          pending.push({
            unit,
            issue: importIssue(
              "warning",
              "IMPORT_CYCLE",
              l.unit === unit ? `The model "${unit.model.name}" imports itself.` : `The models import each other in a loop: ${loop.join(" \u2192 ")}. Take one of these imports away.`,
              l.imp
            )
          });
        } else if (!state.has(l.unit)) visit(l.unit, [...trail, unit]);
      }
      state.set(unit, 2);
    };
    visit(this, []);
    for (const unit of this.units.values()) {
      const byImportName = /* @__PURE__ */ new Map();
      const fromNameless = /* @__PURE__ */ new Map();
      for (const l of unit.links) {
        if (l.name !== "") {
          const other = byImportName.get(l.name);
          if (other !== void 0 && other !== l.imp.namespace)
            pending.push({ unit, issue: importIssue("error", "IMPORT_NAME_CLASH", `The model "${unit.model.name}" has two imports with the name "${l.name}" for two different models. Give one of them another name.`, l.imp) });
          byImportName.set(l.name, l.imp.namespace);
          const clash2 = unit.byName.get(l.name);
          if (clash2)
            pending.push({
              unit,
              issue: importIssue("error", "IMPORT_NAME_CLASH", `The import "${l.name}" of the model "${unit.model.name}" has the same name as the ${kindWord(clash2)} "${clash2.name}". Give one of them another name.`, l.imp)
            });
          continue;
        }
        if (!l.unit || l.unit === unit) continue;
        for (const e of l.unit.model.drgElements) {
          if (e.kind === "knowledgeSource" || !e.name.trim()) continue;
          const name = normalizeName(e.name);
          const first = fromNameless.get(name);
          if (unit.byName.has(name))
            pending.push({
              unit,
              issue: importIssue("warning", "IMPORT_NAME_CLASH", `The model "${unit.model.name}" and the model "${l.unit.model.name}", which it imports without a name, both have an element "${e.name}". The name means the element of "${unit.model.name}".`, l.imp)
            });
          else if (first && first !== l.unit)
            pending.push({
              unit,
              issue: importIssue("warning", "IMPORT_NAME_CLASH", `The models "${first.model.name}" and "${l.unit.model.name}" are both imported without a name, and both have an element "${e.name}". The name means the element of "${first.model.name}".`, l.imp)
            });
          else fromNameless.set(name, l.unit);
        }
      }
    }
    this.importIssues = pending.map(({ unit, issue }) => ({ ...issue, ...unit.tag }));
  }
  /** The fields that say which model an element belongs to. Empty for the main model. */
  get tag() {
    return this === this.root ? {} : { importName: this.importName, modelNamespace: this.model.namespace };
  }
  /** The id of an element of this model as results show it: the plain id for the main model, `namespace#id` for an imported model. */
  key(id) {
    return this === this.root ? id : `${this.model.namespace}#${id}`;
  }
  /** The name of an element of this model as the main model sees it: `rates.Base rate`. */
  qualify(name) {
    return this.importName ? `${this.importName}.${name}` : name;
  }
  /** A typeRef of this model, written so that the main model finds the type. */
  qualifyType(typeRef) {
    if (!this.importName || typeRef === "Any" || SIMPLE_TYPES[typeRef] || !this.lookupType(typeRef)) return typeRef;
    return `${this.importName}.${typeRef}`;
  }
  /** Finds the element that a requirement points to: an id of this model, or `namespace#id` for another model. */
  resolve(ref) {
    const local = this.byId.get(ref);
    if (local) return { unit: this, e: local };
    const at = ref.lastIndexOf("#");
    if (at < 0) return void 0;
    const unit = this.units.get(ref.slice(0, at));
    const e = unit?.byId.get(ref.slice(at + 1));
    return unit && e ? { unit, e } : void 0;
  }
  /** The import names under which this model sees another model ('' for an import without a name). */
  aliasesOf(target) {
    const out = [];
    for (const l of this.links) if (l.unit === target && !out.includes(l.name)) out.push(l.name);
    return out;
  }
  /** Says why a reference to another model (`namespace#id`) leads nowhere. */
  missingRef(ref, owner) {
    const at = ref.lastIndexOf("#");
    const namespace = ref.slice(0, at);
    const id = ref.slice(at + 1);
    const link = this.links.find((l) => l.imp.namespace === namespace);
    const unit = this.units.get(namespace);
    if (unit)
      return {
        code: "IMPORT_ELEMENT_MISSING",
        message: `"${owner}" needs the element with the id "${id}" of the imported model "${link?.imp.name.trim() || unit.model.name}", but that model has no element with this id.`
      };
    if (link) {
      const cause = this.root.importIssues.find((i) => i.elementId === link.imp.id && (i.code === "IMPORT_MISSING" || i.code === "IMPORT_NAMESPACE_MISMATCH") && i.modelNamespace === this.tag.modelNamespace);
      return {
        code: cause?.code ?? "IMPORT_MISSING",
        message: `"${owner}" needs an element of an imported model, so it has no result. ${cause?.message ?? `The model ${describeImport(link.imp)} is not loaded. Add the file of that model.`}`
      };
    }
    return { code: "BROKEN_LINK", message: `"${owner}" has a requirement line to "${ref}", but this model has no import for the namespace ${namespace || "(empty)"}.` };
  }
  /**
   * Finds an element by id or name, also in an imported model: by its qualified name (`rates.Base rate`),
   * as `namespace#id` or as `namespace#name`.
   */
  findQualified(ref, seen = /* @__PURE__ */ new Set()) {
    if (seen.has(this)) return void 0;
    seen.add(this);
    const local = this.find(ref);
    if (local) return { unit: this, e: local };
    const byHref = this.resolve(ref);
    if (byHref) return byHref;
    const at = ref.lastIndexOf("#");
    if (at > 0) {
      const unit = this.units.get(ref.slice(0, at));
      const e = unit?.byName.get(normalizeName(ref.slice(at + 1)));
      if (unit && e) return { unit, e };
    }
    const name = normalizeName(ref);
    for (const l of this.links) {
      if (!l.unit) continue;
      const found = l.name === "" ? l.unit.findQualified(ref, seen) : name.startsWith(l.name + ".") ? l.unit.findQualified(name.slice(l.name.length + 1).trim()) : void 0;
      if (found) return found;
    }
    return void 0;
  }
  /** Finds a type by the name in a typeRef: a type of this model, or `importName.typeName` for a type of an imported model. */
  /** Whether a type is a list or one value. Undefined when the type is open (none, `Any`) or not known. */
  shapeOfType(typeRef) {
    let ref = typeRef?.trim();
    let unit = this;
    for (let depth = 0; ref && depth < 20; depth++) {
      if (ref === "Any") return void 0;
      if (/^list</.test(ref)) return "list";
      if (SIMPLE_TYPES[ref] || /^(context|function|range)</.test(ref)) return "single";
      const found = unit.lookupType(ref);
      if (!found) return void 0;
      if (found.item.isCollection) return "list";
      if (found.item.components.length || !found.item.typeRef) return found.item.components.length ? "single" : void 0;
      ref = found.item.typeRef.trim();
      unit = found.unit;
    }
    return void 0;
  }
  lookupType(typeRef, seen) {
    if (!typeRef) return void 0;
    const mine = this.types.get(typeRef);
    if (mine) return { item: mine, unit: this };
    if (!this.links.length || seen?.has(this)) return void 0;
    for (const l of this.links) {
      if (!l.unit) continue;
      let found;
      if (l.name === "") found = l.unit.lookupType(typeRef, /* @__PURE__ */ new Set([...seen ?? [], this]));
      else if (typeRef.startsWith(l.name + ".")) found = l.unit.lookupType(typeRef.slice(l.name.length + 1).trim());
      if (found) return found;
    }
    return void 0;
  }
  findType(typeRef, importName = "") {
    let unit;
    for (const u of this.units.values()) if (!unit && u.paths.some((p) => p.filter((x) => x !== "").join(".") === importName)) unit = u;
    const found = (unit ?? this).lookupType(typeRef);
    return found ? { type: found.item, importName: found.unit.importName, modelNamespace: found.unit.model.namespace } : void 0;
  }
  compile(text, mode) {
    return compile(text, mode, this.names);
  }
  find(ref) {
    return this.byId.get(ref) ?? this.byName.get(normalizeName(ref));
  }
  decisions() {
    return this.model.drgElements.filter((e) => e.kind === "decision");
  }
  evaluate(inputs, decisions) {
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now : void 0));
    const issues = [];
    run.loadInputs(inputs ?? {}, issues);
    let targets;
    if (decisions === void 0) targets = this.decisions().map((e) => ({ unit: this, e }));
    else {
      targets = [];
      for (const ref of Array.isArray(decisions) ? decisions : [decisions]) {
        const found = this.findQualified(ref);
        if (found && found.e.kind === "decision") targets.push({ unit: found.unit, e: found.e });
        else issues.push({ severity: "error", code: "UNKNOWN_DECISION", message: `There is no decision with the name or id "${ref}" in this model.` });
      }
    }
    for (const d of targets) run.decision(d.unit, d.e);
    const functionRules = {};
    for (const [id, h2] of run.functionRules) functionRules[id] = { calls: h2.calls, matchedRules: [...h2.matched].sort((a, b) => a - b), selectedRules: [...h2.selected].sort((a, b) => a - b) };
    const decisionRules = {};
    const sorted = (s) => [...s].sort((a, b) => a - b);
    for (const [id, h2] of run.decisionRules) decisionRules[id] = { matchedRules: sorted(h2.matched), selectedRules: sorted(h2.selected) };
    const out = { ok: true, decisions: {}, values: {}, issues, invocations: run.invocations, functionRules, decisionRules };
    for (const [id, r] of run.results) {
      out.decisions[id] = r;
      if (r.modelNamespace === void 0 || !this.byName.has(normalizeName(r.qualifiedName ?? r.name))) out.values[r.qualifiedName ?? r.name] = r.json;
      issues.push(...r.issues);
    }
    out.ok = !issues.some((i) => i.severity === "error");
    return out;
  }
  invoke(name, args, inputs = {}) {
    const found = this.findQualified(name);
    const e = found?.e;
    if (!found || !e || e.kind !== "bkm" && e.kind !== "decisionService")
      return { value: null, json: null, issues: [{ severity: "error", code: "UNKNOWN_FUNCTION", message: `There is no BKM or decision service with the name or id "${name}" in this model.` }], invocations: [] };
    const unit = found.unit;
    const where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now : void 0));
    const issues = [];
    run.loadInputs(inputs, issues);
    const fn = run.callable(unit, e);
    const report = (code, message, path) => issues.push({ severity: code === "INPUT_FIELD" ? "warning" : "error", code, message, ...where, ...path ? { path } : {} });
    const typeOfParam = (i) => e.kind === "bkm" ? e.encapsulatedLogic?.parameters[i]?.typeRef : void 0;
    const list2 = Array.isArray(args) ? args : fn.parameters.map((p) => args[p]);
    const values = fn.parameters.map((p, i) => unit.coerce(list2[i], typeOfParam(i), p, report, run.rt));
    const value = fn.invoke(values);
    issues.push(...run.graphIssues.get(unit.key(e.id)) ?? [], ...run.issuesSince(0, where, unit));
    return { value, json: toJson(value), issues, invocations: run.invocations };
  }
  missingInputs(inputs, decisions) {
    const run = new Run(this, new Runtime(this.options.now ? () => this.options.now : void 0));
    run.loadInputs(inputs ?? {}, []);
    const targets = decisions === void 0 ? this.decisions().map((d) => d.id) : Array.isArray(decisions) ? decisions : [decisions];
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const t of targets) {
      for (const i of this.inputsOf(t)) {
        if (seen.has(i.id)) continue;
        seen.add(i.id);
        if (run.missing.has(i.id)) out.push(i.name);
      }
    }
    return out;
  }
  inputsOf(decision) {
    const seen = /* @__PURE__ */ new Set();
    const found = /* @__PURE__ */ new Set();
    const imported = [];
    const visit = (from, ref) => {
      const target = from.resolve(ref);
      if (!target) return;
      const { unit, e } = target;
      const key = unit.key(e.id);
      if (seen.has(key)) return;
      seen.add(key);
      if (e.kind === "inputData") {
        if (unit === this) found.add(e.id);
        else {
          const name = unit.qualify(e.name);
          imported.push({
            ...e,
            id: key,
            name,
            variable: { ...e.variable, name, ...e.variable.typeRef ? { typeRef: unit.qualifyType(e.variable.typeRef) } : {} },
            localName: e.name,
            ...unit.tag
          });
        }
      }
      if (e.kind === "decision") {
        for (const r of e.informationRequirements) visit(unit, r.requiredInput ?? r.requiredDecision ?? "");
      }
    };
    if (decision === void 0) {
      for (const d of this.decisions()) visit(this, d.id);
      return [...this.model.drgElements.filter((e) => e.kind === "inputData"), ...imported];
    }
    const start = this.findQualified(decision);
    if (start) visit(start.unit, start.e.id);
    return [...this.model.drgElements.filter((e) => e.kind === "inputData" && found.has(e.id)), ...imported];
  }
  // ------------------------------------------------------------ types
  /** Converts a JSON input value to the declared type. Reports values that do not fit. */
  coerce(v, typeRef, label, report, rt, depth = 0) {
    if (v === null || v === void 0) return null;
    if (!typeRef || typeRef === "Any" || depth > 20) return fromJson(v);
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return this.coerceSimple(v, simple, label, report);
    const t = this.lookupType(typeRef);
    return t ? t.unit.coerceItem(v, t.item, label, report, rt, depth, false) : fromJson(v);
  }
  coerceItem(v, item, label, report, rt, depth, element) {
    if (v === null || v === void 0) return null;
    if (item.isCollection && !element) {
      if (!Array.isArray(v)) {
        report("INPUT_TYPE", `The input "${label}" must be a list, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      return v.map((x, i) => this.coerceItem(x, item, `${label}[${i + 1}]`, report, rt, depth + 1, true));
    }
    let value;
    if (item.components.length) {
      if (typeof v !== "object" || Array.isArray(v)) {
        report("INPUT_TYPE", `The input "${label}" must have the fields ${list(item.components.map((c) => c.name))}, but the value is ${formatValue(fromJson(v))}.`, label);
        return null;
      }
      const ctx = {};
      const src = v;
      for (const c of item.components) ctx[c.name] = this.coerceItem(src[c.name], c, `${label}.${c.name}`, report, rt, depth + 1, false);
      for (const key of Object.keys(src)) {
        if (!item.components.some((c) => c.name === key))
          report("INPUT_FIELD", `The input "${label}" has the field "${key}", but its type has no field with this name, so the value is not used. The fields are ${list(item.components.map((c) => c.name))}.`, `${label}.${key}`);
      }
      value = ctx;
    } else value = this.coerce(v, item.typeRef, label, report, rt, depth + 1);
    if (value !== null) {
      for (const tests of [item.allowedValues, item.typeConstraint]) {
        if (!tests || !tests.text.trim()) continue;
        const c = this.compile(tests.text, "unaryTests");
        if (!c.node) continue;
        rt.muted++;
        const ok = evaluateTests(c.node, value, new Scope({}), rt);
        rt.muted--;
        if (ok !== true) report("INPUT_NOT_ALLOWED", `The value ${formatValue(value)} is not allowed for "${label}". Allowed values: ${tests.text}.`, label);
      }
    }
    return value;
  }
  coerceSimple(v, type, label, report) {
    const value = fromJson(v);
    const actual = typeOf(value);
    if (actual === type) return value;
    if (typeof value === "string") {
      const s = value.trim();
      let parsed = null;
      switch (type) {
        case "number":
          parsed = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s) ? parseNum(s) : null;
          break;
        case "boolean":
          parsed = s === "true" ? true : s === "false" ? false : null;
          break;
        case "date":
          parsed = parseDate(s);
          break;
        // A time without seconds ("13:45", as a browser time field gives it) is accepted for input values.
        case "time":
          parsed = parseTime(/^\d{2}:\d{2}(?![:\d])/.test(s) ? s.slice(0, 5) + ":00" + s.slice(5) : s);
          break;
        case "date and time":
          parsed = parseDateTime(s.replace(/(T\d{2}:\d{2})(?![:\d])/, "$1:00"));
          break;
        case "days and time duration":
        case "years and months duration": {
          const d = parseDuration(s);
          parsed = d && typeOf(d) === type ? d : null;
          break;
        }
      }
      if (parsed !== null) return parsed;
    }
    if (type === "date" && value instanceof FeelDateTime) return new FeelDate(value.year, value.month, value.day);
    if (type === "date and time" && value instanceof FeelDate) return new FeelDateTime(value.year, value.month, value.day);
    const hint = {
      date: ' Write a date as "2026-01-31".',
      time: ' Write a time as "13:45:00".',
      "date and time": ' Write it as "2026-01-31T13:45:00".',
      "days and time duration": ' Write it as "P1DT2H".',
      "years and months duration": ' Write it as "P2Y6M".'
    };
    report("INPUT_TYPE", `The input "${label}" must be of type ${type}, but the value is ${formatValue(value)}.${hint[type] ?? ""}`, label);
    return null;
  }
  /** Says why a value does not fit a type, or returns undefined when it fits. */
  /**
   * `exact` is the check of `instance of`: the question there is the shape of the value, so a structure
   * must have each field, and the allowed values of the type are not looked at.
   */
  mismatch(value, typeRef, rt, depth = 0, exact = false) {
    if (value === null || !typeRef || typeRef === "Any" || depth > 20) return void 0;
    const simple = SIMPLE_TYPES[typeRef];
    if (simple) return typeOf(value) === simple ? void 0 : `${formatValue(value)} is of type ${typeOf(value)}, not ${simple}`;
    const t = this.lookupType(typeRef);
    return t ? t.unit.itemMismatch(value, t.item, rt, depth, false, exact) : void 0;
  }
  itemMismatch(value, item, rt, depth, element, exact = false) {
    if (value === null) return void 0;
    if (item.isCollection && !element) {
      if (!Array.isArray(value)) return `${formatValue(value)} is not a list`;
      for (const x of value) {
        const m = this.itemMismatch(x, item, rt, depth + 1, true, exact);
        if (m) return m;
      }
      return void 0;
    }
    if (item.components.length) {
      if (!isContext(value)) return `${formatValue(value)} does not have the fields of ${item.name}`;
      for (const c of item.components) {
        if (exact && !Object.prototype.hasOwnProperty.call(value, c.name)) return `the field "${c.name}" is missing`;
        const m = this.itemMismatch(value[c.name] ?? null, c, rt, depth + 1, false, exact);
        if (m) return `field "${c.name}": ${m}`;
      }
    } else {
      const m = this.mismatch(value, item.typeRef, rt, depth + 1, exact);
      if (m) return m;
    }
    if (exact) return void 0;
    for (const tests of [item.allowedValues, item.typeConstraint]) {
      if (!tests || !tests.text.trim()) continue;
      const c = this.compile(tests.text, "unaryTests");
      if (!c.node) continue;
      rt.muted++;
      const ok = evaluateTests(c.node, value, new Scope({}), rt);
      rt.muted--;
      if (ok !== true) return `${formatValue(value)} is not one of the allowed values (${tests.text})`;
    }
    return void 0;
  }
  isCollectionType(typeRef) {
    let found = this.lookupType(typeRef);
    for (let i = 0; found && i < 20; i++) {
      if (found.item.isCollection) return true;
      found = found.item.components.length || !found.item.typeRef ? void 0 : found.unit.lookupType(found.item.typeRef);
    }
    return false;
  }
  // ------------------------------------------------------------ model check
  validate() {
    const issues = [];
    const add = (severity, code, message, e, more = {}) => issues.push({ severity, code, message, ...e ? { elementId: e.id, elementName: e.name } : {}, ...more });
    issues.push(...this.importIssues);
    const imports = {
      members: /* @__PURE__ */ new Map(),
      open: new Set(this.links.filter((l) => !l.unit && l.name !== "").map((l) => l.name)),
      blind: this.links.some((l) => !l.unit && l.name === "")
    };
    const ids = /* @__PURE__ */ new Map();
    const names = /* @__PURE__ */ new Map();
    for (const e of this.model.drgElements) {
      ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
      if (e.kind === "knowledgeSource") continue;
      if (!e.name.trim()) add("error", "NO_NAME", `A ${kindWord(e)} has no name.`, e);
      else names.set(normalizeName(e.name), [...names.get(normalizeName(e.name)) ?? [], e]);
    }
    for (const [id, n] of ids) if (n > 1) add("error", "DUPLICATE_ID", `The id "${id}" is used ${n} times. Each element needs its own id.`);
    for (const [name, els] of names) {
      if (els.length > 1) for (const e of els) add("error", "DUPLICATE_NAME", `The name "${name}" is used by ${els.length} elements. Names must be different, because expressions refer to elements by name.`, e);
    }
    const checkType = (typeRef, what, e) => {
      if (!typeRef || typeRef === "Any" || SIMPLE_TYPES[typeRef] || /^(list|context|function|range)</.test(typeRef) || this.lookupType(typeRef)) return;
      if (typeRef.includes(".")) {
        const link = this.links.find((l) => l.name !== "" && typeRef.startsWith(l.name + "."));
        if (link?.unit) add("warning", "UNKNOWN_TYPE", `The type "${typeRef}" of ${what} is not defined in the imported model "${link.name}".`, e);
        return;
      }
      if (!imports.blind) add("warning", "UNKNOWN_TYPE", `The type "${typeRef}" of ${what} is not defined in this model.`, e);
    };
    const typeNames = /* @__PURE__ */ new Set();
    const visitType = (t, top, path) => {
      const ref = { id: t.id, name: path };
      if (top) {
        if (typeNames.has(t.name)) add("error", "DUPLICATE_NAME", `The type name "${t.name}" is used more than once.`, ref);
        typeNames.add(t.name);
        if (SIMPLE_TYPES[t.name]) add("error", "DUPLICATE_NAME", `"${t.name}" is a built-in type. Give the type another name.`, ref);
      }
      checkType(t.typeRef, `type "${path}"`, ref);
      for (const tests of [t.allowedValues, t.typeConstraint]) {
        if (tests?.text.trim()) {
          const c = this.compile(tests.text, "unaryTests");
          if (c.error) issues.push({ ...c.error, message: `Allowed values of type "${path}": ${c.error.message}`, elementId: t.id, elementName: path });
        }
      }
      t.components.forEach((c) => visitType(c, false, `${path}.${c.name}`));
    };
    this.model.itemDefinitions.forEach((t) => visitType(t, true, t.name));
    for (const e of this.model.drgElements) {
      if (e.kind === "inputData") checkType(e.variable.typeRef, `input "${e.name}"`, e);
      if (e.kind !== "decision" && e.kind !== "bkm") continue;
      checkType(e.variable.typeRef, `${kindWord(e)} "${e.name}"`, e);
      const scope = new Set(imports.open);
      imports.members = /* @__PURE__ */ new Map();
      const link = (ref, kinds, what) => {
        if (ref === void 0) return;
        const found = this.resolve(ref);
        if (!found) {
          if (!ref.includes("#")) add("error", "BROKEN_LINK", `"${e.name}" has a requirement line to "${ref}", but there is no element with this id.`, e);
          else {
            const missing = this.missingRef(ref, e.name);
            if (missing.code !== "IMPORT_MISSING" && missing.code !== "IMPORT_NAMESPACE_MISMATCH") add("error", missing.code, missing.message, e);
          }
          return;
        }
        const target = found.e;
        if (!kinds.includes(target.kind)) add("error", "BROKEN_LINK", `"${e.name}" has ${what} to "${target.name}", but that is a ${kindWord(target)}.`, e);
        else if (found.unit === this) scope.add(normalizeName(target.name));
        else {
          const aliases = this.aliasesOf(found.unit);
          if (!aliases.length)
            add("error", "BROKEN_LINK", `"${e.name}" has ${what} to "${target.name}" of the model "${found.unit.model.name}", but this model does not import that model (namespace ${found.unit.model.namespace}).`, e);
          for (const alias of aliases) {
            if (alias === "") scope.add(normalizeName(target.name));
            else {
              scope.add(alias);
              if (!imports.members.has(alias)) imports.members.set(alias, /* @__PURE__ */ new Set());
              imports.members.get(alias).add(normalizeName(target.name));
            }
          }
        }
      };
      if (e.kind === "decision") {
        for (const r of e.informationRequirements) {
          link(r.requiredInput, ["inputData"], "an input line");
          link(r.requiredDecision, ["decision"], "a decision line");
          if (r.requiredInput === void 0 && r.requiredDecision === void 0) add("error", "BROKEN_LINK", `"${e.name}" has a requirement line without a target.`, e);
        }
      } else scope.add(normalizeName(e.name));
      for (const k of e.knowledgeRequirements) link(k.requiredKnowledge, ["bkm", "decisionService"], "a knowledge line");
      const expr = e.kind === "decision" ? e.expression : e.encapsulatedLogic;
      if (!expr || expr.kind === "function" && !expr.body) {
        add("warning", "NO_LOGIC", `The ${kindWord(e)} "${e.name}" has no logic yet.`, e);
        continue;
      }
      this.checkExpression(expr, scope, e, issues, imports);
      if (e.kind === "decision" && expr.kind === "decisionTable") {
        const type = e.variable.typeRef;
        const shape = this.shapeOfType(type);
        const manyRules = expr.hitPolicy === "RULE ORDER" || expr.hitPolicy === "OUTPUT ORDER" || expr.hitPolicy === "COLLECT" && !expr.aggregation;
        if (manyRules && shape === "single")
          add("warning", "RESULT_TYPE", `The table of "${e.name}" gives a list (hit policy ${expr.hitPolicy}${expr.hitPolicy === "COLLECT" ? " with no aggregation" : ""}), but the type "${type}" of "${e.name}" is one value. When more than one rule matches, the result does not fit the type, and a decision that reads "${e.name}" then gets no value.${expr.hitPolicy === "COLLECT" ? " Set an aggregation (SUM, MIN, MAX or COUNT), or" : " Change the hit policy, or"} give "${e.name}" a type that is a list.`, e);
      }
    }
    const state = /* @__PURE__ */ new Map();
    const visit = (from, ref, path) => {
      const found = from.resolve(ref);
      if (!found || found.e.kind !== "decision") return;
      const { unit, e } = found;
      const id = unit.key(e.id);
      const name = unit.qualify(e.name);
      if (state.get(id) === 2) return;
      if (state.get(id) === 1) {
        const loop = [...path.slice(path.indexOf(name)), name];
        add("error", "CYCLE", `There is a loop in the requirements: ${loop.join(" \u2192 ")}. A decision cannot need itself.`, { id, name: e.name }, unit.tag);
        return;
      }
      state.set(id, 1);
      for (const r of e.informationRequirements) if (r.requiredDecision) visit(unit, r.requiredDecision, [...path, name]);
      state.set(id, 2);
    };
    for (const d of this.decisions()) visit(this, d.id, []);
    return issues;
  }
  checkExpression(expr, scope, e, issues, imports) {
    const where = { elementId: e.id, elementName: e.name };
    const check = (text, mode, cell, names, emptyOk = true) => {
      if (!text.trim()) {
        if (!emptyOk) issues.push({ severity: "warning", code: "EMPTY_EXPRESSION", message: `"${e.name}" has an empty expression.`, ...where, ...cell ? { cell } : {} });
        return;
      }
      if (imports.blind || [...imports.open].some((n) => text.includes(n))) return;
      const c = this.compile(text, mode);
      if (c.error) {
        issues.push({ ...c.error, ...where, ...cell ? { cell } : {}, message: `${cellLabel(cell)}${c.error.message}` });
        return;
      }
      const memberKnown = (base, member2) => {
        if (this.byName.has(base) || !this.links.some((l) => l.name === base && l.name !== "")) return true;
        return imports.open.has(base) || !!imports.members.get(base)?.has(member2);
      };
      if (open) return;
      for (const u of findUnknownNames(c.node, (n) => names.has(n) || isBuiltinName(n), memberKnown)) {
        const target = this.byName.get(u.name);
        let hint = target ? ` Draw a requirement line from "${u.name}" to "${e.name}".` : "";
        const link = target ? void 0 : this.links.find((l) => l.name !== "" && (u.name === l.name || u.name.startsWith(l.name + ".")));
        if (link && u.name === link.name) hint = ` "${link.name}" is an imported model. Draw a requirement line from the element of "${link.name}" that is needed to "${e.name}".`;
        else if (link?.unit)
          hint = link.unit.byName.has(u.name.slice(link.name.length + 1)) ? ` Draw a requirement line from "${u.name}" to "${e.name}".` : ` The imported model "${link.name}" has no element with this name.`;
        issues.push({
          severity: "error",
          code: "UNKNOWN_NAME",
          message: `${cellLabel(cell)}The name "${u.name}" is not known here.${hint}`,
          ...where,
          ...cell ? { cell } : {},
          span: u.span,
          source: text
        });
      }
    };
    let open = 0;
    const visit = (x, names) => {
      switch (x.kind) {
        case "literal":
          check(x.text, "expression", void 0, names, false);
          break;
        case "decisionTable": {
          if (!x.outputs.length) issues.push({ severity: "error", code: "TABLE_SHAPE", message: `The decision table of "${e.name}" has no output column.`, ...where });
          if (x.outputs.length > 1 && x.outputs.some((o) => !o.name?.trim()))
            issues.push({ severity: "error", code: "TABLE_SHAPE", message: `The decision table of "${e.name}" has more than one output, so each output column needs a name.`, ...where });
          if (x.hitPolicy === "COLLECT" && x.aggregation && x.outputs.length > 1)
            issues.push({ severity: "error", code: "TABLE_SHAPE", message: `Hit policy COLLECT with ${x.aggregation} works only with one output column.`, ...where });
          if ((x.hitPolicy === "PRIORITY" || x.hitPolicy === "OUTPUT ORDER") && !x.outputs.some((o) => o.outputValues?.text.trim()))
            issues.push({ severity: "error", code: "TABLE_SHAPE", message: `Hit policy ${x.hitPolicy} needs a list of output values on an output column. The order of the list is the priority.`, ...where });
          x.inputs.forEach((i, column) => {
            check(i.expression.text, "expression", { column, part: "inputExpression" }, names, false);
            if (i.inputValues) check(i.inputValues.text, "unaryTests", { column, part: "inputExpression" }, names);
          });
          x.outputs.forEach((o, column) => {
            if (o.outputValues) check(o.outputValues.text, "unaryTests", { column, part: "defaultOutput" }, names);
            if (o.defaultOutputEntry) check(o.defaultOutputEntry.text, "expression", { column, part: "defaultOutput" }, names);
          });
          x.rules.forEach((r, rule) => {
            if (r.inputEntries.length !== x.inputs.length || r.outputEntries.length !== x.outputs.length)
              issues.push({
                severity: "error",
                code: "TABLE_SHAPE",
                message: `Rule ${rule + 1} has ${r.inputEntries.length} input cells and ${r.outputEntries.length} output cells, but the table has ${x.inputs.length} input columns and ${x.outputs.length} output columns.`,
                ...where,
                cell: { rule, part: "input" }
              });
            r.inputEntries.forEach((c, column) => check(c.text, "unaryTests", { rule, column, part: "input" }, names));
            r.outputEntries.forEach((c, column) => check(c.text, "expression", { rule, column, part: "output" }, names));
          });
          break;
        }
        case "function": {
          if (x.functionKind && x.functionKind !== "FEEL")
            issues.push({ severity: "warning", code: "UNSUPPORTED", message: `"${e.name}" is a ${x.functionKind} function. Only FEEL functions can be evaluated.`, ...where });
          const inner = new Set(names);
          x.parameters.forEach((p) => inner.add(normalizeName(p.name)));
          if (x.body) visit(x.body, inner);
          break;
        }
        case "context": {
          const inner = new Set(names);
          for (const entry of x.entries) {
            if (entry.expression) visit(entry.expression, inner);
            if (entry.variable) inner.add(normalizeName(entry.variable.name));
          }
          break;
        }
        case "invocation":
          if (x.callee) visit(x.callee, names);
          x.bindings.forEach((b) => b.expression && visit(b.expression, names));
          break;
        case "list":
          x.items.forEach((i) => visit(i, names));
          break;
        case "relation":
          x.rows.forEach((r) => r.cells.forEach((c) => visit(c, names)));
          break;
        case "conditional":
          for (const p of [x.if, x.then, x.else]) if (p.expression) visit(p.expression, names);
          break;
        case "filter": {
          if (x.in.expression) visit(x.in.expression, names);
          const inner = new Set(names);
          inner.add("item");
          open++;
          if (x.match.expression) visit(x.match.expression, inner);
          open--;
          break;
        }
        case "for":
        case "some":
        case "every": {
          if (x.in.expression) visit(x.in.expression, names);
          const inner = new Set(names);
          inner.add(normalizeName(x.variable || "item"));
          if (x.body.expression) visit(x.body.expression, inner);
          break;
        }
        case "unsupported":
          if (!BOXED_KINDS.includes(x.elementName))
            issues.push({ severity: "warning", code: "UNSUPPORTED", message: `"${e.name}" uses a boxed "${x.elementName}" expression. It is kept in the file, but it cannot be evaluated yet.`, ...where });
          break;
      }
    };
    visit(expr, scope);
  }
};
var isBuiltinName = (n) => Object.prototype.hasOwnProperty.call(BUILTINS, n);
var BOXED_KINDS = ["conditional", "filter", "for", "some", "every"];
var boxedCache = /* @__PURE__ */ new WeakMap();
function boxedPart2(xml, name) {
  const holder = xml.children.find((c) => isElement(c) && c.name === name);
  const inner = holder?.children.find(isElement);
  if (!inner) return void 0;
  if (!boxedCache.has(inner)) {
    const doc = el("definitions", { xmlns: DMN16.model, id: "x", name: "x", namespace: "x" }, [el("decision", { id: "d", name: "d" }, [el("variable", { name: "d" }), inner])]);
    const d = parseDmn(writeXml(doc)).model?.drgElements[0];
    boxedCache.set(inner, d && d.kind === "decision" ? d.expression ?? null : null);
  }
  return boxedCache.get(inner) ?? void 0;
}
function kindWord(e) {
  return { inputData: "input data element", decision: "decision", bkm: "BKM", decisionService: "decision service", knowledgeSource: "knowledge source" }[e.kind];
}
function cellLabel(cell) {
  if (!cell) return "";
  const col = cell.column !== void 0 ? `column ${cell.column + 1}` : "";
  switch (cell.part) {
    case "input":
      return `Rule ${(cell.rule ?? 0) + 1}, input ${col}: `;
    case "output":
      return `Rule ${(cell.rule ?? 0) + 1}, output ${col}: `;
    case "inputExpression":
      return `Input ${col}: `;
    default:
      return `Output ${col}: `;
  }
}
function collectContextKeys(text, into) {
  if (!text.includes(":")) return;
  for (const m of text.matchAll(/"((?:[^"\\\n]|\\.)+)"\s*:/g)) into.add(m[1].replace(/\\(.)/g, "$1"));
  for (const m of text.matchAll(/[{,]\s*([\p{L}_][\p{L}\p{N}_]*(?:[ \t]+[\p{L}\p{N}_]+)+)\s*:/gu)) into.add(m[1]);
}
function collectExpressionNames(x, into) {
  switch (x.kind) {
    case "literal":
      collectContextKeys(x.text, into);
      break;
    case "function":
      x.parameters.forEach((p) => into.add(p.name));
      if (x.body) collectExpressionNames(x.body, into);
      break;
    case "context":
      for (const e of x.entries) {
        if (e.variable) into.add(e.variable.name);
        if (e.expression) collectExpressionNames(e.expression, into);
      }
      break;
    case "invocation":
      if (x.callee) collectExpressionNames(x.callee, into);
      for (const b of x.bindings) {
        into.add(b.parameter.name);
        if (b.expression) collectExpressionNames(b.expression, into);
      }
      break;
    case "list":
      x.items.forEach((i) => collectExpressionNames(i, into));
      break;
    case "relation":
      x.columns.forEach((c) => into.add(c.name));
      x.rows.forEach((r) => r.cells.forEach((c) => collectExpressionNames(c, into)));
      break;
    case "decisionTable":
      x.outputs.forEach((o) => {
        if (o.name) into.add(o.name);
        if (o.defaultOutputEntry) collectContextKeys(o.defaultOutputEntry.text, into);
      });
      x.inputs.forEach((i) => collectContextKeys(i.expression.text, into));
      x.rules.forEach((r) => [...r.inputEntries, ...r.outputEntries].forEach((c) => collectContextKeys(c.text, into)));
      break;
    case "conditional":
    case "filter":
    case "for":
    case "some":
    case "every":
      if (x.kind !== "conditional" && x.kind !== "filter" && x.variable) into.add(x.variable);
      for (const p of boxedParts(x)) if (p.part.expression) collectExpressionNames(p.part.expression, into);
      break;
    case "unsupported": {
      const walk = (n) => {
        if (n.attributes.iteratorVariable) into.add(n.attributes.iteratorVariable);
        if (n.attributes.name) into.add(n.attributes.name);
        n.children.forEach((c) => isElement(c) ? walk(c) : "text" in c && collectContextKeys(c.text, into));
      };
      walk(x.xml);
      break;
    }
  }
}
var Run = class _Run {
  constructor(engine2, rt, parent) {
    this.rt = rt;
    this.inputs = /* @__PURE__ */ new Map();
    /** The inputs that got no value: the id for an input of the main model, the key for an imported one. */
    this.missing = /* @__PURE__ */ new Set();
    this.overrides = /* @__PURE__ */ new Map();
    this.results = /* @__PURE__ */ new Map();
    this.visiting = [];
    this.visitingNames = [];
    this.invocations = [];
    /** The calls and the rules of the table of each function, over all calls of the run. A run inside a decision service shares it. */
    this.functionRules = /* @__PURE__ */ new Map();
    /** The rules of the table of each decision that matched and that gave the result, over every evaluation of the run. A run inside a decision service shares it. */
    this.decisionRules = /* @__PURE__ */ new Map();
    /** Problems of the graph itself (a broken link, a loop, a decision without logic), with the element they belong to. */
    this.structural = [];
    this.functions = /* @__PURE__ */ new Map();
    /** Graph problems of each BKM (a broken knowledge line of its own or of a BKM it needs), by its key. */
    this.graphIssues = /* @__PURE__ */ new Map();
    this.depth = 0;
    if (parent) this.current = parent.current;
    else {
      const current = this.current = { engine: engine2 };
      rt.resolveType = (name) => current.engine.lookupType(name) ? (v) => current.engine.mismatch(v, name, rt, 0, true) === void 0 : void 0;
    }
  }
  get engine() {
    return this.current.engine;
  }
  /** Runs `fn` as logic of the model of `unit`. */
  within(unit, fn) {
    const before2 = this.current.engine;
    this.current.engine = unit;
    try {
      return fn();
    } finally {
      this.current.engine = before2;
    }
  }
  loadInputs(values, issues) {
    const root = this.engine.root;
    const used = /* @__PURE__ */ new Set();
    for (const unit of root.units.values()) {
      for (const e of unit.model.drgElements) {
        if (e.kind !== "inputData") continue;
        let raw;
        let found = false;
        let conflict = false;
        const take = (v, topKey) => {
          used.add(topKey);
          if (!found) {
            raw = v;
            found = true;
          } else if (!conflict) {
            try {
              conflict = JSON.stringify(v) !== JSON.stringify(raw);
            } catch {
              conflict = false;
            }
          }
        };
        if (unit === root) {
          used.add(e.name);
          used.add(e.id);
          raw = Object.prototype.hasOwnProperty.call(values, e.name) ? values[e.name] : values[e.id];
          found = own(values, e.name) || own(values, e.id);
        } else {
          const namespace = unit.model.namespace;
          for (const key of [`${namespace}#${e.id}`, `${namespace}#${e.name}`]) if (own(values, key)) take(values[key], key);
          for (const path of unit.paths) {
            const parts2 = path.filter((p) => p !== "");
            if (!parts2.length) {
              if (!root.byName.has(normalizeName(e.name)) && own(values, e.name)) take(values[e.name], e.name);
              continue;
            }
            const flat = [...parts2, e.name].join(".");
            if (own(values, flat)) take(values[flat], flat);
            let node = values;
            for (const p of parts2) node = own(node, p) ? node[p] : void 0;
            if (own(node, e.name)) take(node[e.name], parts2[0]);
          }
        }
        if (!found) this.missing.add(unit === root ? e.id : unit.key(e.id));
        const label = unit.qualify(e.name);
        const where = { elementId: unit.key(e.id), elementName: e.name, ...unit.tag };
        if (conflict)
          issues.push({ severity: "warning", code: "INPUT_CONFLICT", message: `The input "${label}" got different values under different names. It is one input, so the first value is used.`, ...where });
        const value = unit.coerce(raw, e.variable.typeRef, label, (code, message, path) => issues.push({ severity: code === "INPUT_FIELD" ? "warning" : "error", code, message, ...where, ...path ? { path } : {} }), this.rt);
        this.inputs.set(unit.key(e.id), value);
      }
    }
    for (const l of root.links) if (l.name !== "") used.add(l.name);
    for (const key of Object.keys(values)) {
      if (!used.has(key) && !root.findQualified(key))
        issues.push({ severity: "warning", code: "UNKNOWN_INPUT", message: `The input value "${key}" is not used: the model has no input data element with this name.` });
    }
  }
  /** Runs `fn` and marks the warnings it adds with the place they come from. */
  at(where, source, fn) {
    const start = this.rt.warnings.length;
    try {
      return fn();
    } finally {
      for (let i = start; i < this.rt.warnings.length; i++) {
        const w = this.rt.warnings[i];
        if (!w.where) {
          w.where = where;
          if (source !== void 0) w.source = source;
        }
      }
    }
  }
  issuesSince(start, self, unit) {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const w of this.rt.warnings.slice(start)) {
      const where = w.where ?? self;
      let message = w.message;
      if (w.code === "UNKNOWN_NAME") {
        const m = /^The name "(.*)" is not known here\.$/.exec(message);
        const home = where.modelNamespace === void 0 ? unit.root : unit.units.get(where.modelNamespace) ?? unit;
        if (m && home.byName.has(m[1])) message += ` Draw a requirement line from "${m[1]}" to "${where.elementName}".`;
      }
      if (where.cell) message = cellLabel(where.cell) + message;
      const issue = warningToIssue({ ...w, message }, where);
      const key = JSON.stringify([issue.code, issue.message, issue.elementId, issue.cell, issue.span]);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(issue);
      }
    }
    return out;
  }
  feel(text, mode, where) {
    const c = this.engine.compile(text, mode);
    if (c.error) this.at(where, text, () => this.rt.warn(c.error.code, c.error.message, c.error.span));
    return c;
  }
  expr(text, scope, where) {
    if (!text.trim()) return null;
    const c = this.feel(text, "expression", where);
    return c.node ? this.at(where, text, () => safely(() => evaluate(c.node, scope, this.rt), this.rt)) : null;
  }
  // ------------------------------------------------------------ DRG
  /** Puts the value of a required element into `vars` under the name that the logic of `from` uses for it. */
  bind(vars, from, target, value) {
    const name = normalizeName(target.e.name);
    if (target.unit === from) {
      vars[name] = value;
      return;
    }
    for (const alias of from.aliasesOf(target.unit)) {
      if (alias === "") {
        if (!from.byName.has(name)) vars[name] = value;
        continue;
      }
      const holder = vars[alias];
      const ctx = isContext(holder) ? holder : vars[alias] = {};
      ctx[name] = value;
    }
  }
  decision(unit, d) {
    const id = unit.key(d.id);
    if (this.overrides.has(id)) return this.overrides.get(id);
    const done = this.results.get(id);
    if (done) return done.value;
    const where = { elementId: id, elementName: d.name, ...unit.tag };
    const result = { id, name: d.name, ...unit === unit.root ? {} : { qualifiedName: unit.qualify(d.name), ...unit.tag }, value: null, json: null, issues: [] };
    if (this.visiting.includes(id)) return null;
    this.visiting.push(id);
    this.visitingNames.push(unit.qualify(d.name));
    const structural = [];
    const vars = {};
    const before2 = this.current.engine;
    this.current.engine = unit;
    try {
      for (const r of d.informationRequirements) {
        const ref = r.requiredInput ?? r.requiredDecision;
        if (ref === void 0) continue;
        const target = unit.resolve(ref);
        if (!target || target.e.kind !== "inputData" && target.e.kind !== "decision") {
          const problem = !target && ref.includes("#") ? unit.missingRef(ref, d.name) : { code: "BROKEN_LINK", message: `"${d.name}" has a requirement line to "${ref}", but there is no input or decision with this id.` };
          if (!structural.some((s) => s.code === problem.code && s.message === problem.message)) structural.push({ severity: "error", ...problem, ...where });
          continue;
        }
        const key = target.unit.key(target.e.id);
        if (target.e.kind === "decision" && this.visiting.includes(key)) {
          const loop = [...this.visitingNames.slice(this.visiting.indexOf(key)), target.unit.qualify(target.e.name)];
          structural.push({ severity: "error", code: "CYCLE", message: `There is a loop in the requirements: ${loop.join(" \u2192 ")}. A decision cannot need itself.`, ...where });
          this.bind(vars, unit, target, null);
          continue;
        }
        this.bind(vars, unit, target, target.e.kind === "inputData" ? this.overrides.has(key) ? this.overrides.get(key) : this.inputs.get(key) ?? null : this.decision(target.unit, target.e));
      }
      this.knowledge(unit, d, vars, structural);
      const start = this.rt.warnings.length;
      let value = null;
      if (!d.expression) structural.push({ severity: "error", code: "NO_LOGIC", message: `The decision "${d.name}" has no logic yet, so it has no result.`, ...where });
      else if (structural.some((s) => s.code === "IMPORT_MISSING" || s.code === "IMPORT_NAMESPACE_MISMATCH")) {
      } else {
        const trace = {};
        const outer = this.caller;
        this.caller = id;
        try {
          value = this.at(where, void 0, () => this.expression(d.expression, new Scope(vars), where, trace));
        } finally {
          this.caller = outer;
        }
        if (trace.table) {
          result.table = trace.table;
          let hits = this.decisionRules.get(id);
          if (!hits) this.decisionRules.set(id, hits = { matched: /* @__PURE__ */ new Set(), selected: /* @__PURE__ */ new Set() });
          for (const r of trace.table.matchedRules) hits.matched.add(r);
          for (const r of trace.table.selectedRules) hits.selected.add(r);
        }
        if (trace.entries) result.entries = trace.entries;
        value = this.fitType(value, d.variable.typeRef ?? expressionType(d.expression), `The result of "${d.name}"`, where);
      }
      result.value = value;
      result.json = toJson(value);
      result.issues = [...structural, ...this.issuesSince(start, where, unit)];
      this.structural.push(...structural);
    } finally {
      this.visiting.pop();
      this.visitingNames.pop();
      this.current.engine = before2;
    }
    this.results.set(id, result);
    return result.value;
  }
  fitType(value, typeRef, what, where) {
    if (value === null || !typeRef) return value;
    value = dateAsDateTime(value, typeRef);
    if (Array.isArray(value) && value.length === 1 && !this.engine.isCollectionType(typeRef) && (SIMPLE_TYPES[typeRef] || this.engine.lookupType(typeRef))) {
      if (this.engine.mismatch(value[0], typeRef, this.rt) === void 0) return value[0];
    }
    const m = this.engine.mismatch(value, typeRef, this.rt);
    if (!m) return value;
    if (this.engine.isCollectionType(typeRef) && !Array.isArray(value) && this.engine.mismatch([value], typeRef, this.rt) === void 0) return [value];
    return this.at(where, void 0, () => this.rt.warn("TYPE_MISMATCH", `${what} does not fit its type ${typeRef}: ${m}. So the result is null.`, void 0));
  }
  /** Puts the functions that an element may call (BKMs, decision services) into `vars`. */
  knowledge(unit, e, vars, structural) {
    for (const k of e.knowledgeRequirements) {
      const target = unit.resolve(k.requiredKnowledge);
      if (!target || target.e.kind !== "bkm" && target.e.kind !== "decisionService") {
        const problem = !target && k.requiredKnowledge.includes("#") ? unit.missingRef(k.requiredKnowledge, e.name) : { code: "BROKEN_LINK", message: `"${e.name}" has a knowledge line to "${k.requiredKnowledge}", but there is no BKM or decision service with this id.` };
        if (!structural.some((s) => s.code === problem.code && s.message === problem.message)) structural.push({ severity: "error", ...problem, elementId: unit.key(e.id), elementName: e.name, ...unit.tag });
        continue;
      }
      this.bind(vars, unit, target, this.callable(target.unit, target.e));
      for (const s of this.graphIssues.get(target.unit.key(target.e.id)) ?? []) {
        if (!structural.some((x) => x.code === s.code && x.message === s.message)) structural.push(s);
      }
    }
  }
  /** Wraps a BKM or decision service function so that each call is written to the trace. */
  recorded(unit, e, params, invoke) {
    return new FeelFunction(e.name, params, (args) => {
      this.lastTable = void 0;
      const value = invoke(args);
      const table = this.lastTable;
      this.lastTable = void 0;
      const key = unit.key(e.id);
      let hits = this.functionRules.get(key);
      if (!hits) this.functionRules.set(key, hits = { calls: 0, matched: /* @__PURE__ */ new Set(), selected: /* @__PURE__ */ new Set() });
      hits.calls++;
      if (table) {
        for (const r of table.matchedRules) hits.matched.add(r);
        for (const r of table.selectedRules) hits.selected.add(r);
      }
      if (this.invocations.length < 500) {
        const named = {};
        params.forEach((p, i) => named[p] = toJson(args[i] ?? null));
        this.invocations.push({ elementId: unit.key(e.id), elementName: e.name, ...unit.tag, ...this.caller ? { callerId: this.caller } : {}, arguments: named, value, json: toJson(value), ...table ? { table } : {} });
      }
      return value;
    });
  }
  callable(unit, e) {
    const id = unit.key(e.id);
    const cached = this.functions.get(id);
    if (cached !== void 0) return cached;
    const where = { elementId: id, elementName: e.name, ...unit.tag };
    let fn;
    if (e.kind === "bkm") {
      const logic = e.encapsulatedLogic;
      if (!logic || !logic.body) {
        fn = this.recorded(unit, e, [], () => this.at(where, void 0, () => this.rt.warn("NO_LOGIC", `The BKM "${e.name}" has no logic yet, so a call gives null.`, void 0)));
      } else {
        const vars = {};
        const structural = [];
        const holder = {};
        const self = this.recorded(unit, e, logic.parameters.map((p) => normalizeName(p.name)), (args) => holder.fn.invoke(args));
        this.functions.set(id, self);
        vars[normalizeName(e.name)] = self;
        this.knowledge(unit, e, vars, structural);
        this.graphIssues.set(id, structural);
        holder.fn = this.within(unit, () => this.functionValue(e.name, logic, new Scope(vars), where));
        return self;
      }
    } else {
      const ids = [...e.inputData, ...e.inputDecisions];
      const targets = ids.map((ref) => unit.resolve(ref));
      const params = ids.map((ref, i) => normalizeName(targets[i]?.e.name ?? ref));
      fn = this.recorded(
        unit,
        e,
        params,
        (args) => this.within(unit, () => {
          const inner = new _Run(unit, this.rt, this);
          inner.inputs = this.inputs;
          inner.invocations = this.invocations;
          inner.functionRules = this.functionRules;
          inner.decisionRules = this.decisionRules;
          inner.caller = this.caller;
          const byName = args.names !== void 0;
          if (args.length > ids.length || args.length < ids.length && !byName)
            return this.at(
              where,
              void 0,
              () => this.rt.warn("BAD_ARGUMENT", `"${e.name}" takes ${ids.length} value${ids.length === 1 ? "" : "s"} (${params.join(", ") || "none"}), but the call gives ${args.length}. So the call gives null.`, void 0)
            );
          for (let i = 0; i < ids.length; i++) {
            let value = args[i] ?? null;
            const target = targets[i];
            const owner = target?.unit ?? unit;
            const typeRef = target && (target.e.kind === "inputData" || target.e.kind === "decision") ? target.e.variable.typeRef : void 0;
            if (value !== null && typeRef) {
              if (Array.isArray(value) && value.length === 1 && !owner.isCollectionType(typeRef) && owner.mismatch(value[0], typeRef, this.rt) === void 0) value = value[0];
              else if (!Array.isArray(value) && owner.isCollectionType(typeRef) && owner.mismatch([value], typeRef, this.rt) === void 0) value = [value];
              const m = owner.mismatch(value, typeRef, this.rt);
              if (m)
                return this.at(
                  where,
                  void 0,
                  () => this.rt.warn("BAD_ARGUMENT", `"${e.name}" was called with a value that does not fit "${params[i]}" of type ${typeRef}: ${m}. So the call gives null.`, void 0)
                );
            }
            inner.overrides.set(target ? target.unit.key(target.e.id) : ids[i], value);
          }
          const out = {};
          for (const ref of e.outputDecisions) {
            const target = unit.resolve(ref);
            if (!target || target.e.kind !== "decision") {
              this.at(where, void 0, () => this.rt.warn("BROKEN_LINK", `The decision service "${e.name}" has an output decision "${ref}" that does not exist.`, void 0));
              continue;
            }
            out[target.e.name] = inner.decision(target.unit, target.e);
          }
          for (const s of inner.structural)
            this.at(
              { elementId: s.elementId, elementName: s.elementName, ...s.modelNamespace !== void 0 ? { importName: s.importName, modelNamespace: s.modelNamespace } : {} },
              void 0,
              () => this.rt.warn(s.code, s.message, void 0)
            );
          const keys = Object.keys(out);
          return keys.length === 1 ? out[keys[0]] : out;
        })
      );
    }
    this.functions.set(id, fn);
    return fn;
  }
  functionValue(name, def, scope, where) {
    const params = def.parameters.map((p) => normalizeName(p.name));
    const home = this.engine;
    const call2 = (args) => {
      if (def.functionKind && def.functionKind !== "FEEL")
        return this.at(where, void 0, () => this.rt.warn("UNSUPPORTED", `"${name}" is a ${def.functionKind} function. Only FEEL functions can be evaluated.`, void 0));
      if (!def.body) return null;
      if (this.depth > 150) return this.at(where, void 0, () => this.rt.warn("RECURSION", `"${name}" calls itself too many times (more than 150 levels).`, void 0));
      const vars = {};
      for (let i = 0; i < params.length; i++) {
        let value = args[i] ?? null;
        const typeRef = def.parameters[i].typeRef;
        if (value !== null && typeRef) {
          if (Array.isArray(value) && value.length === 1 && !this.engine.isCollectionType(typeRef) && this.engine.mismatch(value[0], typeRef, this.rt) === void 0) value = value[0];
          else if (!Array.isArray(value) && this.engine.isCollectionType(typeRef) && this.engine.mismatch([value], typeRef, this.rt) === void 0) value = [value];
          value = dateAsDateTime(value, typeRef);
          const m = this.engine.mismatch(value, typeRef, this.rt);
          if (m)
            return this.at(
              where,
              void 0,
              () => this.rt.warn("BAD_ARGUMENT", `"${name}" was called with a value that does not fit the parameter "${def.parameters[i].name}" of type ${typeRef}: ${m}. So the call gives null.`, void 0)
            );
        }
        vars[params[i]] = value;
      }
      this.depth++;
      try {
        const trace = {};
        const result = this.at(where, void 0, () => this.expression(def.body, new Scope(vars, scope), where, trace));
        this.lastTable = trace.table;
        return this.fitType(this.fitType(result, def.body.typeRef, `The result of "${name}"`, where), def.typeRef, `The result of "${name}"`, where);
      } finally {
        this.depth--;
      }
    };
    return new FeelFunction(name, params, (args) => this.engine === home ? call2(args) : this.within(home, () => call2(args)));
  }
  // ------------------------------------------------------------ boxed expressions
  /** Evaluates an expression and checks the result against the type that the expression declares for itself. */
  expression(x, scope, where, trace) {
    const value = this.expressionValue(x, scope, where, trace);
    return x.typeRef && x.kind !== "function" ? this.fitType(value, x.typeRef, `The value of an expression in "${where.elementName}"`, where) : value;
  }
  expressionValue(x, scope, where, trace) {
    switch (x.kind) {
      case "literal":
        if (!x.text.trim()) return this.at(where, void 0, () => this.rt.warn("EMPTY_EXPRESSION", `"${where.elementName}" has an empty expression, so the result is null.`, void 0));
        return this.expr(x.text, scope, where);
      case "decisionTable":
        return this.table(x, scope, where, trace);
      case "function":
        return this.functionValue(where.elementName ?? "function", x, scope, where);
      case "context": {
        const ctx = {};
        const inner = new Scope(ctx, scope);
        const entries = trace.entries = [];
        for (const entry of x.entries) {
          const v = entry.expression ? this.expression(entry.expression, inner, where, {}) : null;
          if (!entry.variable) {
            entries.push({ name: "", value: v, json: toJson(v) });
            return v;
          }
          const fitted = this.fitType(v, entry.variable.typeRef, `The context entry "${entry.variable.name}"`, where);
          ctx[normalizeName(entry.variable.name)] = fitted;
          entries.push({ name: entry.variable.name, value: fitted, json: toJson(fitted) });
        }
        return ctx;
      }
      case "invocation": {
        const fn = x.callee ? this.expression(x.callee, scope, where, {}) : null;
        if (!(fn instanceof FeelFunction)) {
          const name = x.callee?.kind === "literal" ? x.callee.text : "the function";
          return this.at(where, void 0, () => this.rt.warn("NOT_A_FUNCTION", `The invocation in "${where.elementName}" calls "${name}", but that is not a function that is known here.`, void 0));
        }
        const signatures = fn.signatures ?? [fn.parameters];
        const names = x.bindings.map((b) => normalizeName(b.parameter.name));
        const parameters = signatures.find((s) => names.every((n) => s.includes(n))) ?? fn.parameters;
        const args = parameters.map(() => null);
        let last = -1;
        for (const b of x.bindings) {
          const at = parameters.indexOf(normalizeName(b.parameter.name));
          const v = b.expression ? this.expression(b.expression, scope, where, {}) : null;
          if (at < 0)
            this.at(where, void 0, () => this.rt.warn("BAD_ARGUMENT", `"${fn.name}" has no parameter "${b.parameter.name}". Its parameters are: ${signatures.map((s) => s.join(", ") || "(none)").join(" or ")}.`, void 0));
          else {
            args[at] = v;
            last = Math.max(last, at);
          }
        }
        if (fn.signatures) args.length = last + 1;
        return fn.invoke(args);
      }
      case "list":
        return x.items.map((i) => this.expression(i, scope, where, {}));
      case "relation":
        return x.rows.map((r) => {
          const row = {};
          x.columns.forEach((c, i) => {
            const v = r.cells[i] ? this.expression(r.cells[i], scope, where, {}) : null;
            row[normalizeName(c.name)] = this.fitType(v, c.typeRef, `The value in the relation column "${c.name}"`, where);
          });
          return row;
        });
      case "conditional":
      case "filter":
      case "for":
      case "some":
      case "every": {
        const parts2 = boxedParts(x);
        const variable = x.kind === "conditional" || x.kind === "filter" ? "" : x.variable;
        return this.boxed(x.kind, variable, (name) => parts2.find((p) => p.name === (name === "return" || name === "satisfies" ? "body" : name))?.part.expression, scope, where, trace);
      }
      case "unsupported":
        return this.boxed(x.elementName, x.xml.attributes.iteratorVariable ?? "", (name) => boxedPart2(x.xml, name), scope, where, {});
    }
  }
  /**
   * A boxed conditional, filter or loop. `part` gives the expression of a box by its name in the file
   * (if, then, else, in, match, return, satisfies). The trace gets the values of the boxes that give one value:
   * the test of an `if` and the branch that ran, and the list of a filter or a loop.
   */
  boxed(kind, iterator, part, scope, where, trace) {
    const entries = trace.entries = [];
    const seen = (name, v) => {
      entries.push({ name, value: v, json: toJson(v) });
      return v;
    };
    const x = { elementName: kind };
    const run = (e, s) => e ? this.expression(e, s, where, {}) : null;
    const variable = normalizeName(iterator || "item");
    const notBoolean = (what, v) => this.at(where, void 0, () => this.rt.warn("BAD_CONDITION", `${what} must give true or false, but it gave ${formatValue(v)}. So the result is null.`, void 0));
    const items = () => {
      const v = seen("in", run(part("in"), scope));
      return v === null ? null : Array.isArray(v) ? v : [v];
    };
    switch (x.elementName) {
      case "conditional": {
        const c = seen("if", run(part("if"), scope));
        if (c !== null && typeof c !== "boolean") return notBoolean('The condition of the boxed "if"', c);
        return seen(c === true ? "then" : "else", run(c === true ? part("then") : part("else"), scope));
      }
      case "filter": {
        const list2 = items();
        if (!list2) return null;
        const kept = [];
        for (const item of list2) {
          const m = run(part("match"), new Scope(isContext(item) ? { item, ...item } : { item }, scope));
          if (m !== null && typeof m !== "boolean") return notBoolean("The test of the boxed filter", m);
          if (m === true) kept.push(item);
        }
        return kept;
      }
      case "for": {
        const list2 = items();
        return list2 && list2.map((item) => run(part("return"), new Scope({ [variable]: item }, scope)));
      }
      case "some":
      case "every": {
        const list2 = items();
        if (!list2) return null;
        const results = list2.map((item) => run(part("satisfies"), new Scope({ [variable]: item }, scope)));
        const odd = results.find((r) => r !== null && typeof r !== "boolean");
        if (odd !== void 0) return notBoolean(`The test of the boxed "${x.elementName}"`, odd);
        const want = x.elementName === "every";
        if (results.some((r) => r === !want)) return !want;
        return results.every((r) => r === want) ? want : null;
      }
    }
    return this.at(where, void 0, () => this.rt.warn("UNSUPPORTED", `"${where.elementName}" uses a boxed "${x.elementName}" expression. It cannot be evaluated yet.`, void 0));
  }
  // ------------------------------------------------------------ decision tables
  table(t, scope, where, trace) {
    const rt = this.rt;
    const cell = (c) => ({ ...where, cell: c });
    const inputValues = t.inputs.map((i, column) => this.expr(i.expression.text, scope, cell({ column, part: "inputExpression" })));
    const cellMatches = [];
    const matched = [];
    t.rules.forEach((rule, r) => {
      const row = [];
      let all = true;
      for (let column = 0; column < t.inputs.length; column++) {
        const text = rule.inputEntries[column]?.text ?? "";
        let m = true;
        if (text.trim() !== "" && text.trim() !== "-") {
          const w = cell({ rule: r, column, part: "input" });
          const c = this.feel(text, "unaryTests", w);
          m = c.node ? this.at(w, text, () => evaluateTests(c.node, inputValues[column], scope, rt)) : null;
        }
        row.push(m);
        if (m !== true) all = false;
      }
      cellMatches.push(row);
      if (all) matched.push(r);
    });
    const outputOf = (r) => {
      const values = t.outputs.map((o, column) => {
        const w = cell({ rule: r, column, part: "output" });
        const v = this.expr(t.rules[r].outputEntries[column]?.text ?? "", scope, w);
        return this.fitType(v, o.typeRef, "The output", w);
      });
      return this.combine(t.outputs, values);
    };
    const info = { hitPolicy: t.hitPolicy + (t.hitPolicy === "COLLECT" && t.aggregation ? ` ${t.aggregation}` : ""), inputValues, matchedRules: matched, selectedRules: matched, cellMatches, usedDefault: false };
    trace.table = info;
    const fail = (code, message) => {
      info.selectedRules = [];
      return this.at(where, void 0, () => rt.warn(code, message, void 0));
    };
    const multi = t.hitPolicy === "COLLECT" || t.hitPolicy === "RULE ORDER" || t.hitPolicy === "OUTPUT ORDER";
    if (matched.length === 0) {
      info.usedDefault = true;
      if (t.hitPolicy === "COLLECT" && t.aggregation === "COUNT") return 0;
      const defaults = t.outputs.map((o, column) => {
        if (!o.defaultOutputEntry) return null;
        const w = cell({ column, part: "defaultOutput" });
        return this.fitType(this.expr(o.defaultOutputEntry.text, scope, w), o.typeRef, "The default output", w);
      });
      const hasDefault = t.outputs.some((o) => o.defaultOutputEntry?.text.trim());
      if (multi) return t.aggregation ? hasDefault ? this.combine(t.outputs, defaults) : null : hasDefault ? [this.combine(t.outputs, defaults)] : [];
      if (hasDefault) return this.combine(t.outputs, defaults);
      this.at(
        where,
        void 0,
        () => rt.warn(
          "NO_RULE_MATCHED",
          `No rule of "${where.elementName}" matches these inputs (${t.inputs.map((i, n) => `${i.expression.text} = ${formatValue(inputValues[n])}`).join(", ")}), so the result is null.`,
          void 0
        )
      );
      return null;
    }
    switch (t.hitPolicy) {
      case "UNIQUE":
        if (matched.length > 1)
          return fail("HIT_POLICY_UNIQUE", `Rules ${ruleNumbers(matched)} of "${where.elementName}" all match. With hit policy UNIQUE only one rule may match, so the result is null.`);
        return outputOf(matched[0]);
      case "FIRST":
        info.selectedRules = [matched[0]];
        return outputOf(matched[0]);
      case "ANY": {
        const outputs = matched.map(outputOf);
        if (outputs.some((o) => feelEquals(o, outputs[0]) !== true))
          return fail("HIT_POLICY_ANY", `Rules ${ruleNumbers(matched)} of "${where.elementName}" match but give different outputs. With hit policy ANY all matching rules must give the same output, so the result is null.`);
        return outputs[0];
      }
      case "PRIORITY":
      case "OUTPUT ORDER": {
        const order = this.priorityOrder(t, matched, scope, where, outputOf);
        if (!order) return fail("HIT_POLICY_PRIORITY", `Hit policy ${t.hitPolicy} of "${where.elementName}" needs a list of output values. The order of the list is the priority.`);
        if (t.hitPolicy === "PRIORITY") {
          info.selectedRules = [order[0].rule];
          return order[0].value;
        }
        info.selectedRules = order.map((o) => o.rule);
        return order.map((o) => o.value);
      }
      case "RULE ORDER":
        return matched.map(outputOf);
      case "COLLECT": {
        const outputs = matched.map(outputOf);
        if (!t.aggregation) return outputs;
        if (t.aggregation === "COUNT") return outputs.length;
        if (t.outputs.length > 1) return fail("HIT_POLICY_COLLECT", `Hit policy COLLECT with ${t.aggregation} works only with one output column.`);
        if (t.aggregation === "SUM") {
          if (!outputs.every((o) => isNum(o))) return fail("HIT_POLICY_COLLECT", `COLLECT with SUM needs numbers, but the matching rules of "${where.elementName}" give ${formatValue(outputs)}.`);
          return outputs.reduce((a, b) => a === null ? null : numAdd(a, b), 0);
        }
        let best = outputs[0];
        for (const o of outputs) {
          const c = o === null || best === null ? null : feelCompare(o, best);
          if (c === null) return fail("HIT_POLICY_COLLECT", `COLLECT with ${t.aggregation} cannot compare the outputs ${formatValue(outputs)} of "${where.elementName}".`);
          if (t.aggregation === "MIN" ? c < 0 : c > 0) best = o;
        }
        return best;
      }
    }
  }
  combine(outputs, values) {
    if (outputs.length === 1) return values[0];
    const ctx = {};
    outputs.forEach((o, i) => ctx[normalizeName(o.name ?? `output ${i + 1}`)] = values[i]);
    return ctx;
  }
  /** Sorts the matching rules by the priority of their outputs (the order of the output values lists). */
  priorityOrder(t, matched, scope, where, outputOf) {
    const lists = t.outputs.map((o, column) => {
      const text = o.outputValues?.text ?? "";
      if (!text.trim()) return void 0;
      const w = { ...where, cell: { column, part: "defaultOutput" } };
      const c = this.feel(text, "unaryTests", w);
      if (!c.node || c.node.type !== "unaryTests") return void 0;
      const tests = c.node.tests;
      return this.at(w, text, () => tests.map((n) => evaluate(n, scope, this.rt)));
    });
    if (!lists.some((l) => l)) return void 0;
    const rank = (value) => lists.map((l, i) => {
      if (!l) return 0;
      const v = t.outputs.length === 1 ? value : isContext(value) ? value[normalizeName(t.outputs[i].name ?? `output ${i + 1}`)] ?? null : null;
      const at = l.findIndex((x) => feelEquals(x, v) === true);
      return at < 0 ? Number.MAX_SAFE_INTEGER : at;
    });
    return matched.map((rule) => {
      const value = outputOf(rule);
      return { rule, value, rank: rank(value) };
    }).sort((a, b) => {
      for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
      return a.rule - b.rule;
    });
  }
};
function expressionType(x) {
  return x.typeRef;
}

// ../engine/src/analysis.ts
var NO_DOMAIN = { min0: false, whole: false };
var both = (list2) => list2.length ? { min0: list2.every((d) => d.min0), whole: list2.every((d) => d.whole) } : NO_DOMAIN;
var COUNTS = /* @__PURE__ */ new Set(["count", "string length"]);
var KEEPS = /* @__PURE__ */ new Set(["sum", "max", "min", "product"]);
function domainOf(engine2, text, local = []) {
  const c = engine2.compile(text, "expression");
  if (!c.node) return NO_DOMAIN;
  const NONE = /* @__PURE__ */ new Set();
  const plus = (bound, names) => names.length ? /* @__PURE__ */ new Set([...bound, ...names.map(normalizeName)]) : bound;
  const at = (from, node, names = []) => ({ node, unit: from.unit, bound: plus(from.bound, names) });
  const boxed = (e, unit, bound, field, depth) => {
    if (!e || depth > 8) return void 0;
    if (e.kind === "literal") {
      const x = unit.compile(e.text, "expression");
      if (!x.node) return void 0;
      const here2 = { node: x.node, unit, bound };
      return field === void 0 ? [here2] : fieldOf(here2, field, depth + 1);
    }
    if (e.kind === "context") {
      const inside = plus(bound, e.entries.map((x) => x.variable?.name ?? "").filter(Boolean));
      const result = e.entries.find((x) => !x.variable);
      if (result) return boxed(result.expression, unit, inside, field, depth + 1);
      if (field === void 0) return void 0;
      const named = e.entries.filter((x) => x.variable && normalizeName(x.variable.name) === field);
      const entry = named.length === 1 ? named[0] : void 0;
      return entry ? boxed(entry.expression, unit, inside, void 0, depth + 1) : void 0;
    }
    return void 0;
  };
  let inputDecisions;
  const given = () => {
    if (!inputDecisions) {
      inputDecisions = /* @__PURE__ */ new Set();
      for (const unit of engine2.units.values())
        for (const service of unit.model.drgElements)
          if (service.kind === "decisionService") for (const ref of service.inputDecisions) inputDecisions.add(unit.resolve(ref)?.e);
    }
    return inputDecisions;
  };
  const logicOf = (name, from) => {
    if (from.bound.has(name)) return void 0;
    const e = from.unit.byName.get(name);
    if (e?.kind === "decision") return given().has(e) ? void 0 : { logic: e.expression, bound: NONE };
    if (e?.kind === "bkm") return { logic: e.encapsulatedLogic?.body, bound: plus(NONE, e.encapsulatedLogic?.parameters.map((p) => p.name) ?? []) };
    return void 0;
  };
  const fieldOf = (from, name, depth) => {
    const n = from.node;
    if (depth > 8) return void 0;
    const all = (nodes) => {
      const out = [];
      for (const x of nodes) {
        const got = fieldOf(x, name, depth + 1);
        if (!got) return void 0;
        out.push(...got);
      }
      return nodes.length ? out : void 0;
    };
    switch (n.type) {
      case "context": {
        const keyed = n.entries.filter((x) => normalizeName(x.key) === name);
        const entry = keyed.length === 1 ? keyed[0] : void 0;
        return entry ? [at(from, entry.value, n.entries.map((x) => x.key))] : void 0;
      }
      case "for":
        return all([at(from, n.body, n.iterators.map((i) => i.name))]);
      case "filter":
        return all([at(from, n.expr)]);
      case "if":
        return all([at(from, n.then), at(from, n.else)]);
      case "list":
        return all(n.items.map((x) => at(from, x)));
      case "name": {
        const logic = logicOf(n.name, from);
        return logic && from.unit.byName.get(n.name)?.kind === "decision" ? boxed(logic.logic, from.unit, logic.bound, name, depth + 1) : void 0;
      }
      case "call": {
        const logic = n.fn.type === "name" ? logicOf(n.fn.name, from) : void 0;
        return logic && n.fn.type === "name" && from.unit.byName.get(n.fn.name)?.kind === "bkm" ? boxed(logic.logic, from.unit, logic.bound, name, depth + 1) : void 0;
      }
      default:
        return void 0;
    }
  };
  const many = (list2, depth) => list2 ? both(list2.map((x) => of(x, depth + 1))) : NO_DOMAIN;
  const items = (from, depth) => {
    const n = from.node;
    if (depth > 8) return NO_DOMAIN;
    switch (n.type) {
      case "list":
        return both(n.items.map((x) => of(at(from, x), depth + 1)));
      case "path":
        return many(fieldOf(at(from, n.expr), n.name, depth + 1), depth);
      case "filter":
        return items(at(from, n.expr), depth + 1);
      case "for":
        return of(at(from, n.body, n.iterators.map((i) => i.name)), depth + 1);
      default:
        return NO_DOMAIN;
    }
  };
  const of = (from, depth) => {
    const n = from.node;
    if (depth > 8) return NO_DOMAIN;
    switch (n.type) {
      case "num":
        return typeof n.value === "number" ? { min0: n.value >= 0, whole: Number.isInteger(n.value) } : NO_DOMAIN;
      case "if":
        return both([of(at(from, n.then), depth + 1), of(at(from, n.else), depth + 1)]);
      case "binary":
        return n.op === "+" || n.op === "*" ? both([of(at(from, n.left), depth + 1), of(at(from, n.right), depth + 1)]) : NO_DOMAIN;
      case "path":
        return many(fieldOf(at(from, n.expr), n.name, depth + 1), depth);
      case "name": {
        const logic = logicOf(n.name, from);
        return logic && from.unit.byName.get(n.name)?.kind === "decision" ? many(boxed(logic.logic, from.unit, logic.bound, void 0, depth + 1), depth) : NO_DOMAIN;
      }
      case "call": {
        if (n.fn.type !== "name" || n.names) return NO_DOMAIN;
        const fn = n.fn.name;
        if (from.bound.has(fn) || from.unit.byName.has(fn) || from.unit.links.some((l) => l.name === "" && l.unit?.byName.has(fn))) return NO_DOMAIN;
        if (COUNTS.has(n.fn.name)) return { min0: true, whole: true };
        if (n.fn.name === "abs" && n.args.length === 1) return { min0: true, whole: of(at(from, n.args[0]), depth + 1).whole };
        if (KEEPS.has(n.fn.name) && n.args.length) return n.args.length === 1 ? items(at(from, n.args[0]), depth + 1) : both(n.args.map((x) => of(at(from, x), depth + 1)));
        return NO_DOMAIN;
      }
      default:
        return NO_DOMAIN;
    }
  };
  return of({ node: c.node, unit: engine2, bound: plus(NONE, [...local]) }, 0);
}
function sourceOf(engine2, text, parameters) {
  const c = engine2.compile(text, "expression");
  let n = c.node;
  while (n?.type === "path") n = n.expr;
  if (n?.type !== "name") return "computed";
  if (parameters.has(n.name)) return "input";
  const e = engine2.byName.get(n.name);
  if (e) return e.kind === "inputData" ? "input" : "computed";
  let inner = c.node;
  const path = [];
  while (inner?.type === "path") {
    path.unshift(inner.name);
    inner = inner.expr;
  }
  for (const l of engine2.links) {
    const found = l.unit && (l.name === "" ? l.unit.byName.get(n.name) : l.name === n.name && path.length ? l.unit.byName.get(path[0]) : void 0);
    if (found) return found.kind === "inputData" ? "input" : "computed";
  }
  return "computed";
}
var MAX_COMBINATIONS = 6e4;
var MAX_REPORTED = 25;
var SAFE_CALLS = /* @__PURE__ */ new Set(["date", "time", "date and time", "duration", "number", "string"]);
function unknown(reason) {
  return { status: "unknown", summary: "Cannot be checked", reason, gaps: [], overlaps: [] };
}
function isStatic(n) {
  switch (n.type) {
    case "num":
    case "str":
    case "bool":
    case "null":
    case "temporal":
    case "any":
      return true;
    case "neg":
    case "unaryCmp":
      return isStatic(n.expr);
    case "list":
      return n.items.every(isStatic);
    case "range":
      return isStatic(n.low) && isStatic(n.high);
    case "unaryTests":
      return n.tests.every(isStatic);
    case "call":
      return n.fn.type === "name" && SAFE_CALLS.has(n.fn.name) && n.args.every(isStatic);
    case "binary":
      return ["+", "-", "*", "/"].includes(n.op) && isStatic(n.left) && isStatic(n.right);
    default:
      return false;
  }
}
function limits(n, rt, into) {
  const value = (x) => {
    const v = evaluate(x, new Scope({}), rt);
    if (v !== null) into.push(v);
  };
  switch (n.type) {
    case "any":
    case "null":
      return;
    case "unaryTests":
      n.tests.forEach((t) => limits(t, rt, into));
      return;
    case "unaryCmp":
      value(n.expr);
      return;
    case "range":
      value(n.low);
      value(n.high);
      return;
    case "list":
      n.items.forEach((t) => limits(t, rt, into));
      return;
    default:
      value(n);
  }
}
function between(a, b) {
  if (typeof a === "number" && typeof b === "number") return (a + b) / 2;
  if (a instanceof FeelDate && b instanceof FeelDate) {
    const da2 = daysFromCivil(a.year, a.month, a.day);
    const db = daysFromCivil(b.year, b.month, b.day);
    if (db - da2 < 2) return void 0;
    const c = civilFromDays(Math.floor((da2 + db) / 2));
    return new FeelDate(c.year, c.month, c.day);
  }
  return void 0;
}
function beyond(a, step) {
  if (typeof a === "number") return a + step;
  if (a instanceof FeelDate) {
    const c = civilFromDays(daysFromCivil(a.year, a.month, a.day) + step);
    return new FeelDate(c.year, c.month, c.day);
  }
  return void 0;
}
function typeOfPath(engine2, text, parameters) {
  const c = engine2.compile(text, "expression");
  if (!c.node) return void 0;
  const path = [];
  let n = c.node;
  while (n.type === "path") {
    path.unshift(n.name);
    n = n.expr;
  }
  if (n.type !== "name") return void 0;
  let typeRef;
  let unit = engine2;
  if (parameters.has(n.name)) typeRef = parameters.get(n.name);
  else {
    let e = engine2.byName.get(n.name);
    if (!e) {
      for (const l of engine2.links) {
        if (!l.unit) continue;
        const inner = l.name === "" ? l.unit.byName.get(n.name) : l.name === n.name && path.length ? l.unit.byName.get(path[0]) : void 0;
        if (!inner) continue;
        e = inner;
        unit = l.unit;
        if (l.name !== "") path.shift();
        break;
      }
    }
    if (e && (e.kind === "inputData" || e.kind === "decision")) typeRef = e.variable.typeRef;
  }
  let found = unit.lookupType(typeRef);
  if (!found) return path.length ? void 0 : typeRef;
  for (const step of path) {
    for (let guard = 0; guard < 10 && !found.item.components.length && found.item.typeRef; guard++) {
      const next = found.unit.lookupType(found.item.typeRef);
      if (!next) break;
      found = next;
    }
    const field = found.item.components.find((x) => normalizeName(x.name) === step);
    if (!field) return void 0;
    found = { item: field, unit: found.unit };
  }
  return found;
}
function analyzeTable(model, elementId, options = {}) {
  const engine2 = new EngineImpl(model, options);
  const element = engine2.find(elementId);
  let table;
  const parameters = /* @__PURE__ */ new Map();
  if (element?.kind === "decision" && element.expression?.kind === "decisionTable") table = element.expression;
  if (element?.kind === "bkm" && element.encapsulatedLogic?.body?.kind === "decisionTable") {
    table = element.encapsulatedLogic.body;
    element.encapsulatedLogic.parameters.forEach((p) => parameters.set(normalizeName(p.name), p.typeRef));
  }
  if (!table || !element) return unknown("This element has no decision table.");
  if (!table.rules.length) return { status: "problems", summary: "The table has no rules", gaps: [{ description: "The table has no rules, so no input gives a result.", example: {}, cells: table.inputs.map(() => "-") }], overlaps: [] };
  const rt = new Runtime();
  rt.muted++;
  const empty = new Scope({});
  const cells = [];
  for (let r = 0; r < table.rules.length; r++) {
    const row = [];
    for (let c = 0; c < table.inputs.length; c++) {
      const text = table.rules[r].inputEntries[c]?.text ?? "";
      const compiled = engine2.compile(text, "unaryTests");
      if (!compiled.node) return unknown(`Rule ${r + 1}, input column ${c + 1} has a syntax error.`);
      if (!isStatic(compiled.node)) return unknown(`Rule ${r + 1}, input column ${c + 1} ("${text.trim()}") uses other values, so the check cannot know when it matches.`);
      row.push(compiled.node.type === "any" ? void 0 : compiled.node);
    }
    cells.push(row);
  }
  const columns = [];
  const notUsed = [];
  for (let c = 0; c < table.inputs.length; c++) {
    const input = table.inputs[c];
    const title = input.expression.text.trim() || input.label || `Input ${c + 1}`;
    const points = [];
    for (const row of cells) if (row[c]) limits(row[c], rt, points);
    const allowedTexts = [];
    if (input.inputValues?.text.trim()) allowedTexts.push(input.inputValues.text);
    const type = typeOfPath(engine2, input.expression.text, parameters);
    let baseType = typeof type === "string" ? type : void 0;
    if (type && typeof type !== "string") {
      let t = type;
      for (let guard = 0; t && guard < 10; guard++) {
        if (t.item.allowedValues?.text.trim()) allowedTexts.push(t.item.allowedValues.text);
        if (t.item.typeConstraint?.text.trim()) allowedTexts.push(t.item.typeConstraint.text);
        baseType = t.item.typeRef;
        t = t.unit.lookupType(t.item.typeRef);
      }
    }
    const allowed2 = [];
    const allowedPoints = [];
    for (const text of allowedTexts) {
      const compiled = engine2.compile(text, "unaryTests");
      if (compiled.node && isStatic(compiled.node)) {
        allowed2.push(compiled.node);
        limits(compiled.node, rt, allowedPoints);
      } else if (!notUsed.length) {
        notUsed.push(`The allowed values of input column ${c + 1} ("${title}") are "${text.trim().replace(/\s+/g, " ")}". ${compiled.node ? "They use other values" : "They have a syntax error"}, so the check cannot tell if a gap or an overlap is inside the allowed values.`);
      }
    }
    const domain = domainOf(engine2, input.expression.text, parameters.keys());
    const numbers2 = points.length > 0 && points.every((p) => typeof p === "number");
    const min0 = domain.min0 && numbers2;
    const whole = domain.whole && numbers2;
    const all = [...points, ...allowedPoints, ...min0 ? [0] : []];
    const kinds = new Set(all.map((p) => typeOf(p)));
    if (kinds.size > 1) return unknown(`Input column ${c + 1} ("${title}") mixes values of different types (${[...kinds].join(", ")}).`);
    const kind = kinds.size ? [...kinds][0] : baseType === "boolean" ? "boolean" : void 0;
    let samples = [];
    const hollow = /* @__PURE__ */ new Set();
    let columnKind = "any";
    const distinct2 = [];
    for (const p of all) if (!distinct2.some((d) => feelEquals(d, p) === true)) distinct2.push(p);
    if (kind === void 0) {
      if (cells.some((row) => row[c]))
        return unknown(`Input column ${c + 1} ("${title}") has a test with no fixed value to compare with (for example null). The check cannot make test values for it.`);
      samples = [{ value: null, slot: 0, label: "any value" }];
    } else if (kind === "boolean") {
      columnKind = "set";
      samples = [true, false].map((value, slot) => ({ value, slot, label: String(value) }));
    } else if (kind === "string") {
      const ordered = (n) => n.type === "range" || n.type === "unaryCmp" && n.op !== "=" && n.op !== "!=" || n.type === "unaryTests" && n.tests.some(ordered) || n.type === "list" && n.items.some(ordered);
      if (cells.some((row) => row[c] && ordered(row[c])) || allowed2.some(ordered))
        return unknown(`Input column ${c + 1} ("${title}") compares text with <, > or a range. The check works with text only as separate values.`);
      columnKind = "set";
      samples = distinct2.map((value, slot) => ({ value, slot, label: formatValue(value) }));
      const plainList = (n) => n.type === "str" || n.type === "list" && n.items.every(plainList) || n.type === "unaryTests" && !n.negate && n.tests.every(plainList);
      if (!allowed2.length || !allowed2.some(plainList)) {
        let other = "(other)";
        while (distinct2.includes(other)) other += "*";
        samples.push({ value: other, slot: samples.length, label: "any other value" });
      }
    } else if (kind === "number" || kind === "date") {
      if (kind === "number" && distinct2.some((p) => typeof p !== "number"))
        return unknown(`Input column ${c + 1} ("${title}") uses a number with more than 15 digits. The check cannot make test values around it.`);
      if (kind === "number" && distinct2.some((p) => typeof p === "number" && (p + 1 === p || p - 1 === p)))
        return unknown(`Input column ${c + 1} ("${title}") uses a very large number. The check cannot make test values around it.`);
      columnKind = "ordered";
      distinct2.sort((a, b) => feelCompare(a, b) ?? 0);
      const up = (p) => whole && typeof p === "number" ? Math.floor(p) + 1 : beyond(p, 1);
      const down = (p) => whole && typeof p === "number" ? Math.ceil(p) - 1 : beyond(p, -1);
      const inside = (p, q) => {
        if (!(whole && typeof p === "number" && typeof q === "number")) return between(p, q);
        const mid = Math.max(Math.floor((p + q) / 2), Math.floor(p) + 1);
        return mid < q ? mid : void 0;
      };
      const below = down(distinct2[0]);
      if (below !== void 0) samples.push({ value: below, slot: 0, label: `< ${formatValue(distinct2[0])}` });
      distinct2.forEach((p, k) => {
        if (whole && typeof p === "number" && !Number.isInteger(p)) hollow.add(2 * k + 1);
        else samples.push({ value: p, slot: 2 * k + 1, label: formatValue(p) });
        const next2 = k + 1 < distinct2.length ? inside(p, distinct2[k + 1]) : up(p);
        if (next2 !== void 0)
          samples.push({ value: next2, slot: 2 * k + 2, label: k + 1 < distinct2.length ? `(${formatValue(p)}..${formatValue(distinct2[k + 1])})` : `> ${formatValue(p)}` });
        else if (whole) hollow.add(2 * k + 2);
      });
      if (min0) samples = samples.filter((s) => typeof s.value === "number" && s.value >= 0);
    } else {
      return unknown(`Input column ${c + 1} ("${title}") uses values of type ${kind}. The check works with numbers, dates, text and true or false.`);
    }
    if (allowed2.length) samples = samples.filter((s) => allowed2.every((a) => evaluateTests(a, s.value, empty, rt) === true));
    if (!samples.length) return unknown(`Input column ${c + 1} ("${title}") has no value that its type allows.`);
    columns.push({ title, kind: columnKind, samples, points: distinct2, hollow, source: sourceOf(engine2, input.expression.text, parameters), min0: min0 && columnKind === "ordered" });
  }
  let total = 1;
  for (const col of columns) total *= col.samples.length;
  if (total > MAX_COMBINATIONS) return unknown(`The table has too many combinations of input regions to check (${total}).`);
  const hit = cells.map(
    (row) => row.map((cell, c) => columns[c].samples.map((s) => cell ? evaluateTests(cell, s.value, empty, rt) === true : true))
  );
  const gapBoxes = [];
  const overlapBoxes = /* @__PURE__ */ new Map();
  const index = columns.map(() => 0);
  for (let n = 0; n < total; n++) {
    const matched = [];
    for (let r = 0; r < cells.length; r++) {
      let ok = true;
      for (let c = 0; c < columns.length && ok; c++) ok = hit[r][c][index[c]];
      if (ok) matched.push(r);
    }
    if (matched.length !== 1) {
      const box = { sets: index.map((i) => /* @__PURE__ */ new Set([i])), first: [...index] };
      if (matched.length === 0) gapBoxes.push(box);
      else {
        const key = matched.join(",");
        if (!overlapBoxes.has(key)) overlapBoxes.set(key, { rules: matched, boxes: [] });
        overlapBoxes.get(key).boxes.push(box);
      }
    }
    for (let c = columns.length - 1; c >= 0; c--) {
      if (++index[c] < columns[c].samples.length) break;
      index[c] = 0;
    }
  }
  const next = (col, slot) => {
    let n = slot + 1;
    while (col.hollow.has(n)) n++;
    return n;
  };
  const lowSlot = (col) => col.min0 && col.samples.length ? col.samples[0].slot : 0;
  const merge = (boxes) => {
    let list2 = boxes;
    for (let c = 0; c < columns.length; c++) {
      const groups = /* @__PURE__ */ new Map();
      for (const b of list2) {
        const key = b.sets.map((s, i) => i === c ? "" : [...s].sort((x, y) => x - y).join(".")).join("|");
        const g = groups.get(key);
        if (g) b.sets[c].forEach((x) => g.sets[c].add(x));
        else groups.set(key, b);
      }
      list2 = [...groups.values()];
    }
    return list2;
  };
  const describeColumn = (col, set) => {
    if (set.size === col.samples.length) return void 0;
    const picked = [...set].sort((a, b) => a - b).map((i) => col.samples[i]);
    if (col.kind !== "ordered") return `${col.title} = ${picked.map((s) => s.label).join(" or ")}`;
    const runs = [];
    for (const s of picked) {
      const last = runs[runs.length - 1];
      if (last && next(col, last[last.length - 1].slot) === s.slot) last.push(s);
      else runs.push([s]);
    }
    const lastSlot = 2 * col.points.length;
    const point = (k) => formatValue(col.points[k]);
    const text = runs.map((run) => {
      const a = run[0].slot;
      const b = run[run.length - 1].slot;
      if (a === b && a % 2) return `= ${point((a - 1) / 2)}`;
      const noLow = a <= lowSlot(col);
      const noHigh = b === lastSlot;
      const low = a % 2 ? { op: ">=", open: "[", k: (a - 1) / 2 } : { op: ">", open: "(", k: a / 2 - 1 };
      const high = b % 2 ? { op: "<=", close: "]", k: (b - 1) / 2 } : { op: "<", close: ")", k: b / 2 };
      if (noLow && noHigh) return "any value";
      if (noLow) return `${high.op} ${point(high.k)}`;
      if (noHigh) return `${low.op} ${point(low.k)}`;
      return `in ${low.open}${point(low.k)}..${point(high.k)}${high.close}`;
    });
    return `${col.title} ${text.join(" or ")}`;
  };
  const cellOf = (col, set) => {
    if (set.size === col.samples.length) return "-";
    const picked = [...set].sort((a, b) => a - b).map((i) => col.samples[i]);
    if (col.kind !== "ordered") {
      const named = picked.filter((s) => s.label !== "any other value").map((s) => s.label);
      if (named.length === picked.length) return named.join(", ");
      const others = col.samples.filter((s) => s.label !== "any other value" && !picked.includes(s)).map((s) => s.label);
      return others.length ? `not(${others.join(", ")})` : "-";
    }
    const runs = [];
    for (const s of picked) {
      const last = runs[runs.length - 1];
      if (last && next(col, last[last.length - 1].slot) === s.slot) last.push(s);
      else runs.push([s]);
    }
    const lastSlot = 2 * col.points.length;
    const point = (k) => formatValue(col.points[k]);
    return runs.map((run) => {
      const a = run[0].slot;
      const b = run[run.length - 1].slot;
      if (a === b && a % 2) return point((a - 1) / 2);
      const low = a % 2 ? { op: ">=", open: "[", k: (a - 1) / 2 } : { op: ">", open: "(", k: a / 2 - 1 };
      const high = b % 2 ? { op: "<=", close: "]", k: (b - 1) / 2 } : { op: "<", close: ")", k: b / 2 };
      if (a <= lowSlot(col) && b === lastSlot) return "-";
      if (a <= lowSlot(col)) return `${high.op} ${point(high.k)}`;
      if (b === lastSlot) return `${low.op} ${point(low.k)}`;
      return `${low.open}${point(low.k)}..${point(high.k)}${high.close}`;
    }).join(", ");
  };
  const cellsOf = (box) => columns.map((col, c) => cellOf(col, box.sets[c]));
  const describe3 = (box) => {
    const parts2 = columns.map((col, c) => describeColumn(col, box.sets[c])).filter((p) => !!p);
    return parts2.length ? parts2.join(" and ") : "any input";
  };
  const example = (box) => {
    const out = {};
    columns.forEach((col, c) => {
      let s = col.samples[box.first[c]];
      if (col.min0) s = [...box.sets[c]].sort((x, y) => x - y).map((i) => col.samples[i]).find((x) => typeof x.value === "number" && x.value > 0) ?? s;
      if (col.kind !== "any" && s.label !== "any other value") out[col.title] = toJson(s.value);
    });
    return out;
  };
  const hasDefault = table.outputs.some((o) => o.defaultOutputEntry?.text.trim());
  const collects = table.hitPolicy === "RULE ORDER" || table.hitPolicy === "OUTPUT ORDER" || table.hitPolicy === "COLLECT" && !table.aggregation;
  const counts = table.hitPolicy === "COLLECT" && table.aggregation === "COUNT";
  const emptyGives = collects ? "an empty list" : counts ? "0" : "";
  const noMatch = hasDefault ? [] : merge(gapBoxes);
  const gaps = emptyGives ? [] : noMatch.map((b) => ({ description: `No rule matches when ${describe3(b)}.`, example: example(b), cells: cellsOf(b) }));
  const emptyResults = emptyGives ? noMatch.map((b) => ({ description: `No rule matches when ${describe3(b)}. The table gives ${emptyGives}.`, example: example(b), cells: cellsOf(b) })) : [];
  const outputsOf = (r) => table.rules[r].outputEntries.map((o) => o.text.trim()).join("");
  const overlaps = [];
  const policy = table.hitPolicy;
  if (policy === "UNIQUE" || policy === "ANY") {
    for (const group of overlapBoxes.values()) {
      const conflict = new Set(group.rules.map(outputsOf)).size > 1;
      if (policy === "ANY" && !conflict) continue;
      for (const b of merge(group.boxes)) {
        const rules = group.rules.map((r) => r + 1);
        const names = rules.length === 2 ? `Rules ${rules[0]} and ${rules[1]} both match` : `Rules ${rules.slice(0, -1).join(", ")} and ${rules[rules.length - 1]} all match`;
        overlaps.push({ rules: group.rules, conflict, description: `${names} when ${describe3(b)}${conflict ? ", and they give different outputs" : ""}.`, example: example(b), cells: cellsOf(b) });
      }
    }
  }
  const allowed = policy === "UNIQUE" ? 0 : [...overlapBoxes.values()].filter((g) => policy !== "ANY" || new Set(g.rules.map(outputsOf)).size === 1).length;
  const how = {
    ANY: "the rules that match together give the same output",
    FIRST: "the first rule that matches gives the result",
    PRIORITY: "the output that comes first in the list of output values gives the result",
    COLLECT: "the outputs of all rules that match are collected",
    "RULE ORDER": "the outputs of all rules that match come in the order of the rules",
    "OUTPUT ORDER": "the outputs of all rules that match come in the order of the output values"
  };
  const decides = how[policy] ?? "the hit policy says what the result is";
  const allowedPart = !allowed ? {} : notUsed.length ? { note: `More than one rule can match the same input values. Hit policy ${policy} allows that: ${decides}. ${notUsed[0].replace(/, so the check cannot tell.*$/, "")}, so the check does not know if such input values are allowed.` } : { allowedOverlaps: allowed, note: `For some input values more than one rule matches. Hit policy ${policy} allows that: ${decides}.` };
  const emptyPart = emptyResults.length && !notUsed.length ? { emptyResults: emptyResults.slice(0, MAX_REPORTED), emptyNote: `For some input values no rule matches. Hit policy ${policy}${counts ? " with COUNT" : ""} then gives ${emptyGives}, which is a result. Add a rule only when such input values need an output.` } : {};
  const computed = columns.filter((c) => c.kind !== "any" && c.source === "computed").map((c) => c.title);
  const examplePart = computed.length ? {
    computedColumns: computed,
    exampleNote: `Each example gives one value for each column of the table. ${computed.length === 1 ? "This column is" : "These columns are"} computed from other values, not read from input data: ${computed.map((t) => `"${t}"`).join(", ")}. A value of a computed column is not an input of the model: to test an example, find input values that give it. The check looks at the table only, so it does not know if every such combination can happen.`
  } : {};
  if (!gaps.length && !overlaps.length) {
    const remarks = "emptyResults" in emptyPart;
    const first = remarks ? "No gaps that matter" : "No gaps";
    return { status: "complete", summary: allowed ? `${first}. Overlaps are allowed` : first === "No gaps" ? "No gaps or overlaps" : first, ...allowedPart, ...emptyPart, ...remarks ? examplePart : {}, gaps: [], overlaps: [] };
  }
  if (notUsed.length) return unknown(notUsed[0]);
  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const summary = [gaps.length ? count(gaps.length, "gap") : "", overlaps.length ? count(overlaps.length, "overlap") : ""].filter(Boolean).join(", ");
  return { status: "problems", summary, ...allowedPart, ...emptyPart, ...examplePart, gaps: gaps.slice(0, MAX_REPORTED), overlaps: overlaps.slice(0, MAX_REPORTED) };
}

// ../engine/src/index.ts
var ENGINE_VERSION = "1.16.0";

// ../wizard/src/image-files.ts
import { readFileSync, realpathSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";

// ../wizard/src/images.ts
var IMAGE_TYPES = {
  png: "image/png",
  svg: "image/svg+xml",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif"
};
var MAX_IMAGE_BYTES = 512 * 1024;
var MAX_IMAGES_BYTES = 2 * 1024 * 1024;
var extensionOf = (name) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
var isImageFile = (name) => typeof name === "string" && Object.prototype.hasOwnProperty.call(IMAGE_TYPES, extensionOf(name.trim()));
var imageTypeOf = (name) => IMAGE_TYPES[extensionOf(name)] ?? null;
function imageNameProblem(name) {
  const n = name.trim();
  if (!isImageFile(n)) return `"${name}" is not a picture file. Use a .png, .svg, .jpg, .webp or .gif file next to the sidecar.`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(n) || n.startsWith("/") || n.startsWith("\\") || n.includes("\\")) return `"${name}" must be a file next to the sidecar, for example logo.svg or images/logo.svg: no drive, no address and no "\\".`;
  if (n.split("/").some((part) => part === ".." || part === "." || part === "")) return `"${name}" must be a file next to the sidecar or in a folder below it: no "..", "." or "//".`;
  return null;
}
var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function logoOf(look) {
  if (!isObj(look)) return null;
  const logo = look.logo;
  if (typeof logo === "string" && logo.trim()) return { file: logo.trim(), alt: "" };
  if (isObj(logo) && typeof logo.file === "string" && logo.file.trim()) return { file: logo.file.trim(), alt: typeof logo.alt === "string" ? logo.alt : "" };
  return null;
}
function imagesOf(sidecar) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (path, file) => {
    if (!isImageFile(file)) return;
    const name = file.trim();
    if (seen.has(name)) return;
    seen.add(name);
    out.push({ path, file: name });
  };
  if (!isObj(sidecar)) return out;
  const logo = logoOf(sidecar.look);
  if (logo) add(isObj(sidecar.look) && isObj(sidecar.look.logo) ? "look.logo.file" : "look.logo", logo.file);
  const blocks = (list2, path) => {
    if (Array.isArray(list2)) list2.forEach((b, i) => isObj(b) && add(`${path}.blocks[${i}].picture`, b.picture));
  };
  const choices = (map, path) => {
    if (isObj(map)) {
      for (const [id, c] of Object.entries(map)) if (isObj(c)) add(`${path}.${id}.icon`, c.icon);
    }
  };
  if (Array.isArray(sidecar.steps)) {
    sidecar.steps.forEach((step, i) => {
      if (!isObj(step)) return;
      blocks(step.blocks, `steps[${i}]`);
      if (isObj(step.fields)) {
        for (const [key, f] of Object.entries(step.fields)) if (isObj(f)) choices(f.choices, `steps[${i}].fields.${key}.choices`);
      }
    });
  }
  if (isObj(sidecar.questions)) {
    for (const [key, q] of Object.entries(sidecar.questions)) {
      if (!isObj(q)) continue;
      blocks(q.blocks, `questions.${key}`);
      choices(q.choices, `questions.${key}.choices`);
      choices(q.extraChoices, `questions.${key}.extraChoices`);
    }
  }
  return out;
}
var DATA_URL = /^data:image\/(png|svg\+xml|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
var isImageDataUrl = (url) => typeof url === "string" && DATA_URL.test(url);
function sniffImage(bytes, name) {
  const type = imageTypeOf(name);
  const starts2 = (...b) => b.every((v, i) => bytes[i] === v);
  switch (type) {
    case "image/png":
      return starts2(137, 80, 78, 71, 13, 10, 26, 10) ? type : null;
    case "image/jpeg":
      return starts2(255, 216, 255) ? type : null;
    case "image/gif":
      return starts2(71, 73, 70, 56) ? type : null;
    case "image/webp":
      return starts2(82, 73, 70, 70) && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80 ? type : null;
    case "image/svg+xml": {
      const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 4096)).replace(/^﻿/, "");
      return /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head) ? type : null;
    }
    default:
      return null;
  }
}

// ../wizard/src/image-files.ts
var kb = (bytes) => `${Math.ceil(bytes / 1024)} KB`;
var KIND = { "image/png": "PNG", "image/svg+xml": "SVG", "image/jpeg": "JPEG", "image/webp": "WebP", "image/gif": "GIF" };
function readWizardImages(sidecar, options = {}) {
  return readImageFiles(imagesOf(sidecar), options);
}
function readImageFiles(refs, options = {}) {
  const images = {};
  const problems = [];
  const read = [];
  const error = (path, message) => problems.push({ severity: "error", path, message });
  let total = 0;
  let realFolder = null;
  if (options.folder) {
    try {
      realFolder = realpathSync(options.folder);
    } catch {
      realFolder = null;
    }
  }
  for (const ref of refs) {
    if (imageNameProblem(ref.file)) continue;
    const type = imageTypeOf(ref.file);
    let bytes = null;
    const given = options.given && Object.prototype.hasOwnProperty.call(options.given, ref.file) ? options.given[ref.file] : void 0;
    if (typeof given === "string") {
      if (!isImageDataUrl(given) || !given.startsWith(`data:${type};`)) {
        error(ref.path, `The picture "${ref.file}" that was given is not a data address with the type ${type}.`);
        continue;
      }
      bytes = Buffer.from(given.slice(given.indexOf(",") + 1), "base64");
    } else if (given instanceof Uint8Array) bytes = given;
    else if (given !== void 0) {
      error(ref.path, `The picture "${ref.file}" that was given must be bytes (Uint8Array) or a data address (text).`);
      continue;
    } else {
      if (!options.folder || !realFolder) {
        error(ref.path, `The picture "${ref.file}" cannot be read: give the path of the sidecar file, so that the build can find the files next to it.`);
        continue;
      }
      const full = resolve(options.folder, ref.file);
      let real;
      try {
        real = realpathSync(full);
      } catch {
        error(ref.path, `The picture file "${ref.file}" does not exist next to the sidecar.`);
        continue;
      }
      if (!real.startsWith(realFolder + sep)) {
        error(ref.path, `The picture file "${ref.file}" is a link to a place outside the folder of the sidecar. Copy the file into the folder.`);
        continue;
      }
      try {
        const info = statSync(real);
        if (!info.isFile()) {
          error(ref.path, `"${ref.file}" is not a file next to the sidecar (it is a folder or another kind of entry).`);
          continue;
        }
        if (info.size > MAX_IMAGE_BYTES) {
          error(ref.path, `The picture file "${ref.file}" is ${kb(info.size)}. A picture can be ${kb(MAX_IMAGE_BYTES)} at most: make it smaller.`);
          continue;
        }
        bytes = readFileSync(real);
      } catch (e) {
        error(ref.path, `The picture file "${ref.file}" cannot be read (${e.code ?? String(e)}).`);
        continue;
      }
      read.push(real);
    }
    if (bytes.byteLength > MAX_IMAGE_BYTES) {
      error(ref.path, `The picture "${ref.file}" is ${kb(bytes.byteLength)}. A picture can be ${kb(MAX_IMAGE_BYTES)} at most: make it smaller.`);
      continue;
    }
    if (!sniffImage(bytes, ref.file)) {
      error(ref.path, `The content of "${ref.file}" is not ${KIND[type]}: it does not fit the extension. Save the file again as ${KIND[type]}, or give it the right extension.`);
      continue;
    }
    total += bytes.byteLength;
    if (total > MAX_IMAGES_BYTES) {
      error(ref.path, `The pictures of this wizard are more than ${kb(MAX_IMAGES_BYTES)} together. Make them smaller, or use fewer pictures.`);
      break;
    }
    images[ref.file] = `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  }
  return { images, problems, read };
}

// ../wizard/src/sidecar.ts
var import_yaml = __toESM(require_dist(), 1);

// ../wizard/src/imports.ts
var SIMPLE3 = /* @__PURE__ */ new Set(["number", "string", "boolean", "date", "time", "date and time", "dateTime", "days and time duration", "years and months duration", "dayTimeDuration", "yearMonthDuration", "Any"]);
var has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function importsByNamespace(engine2, imports) {
  const out = {};
  for (const item of imports ?? []) {
    let model;
    if (typeof item === "string") {
      try {
        model = engine2.parseDmn(item).model;
      } catch {
        model = void 0;
      }
    } else model = item;
    if (model && typeof model.namespace === "string" && model.namespace && !has(out, model.namespace)) out[model.namespace] = model;
  }
  return out;
}
function importedTypes(model, byNamespace) {
  const out = /* @__PURE__ */ new Map();
  const visit = (from, prefix, seen) => {
    for (const imp of from.imports ?? []) {
      const ns = imp.namespace ?? "";
      if (!ns || seen.includes(ns) || !has(byNamespace, ns)) continue;
      const owner = byNamespace[ns];
      const name = [prefix, (imp.name ?? "").trim()].filter(Boolean).join(".");
      const own2 = new Set((owner.itemDefinitions ?? []).map((d) => d.name));
      const nested = /* @__PURE__ */ new Set();
      visit(owner, name, [...seen, ns]);
      for (const key of out.keys()) if (name && key.startsWith(name + ".")) nested.add(key.slice(name.length + 1));
      const ref = (typeRef) => typeRef && name && !SIMPLE3.has(typeRef) && (own2.has(typeRef) || nested.has(typeRef)) ? `${name}.${typeRef}` : typeRef;
      const copy = (d, top) => ({ ...d, name: top && name ? `${name}.${d.name}` : d.name, typeRef: ref(d.typeRef), components: (d.components ?? []).map((c) => copy(c, false)) });
      for (const d of owner.itemDefinitions ?? []) {
        const q = copy(d, true);
        if (!out.has(q.name)) out.set(q.name, q);
      }
    }
  };
  visit(model, "", [model.namespace ?? ""]);
  return [...out.values()];
}
function engineWithImports(engine2, imports) {
  if (!imports || !imports.length) return engine2;
  const byNamespace = importsByNamespace(engine2, imports);
  if (!Object.keys(byNamespace).length) return engine2;
  const version = engine2.ENGINE_VERSION;
  return {
    parseDmn: (xml) => engine2.parseDmn(xml),
    formatValue: (value) => engine2.formatValue(value),
    createEngine: (model, options) => engine2.createEngine(model, { ...options ?? {}, imports: byNamespace }),
    validateModel: (model, options) => engine2.validateModel(model, { ...options ?? {}, imports: byNamespace }),
    importedTypes: (model) => importedTypes(model, byNamespace),
    importedModel: (namespace) => has(byNamespace, namespace) ? byNamespace[namespace] : void 0,
    ...engine2.evaluateFeel ? { evaluateFeel: engine2.evaluateFeel.bind(engine2) } : {},
    ...engine2.unknownNamesInFeel ? { unknownNamesInFeel: engine2.unknownNamesInFeel.bind(engine2) } : {},
    // the version of the engine goes into the Submit message
    ...typeof version === "string" ? { ENGINE_VERSION: version } : {}
  };
}

// ../wizard/src/words/da.ts
var da = {
  confirm: "Bekr\xE6ft",
  next: "N\xE6ste",
  showResult: "Vis resultat",
  back: "Tilbage",
  restart: "Start forfra",
  step: "Trin",
  of: "af",
  result: "Resultat",
  proposed: "Foresl\xE5et",
  proposedNote: "Dette resultat er et forslag. Det er ikke kontrolleret, og det er ikke en godkendelse.",
  selectHint: "V\xE6lg alle, der passer, eller v\xE6lg et af de andre svar.",
  or: "Eller",
  kept: "Beholdt fra f\xF8r",
  route: "Din rute",
  now: "Nu",
  notNeeded: "Ikke n\xF8dvendig",
  answerCount: "{count} svar",
  oneAnswer: "1 svar",
  moreCanFollow: "Flere kan f\xF8lge",
  answersSoFar: "{count} svar indtil nu",
  oneAnswerSoFar: "1 svar indtil nu",
  firstQuestion: "F\xF8rste sp\xF8rgsm\xE5l",
  questionsLeft: "Cirka {count} sp\xF8rgsm\xE5l tilbage",
  lastQuestion: "Sandsynligvis det sidste sp\xF8rgsm\xE5l",
  change: "Ret",
  changeAnswer: "Ret dette svar",
  answers: "Dine svar",
  noAnswers: "Ingen svar endnu.",
  design: "Design",
  check: "Kontrol",
  checks: "Kontroller",
  noChecks: "Ingen kontroller endnu.",
  openItems: "\xC5bne punkter",
  reasons: "Derfor dette resultat",
  nextStep: "Det g\xF8r du nu",
  designs: "Designs",
  preferredDesign: "Foretrukket design",
  noPreferred: "Intet foretrukket design.",
  notAnApproval: "En pr\xE6ference er ikke en godkendelse.",
  lenses: "Sammenlign designene p\xE5",
  evidence: "Dokumentation, du skal have med",
  recovery: "Hvis det g\xE5r galt",
  consider: "Punkter at overveje",
  example: "Eksempel",
  record: "Opsummering",
  copy: "Kopi\xE9r opsummering",
  copied: "Kopieret.",
  copyManual: "Kopiering er blokeret her. Teksten nedenfor er markeret: tryk Ctrl+C (eller Cmd+C) for at kopiere den.",
  copyConfluence: "Kopi\xE9r til Confluence",
  copiedConfluence: "Kopieret som en tabel. Inds\xE6t den p\xE5 en Confluence-side.",
  download: "Hent Markdown",
  downloadBlocked: "Hvis hentningen ikke starter, s\xE5 kopi\xE9r teksten nedenfor.",
  print: "Udskriv",
  printBlocked: "Udskrift er ikke mulig i denne indlejrede visning. \xC5bn filen i sin egen fane for at udskrive.",
  submit: "Send",
  submitting: "Sender\u2026",
  submitted: "Sendt",
  submittedNote: "Sendt. Siden har gemt resultatet.",
  submitFailed: "Resultatet blev ikke gemt.",
  submitNoAnswer: "Siden svarede ikke, s\xE5 resultatet er m\xE5ske ikke gemt. Pr\xF8v igen.",
  submitNoParent: "Send virker kun, n\xE5r denne guide k\xF8rer inde i en anden side.",
  recordText: "Opsummeringens tekst",
  close: "Luk",
  help: "Hj\xE6lp",
  glossary: "Ordliste",
  copyAddress: "Kopi\xE9r adresse",
  copyAddressManual: "Adressen er markeret: tryk Ctrl+C (eller Cmd+C) for at kopiere den.",
  rejected: "Dette svar kan ikke bruges.",
  modelProblem: "Guiden kan ikke forts\xE6tte",
  unanswered: "Ikke besvaret",
  uncertain: "Usikker",
  inputs: "Dine oplysninger",
  notGiven: "ikke oplyst",
  problems: "Problemer",
  add: "Tilf\xF8j",
  remove: "Fjern",
  yes: "Ja",
  no: "Nej",
  choose: "V\xE6lg",
  rule: "Regel",
  noRule: "Ingen regel passede.",
  noResult: "Intet resultat endnu",
  noResultMessage: "Modellen gav ingen v\xE6rdi. Se p\xE5 oplysningerne og problemerne nedenfor.",
  fixFirst: "Se f\xF8rst p\xE5 de markerede felter.",
  optional: "valgfri",
  item: "Element",
  start: "Start",
  useExample: "Brug eksempelv\xE6rdier",
  exampleFilled: "Eksempelv\xE6rdier er udfyldt. Ret, hvad du vil.",
  youNeed: "Det skal du bruge",
  youGet: "Det f\xE5r du",
  soFar: "Dine svar indtil nu",
  nothingEntered: "Intet udfyldt endnu",
  noItems: "Ingen {items} endnu",
  addItem: "Tilf\xF8j {item}",
  edit: "Rediger",
  done: "F\xE6rdig",
  duplicate: "Duplik\xE9r",
  moveUp: "Flyt op",
  moveDown: "Flyt ned",
  required: "Udfyld dette felt.",
  hasProblem: "Se p\xE5 dette",
  details: "Detaljer",
  rows: "r\xE6kker",
  row: "r\xE6kke",
  values: "v\xE6rdier",
  value: "v\xE6rdi",
  showAll: "Vis alle {count} r\xE6kker",
  showFewer: "Vis f\xE6rre",
  recordActions: "Opsummering",
  anyHint: "Skriv et tal eller en tekst.",
  search: "S\xF8g",
  noMatch: "Intet passer.",
  shownOf: "{count} af {total}",
  dragToMove: "Tr\xE6k for at flytte",
  and: "og",
  more: "{count} flere",
  oneStep: "\xE9t trin",
  steps: "{count} trin",
  introNoInput: 'Dette giver et forslag til svar for "{answer}". Det kr\xE6ver ingen oplysninger.',
  introQuestion: "Besvar {steps}, og f\xE5 et forslag til svar med begrundelsen for det.",
  introAnswer: 'Besvar {steps}, og f\xE5 et forslag til svar for "{answer}" med begrundelsen for det.',
  notNamed: "ikke {name}",
  hintFromTo: "Fra {min} til {max}",
  hintMoreLess: "Mere end {min}, mindre end {max}",
  hintMoreTo: "Mere end {min} og op til {max}",
  hintFromLess: "Fra {min}, mindre end {max}",
  hintOrMore: "{value} eller mere",
  hintMoreThan: "Mere end {value}",
  hintOrLess: "{value} eller mindre",
  hintLessThan: "Mindre end {value}",
  whyTitle: "Hvorfor vi sp\xF8rger",
  sourceLabel: "Kilde",
  helpDisclosure: "Mere hj\xE6lp",
  conditionsTitle: "F\xF8r du svarer",
  answerEmpty: "Skriv dit svar f\xF8rst.",
  answerNotNumber: "Skriv et tal.",
  answerNotDate: "Skriv en hel dato.",
  answerAtLeast: "Svaret skal v\xE6re {value} eller mere.",
  answerAtMost: "Svaret skal v\xE6re {value} eller mindre.",
  dateAtLeast: "Datoen skal v\xE6re {value} eller senere.",
  dateAtMost: "Datoen skal v\xE6re {value} eller tidligere.",
  answerTooLong: "Svaret er for langt. Brug h\xF8jst {count} tegn.",
  hintOrLater: "{value} eller senere",
  hintOrEarlier: "{value} eller tidligere",
  hubAdded: "Tilf\xF8jet indtil nu",
  hubAdd: "Tilf\xF8j en mere",
  hubAddFirst: "Tilf\xF8j den f\xF8rste",
  hubOneAnswer: "1 svar",
  hubAnswers: "{count} svar",
  hubChecks: "{met} af {total} kontroller opfyldt",
  removesOne: "Denne \xE6ndring fjerner det senere svar.",
  removesMany: "Denne \xE6ndring fjerner de {count} senere svar.",
  removesItems: "Den fjerner ogs\xE5 {items}.",
  removeGoOn: "\xC6ndr og fjern",
  removeKeep: "Behold mine svar",
  allSteps: "Alle trin",
  stepDone: "F\xE6rdig",
  stepUpNext: "N\xE6ste",
  stepNotStarted: "Ikke startet",
  fillIn: "Udfyld",
  overviewLead: "Udfyld trinene i vilk\xE5rlig r\xE6kkef\xF8lge. {done} af {count} f\xE6rdige.",
  oneStepToGo: "\xC9t trin tilbage. Knappen virker, n\xE5r hvert trin er f\xE6rdigt.",
  stepsToGo: "{count} trin tilbage. Knappen virker, n\xE5r hvert trin er f\xE6rdigt.",
  allStepsDone: "Alle trin er f\xE6rdige.",
  partLater: "Senere",
  partLaterNote: "Senere. Ruten afg\xF8r, om denne del er n\xF8dvendig.",
  partNotNeeded: "Ikke n\xF8dvendig: ruten havde ikke brug for denne del.",
  showLess: "Vis f\xE6rre"
};

// ../wizard/src/words/de.ts
var de = {
  confirm: "Best\xE4tigen",
  next: "Weiter",
  showResult: "Ergebnis anzeigen",
  back: "Zur\xFCck",
  restart: "Neu beginnen",
  step: "Schritt",
  of: "von",
  result: "Ergebnis",
  proposed: "Vorschlag",
  proposedNote: "Dieses Ergebnis ist ein Vorschlag. Es ist nicht gepr\xFCft, und es ist keine Genehmigung.",
  selectHint: "W\xE4hlen Sie alles, was zutrifft, oder w\xE4hlen Sie eine der anderen Antworten.",
  or: "Oder",
  kept: "Von vorher \xFCbernommen",
  route: "Ihr Weg",
  now: "Jetzt",
  notNeeded: "Nicht n\xF6tig",
  answerCount: "{count} Antworten",
  oneAnswer: "1 Antwort",
  moreCanFollow: "Weitere k\xF6nnen folgen",
  answersSoFar: "{count} Antworten bisher",
  oneAnswerSoFar: "1 Antwort bisher",
  firstQuestion: "Erste Frage",
  questionsLeft: "Etwa {count} Fragen \xFCbrig",
  lastQuestion: "Wahrscheinlich die letzte Frage",
  change: "\xC4ndern",
  changeAnswer: "Diese Antwort \xE4ndern",
  answers: "Ihre Antworten",
  noAnswers: "Noch keine Antworten.",
  design: "Entwurf",
  check: "Pr\xFCfung",
  checks: "Pr\xFCfungen",
  noChecks: "Noch keine Pr\xFCfungen.",
  openItems: "Offene Punkte",
  reasons: "Darum dieses Ergebnis",
  nextStep: "Das tun Sie jetzt",
  designs: "Entw\xFCrfe",
  preferredDesign: "Bevorzugter Entwurf",
  noPreferred: "Kein bevorzugter Entwurf.",
  notAnApproval: "Eine Pr\xE4ferenz ist keine Genehmigung.",
  lenses: "Vergleichen Sie die Entw\xFCrfe nach",
  evidence: "Nachweise, die Sie mitbringen",
  recovery: "Wenn etwas schiefgeht",
  consider: "Punkte zum Bedenken",
  example: "Beispiel",
  record: "Protokoll",
  copy: "Protokoll kopieren",
  copied: "Kopiert.",
  copyManual: "Das Kopieren ist hier gesperrt. Der Text unten ist markiert: Dr\xFCcken Sie Strg+C (oder Cmd+C), um ihn zu kopieren.",
  copyConfluence: "F\xFCr Confluence kopieren",
  copiedConfluence: "Als Tabelle kopiert. F\xFCgen Sie sie in eine Confluence-Seite ein.",
  download: "Markdown herunterladen",
  downloadBlocked: "Wenn der Download nicht startet, kopieren Sie den Text unten.",
  print: "Drucken",
  printBlocked: "Drucken ist in dieser eingebetteten Ansicht nicht m\xF6glich. \xD6ffnen Sie die Datei in einem eigenen Tab, um zu drucken.",
  submit: "Senden",
  submitting: "Wird gesendet\u2026",
  submitted: "Gesendet",
  submittedNote: "Gesendet. Die Seite hat das Ergebnis gespeichert.",
  submitFailed: "Das Ergebnis wurde nicht gespeichert.",
  submitNoAnswer: "Die Seite hat nicht geantwortet, das Ergebnis ist vielleicht nicht gespeichert. Versuchen Sie es noch einmal.",
  submitNoParent: "Senden funktioniert nur, wenn dieser Leitfaden in einer anderen Seite l\xE4uft.",
  recordText: "Text des Protokolls",
  close: "Schlie\xDFen",
  help: "Hilfe",
  glossary: "Glossar",
  copyAddress: "Adresse kopieren",
  copyAddressManual: "Die Adresse ist markiert: Dr\xFCcken Sie Strg+C (oder Cmd+C), um sie zu kopieren.",
  rejected: "Diese Antwort kann nicht verwendet werden.",
  modelProblem: "Der Leitfaden kann nicht fortfahren",
  unanswered: "Nicht beantwortet",
  uncertain: "Unsicher",
  inputs: "Ihre Angaben",
  notGiven: "nicht angegeben",
  problems: "Probleme",
  add: "Hinzuf\xFCgen",
  remove: "Entfernen",
  yes: "Ja",
  no: "Nein",
  choose: "W\xE4hlen",
  rule: "Regel",
  noRule: "Keine Regel hat gepasst.",
  noResult: "Noch kein Ergebnis",
  noResultMessage: "Das Modell hat keinen Wert geliefert. Pr\xFCfen Sie die Angaben und die Probleme unten.",
  fixFirst: "Pr\xFCfen Sie zuerst die markierten Felder.",
  optional: "optional",
  item: "Eintrag",
  start: "Starten",
  useExample: "Beispielwerte verwenden",
  exampleFilled: "Beispielwerte sind eingetragen. \xC4ndern Sie, was Sie m\xF6chten.",
  youNeed: "Das brauchen Sie",
  youGet: "Das bekommen Sie",
  soFar: "Ihre Antworten bisher",
  nothingEntered: "Noch nichts eingetragen",
  noItems: "Noch keine {items}",
  addItem: "{item} hinzuf\xFCgen",
  edit: "Bearbeiten",
  done: "Fertig",
  duplicate: "Duplizieren",
  moveUp: "Nach oben",
  moveDown: "Nach unten",
  required: "F\xFCllen Sie dieses Feld aus.",
  hasProblem: "Bitte pr\xFCfen",
  details: "Details",
  rows: "Zeilen",
  row: "Zeile",
  values: "Werte",
  value: "Wert",
  showAll: "Alle {count} Zeilen anzeigen",
  showFewer: "Weniger anzeigen",
  recordActions: "Protokoll",
  anyHint: "Schreiben Sie eine Zahl oder einen Text.",
  search: "Suchen",
  noMatch: "Nichts passt.",
  shownOf: "{count} von {total}",
  dragToMove: "Zum Verschieben ziehen",
  and: "und",
  more: "{count} weitere",
  oneStep: "einen Schritt",
  steps: "{count} Schritte",
  introNoInput: 'Dies gibt einen Vorschlag f\xFCr die Antwort auf "{answer}". Es sind keine Angaben n\xF6tig.',
  introQuestion: "Beantworten Sie {steps} und erhalten Sie einen Vorschlag f\xFCr die Antwort, mit den Gr\xFCnden daf\xFCr.",
  introAnswer: 'Beantworten Sie {steps} und erhalten Sie einen Vorschlag f\xFCr die Antwort auf "{answer}", mit den Gr\xFCnden daf\xFCr.',
  notNamed: "nicht {name}",
  hintFromTo: "Von {min} bis {max}",
  hintMoreLess: "Mehr als {min}, weniger als {max}",
  hintMoreTo: "Mehr als {min} und bis {max}",
  hintFromLess: "Ab {min}, weniger als {max}",
  hintOrMore: "{value} oder mehr",
  hintMoreThan: "Mehr als {value}",
  hintOrLess: "{value} oder weniger",
  hintLessThan: "Weniger als {value}",
  whyTitle: "Warum wir fragen",
  sourceLabel: "Quelle",
  helpDisclosure: "Mehr Hilfe",
  conditionsTitle: "Bevor Sie antworten",
  answerEmpty: "Schreiben Sie zuerst Ihre Antwort.",
  answerNotNumber: "Schreiben Sie eine Zahl.",
  answerNotDate: "Schreiben Sie ein vollst\xE4ndiges Datum.",
  answerAtLeast: "Die Antwort muss {value} oder mehr sein.",
  answerAtMost: "Die Antwort muss {value} oder weniger sein.",
  dateAtLeast: "Das Datum muss {value} oder sp\xE4ter sein.",
  dateAtMost: "Das Datum muss {value} oder fr\xFCher sein.",
  answerTooLong: "Die Antwort ist zu lang. Verwenden Sie h\xF6chstens {count} Zeichen.",
  hintOrLater: "{value} oder sp\xE4ter",
  hintOrEarlier: "{value} oder fr\xFCher",
  hubAdded: "Bisher hinzugef\xFCgt",
  hubAdd: "Noch eins hinzuf\xFCgen",
  hubAddFirst: "Das erste hinzuf\xFCgen",
  hubOneAnswer: "1 Antwort",
  hubAnswers: "{count} Antworten",
  hubChecks: "{met} von {total} Pr\xFCfungen erf\xFCllt",
  removesOne: "Diese \xC4nderung entfernt die sp\xE4tere Antwort.",
  removesMany: "Diese \xC4nderung entfernt die {count} sp\xE4teren Antworten.",
  removesItems: "Sie entfernt auch {items}.",
  removeGoOn: "\xC4ndern und entfernen",
  removeKeep: "Meine Antworten behalten",
  allSteps: "Alle Schritte",
  stepDone: "Fertig",
  stepUpNext: "Als N\xE4chstes",
  stepNotStarted: "Nicht begonnen",
  fillIn: "Ausf\xFCllen",
  overviewLead: "F\xFCllen Sie die Schritte in beliebiger Reihenfolge aus. {done} von {count} fertig.",
  oneStepToGo: "Noch ein Schritt. Die Schaltfl\xE4che ist aktiv, wenn jeder Schritt fertig ist.",
  stepsToGo: "Noch {count} Schritte. Die Schaltfl\xE4che ist aktiv, wenn jeder Schritt fertig ist.",
  allStepsDone: "Alle Schritte sind fertig.",
  partLater: "Sp\xE4ter",
  partLaterNote: "Sp\xE4ter. Der Weg entscheidet, ob dieser Teil n\xF6tig ist.",
  partNotNeeded: "Nicht n\xF6tig: Der Weg brauchte diesen Teil nicht.",
  showLess: "Weniger zeigen"
};

// ../wizard/src/words/nb.ts
var nb = {
  confirm: "Bekreft",
  next: "Neste",
  showResult: "Vis resultat",
  back: "Tilbake",
  restart: "Start p\xE5 nytt",
  step: "Trinn",
  of: "av",
  result: "Resultat",
  proposed: "Foresl\xE5tt",
  proposedNote: "Dette resultatet er et forslag. Det er ikke kontrollert, og det er ikke en godkjenning.",
  selectHint: "Velg alle som passer, eller velg et av de andre svarene.",
  or: "Eller",
  kept: "Beholdt fra f\xF8r",
  route: "Din rute",
  now: "N\xE5",
  notNeeded: "Ikke n\xF8dvendig",
  answerCount: "{count} svar",
  oneAnswer: "1 svar",
  moreCanFollow: "Flere kan f\xF8lge",
  answersSoFar: "{count} svar s\xE5 langt",
  oneAnswerSoFar: "1 svar s\xE5 langt",
  firstQuestion: "F\xF8rste sp\xF8rsm\xE5l",
  questionsLeft: "Omtrent {count} sp\xF8rsm\xE5l igjen",
  lastQuestion: "Sannsynligvis det siste sp\xF8rsm\xE5let",
  change: "Endre",
  changeAnswer: "Endre dette svaret",
  answers: "Dine svar",
  noAnswers: "Ingen svar enn\xE5.",
  design: "Design",
  check: "Kontroll",
  checks: "Kontroller",
  noChecks: "Ingen kontroller enn\xE5.",
  openItems: "\xC5pne punkter",
  reasons: "Derfor dette resultatet",
  nextStep: "Dette gj\xF8r du n\xE5",
  designs: "Design",
  preferredDesign: "Foretrukket design",
  noPreferred: "Ingen foretrukket design.",
  notAnApproval: "En preferanse er ikke en godkjenning.",
  lenses: "Sammenlign designene p\xE5",
  evidence: "Dokumentasjon du m\xE5 ha med",
  recovery: "Hvis det g\xE5r galt",
  consider: "Punkter \xE5 vurdere",
  example: "Eksempel",
  record: "Oppsummering",
  copy: "Kopier oppsummeringen",
  copied: "Kopiert.",
  copyManual: "Kopiering er blokkert her. Teksten nedenfor er markert: trykk Ctrl+C (eller Cmd+C) for \xE5 kopiere den.",
  copyConfluence: "Kopier for Confluence",
  copiedConfluence: "Kopiert som en tabell. Lim den inn p\xE5 en Confluence-side.",
  download: "Last ned Markdown",
  downloadBlocked: "Hvis nedlastingen ikke starter, kopier teksten nedenfor.",
  print: "Skriv ut",
  printBlocked: "Utskrift er ikke mulig i denne innebygde visningen. \xC5pne filen i en egen fane for \xE5 skrive ut.",
  submit: "Send",
  submitting: "Sender\u2026",
  submitted: "Sendt",
  submittedNote: "Sendt. Siden har lagret resultatet.",
  submitFailed: "Resultatet ble ikke lagret.",
  submitNoAnswer: "Siden svarte ikke, s\xE5 resultatet er kanskje ikke lagret. Pr\xF8v igjen.",
  submitNoParent: "Send virker bare n\xE5r denne guiden kj\xF8rer inne i en annen side.",
  recordText: "Teksten i oppsummeringen",
  close: "Lukk",
  help: "Hjelp",
  glossary: "Ordliste",
  copyAddress: "Kopier adresse",
  copyAddressManual: "Adressen er merket: trykk Ctrl+C (eller Cmd+C) for \xE5 kopiere den.",
  rejected: "Dette svaret kan ikke brukes.",
  modelProblem: "Guiden kan ikke fortsette",
  unanswered: "Ikke besvart",
  uncertain: "Usikker",
  inputs: "Dine opplysninger",
  notGiven: "ikke oppgitt",
  problems: "Problemer",
  add: "Legg til",
  remove: "Fjern",
  yes: "Ja",
  no: "Nei",
  choose: "Velg",
  rule: "Regel",
  noRule: "Ingen regel passet.",
  noResult: "Ikke noe resultat enn\xE5",
  noResultMessage: "Modellen ga ingen verdi. Se p\xE5 opplysningene og problemene nedenfor.",
  fixFirst: "Se p\xE5 de markerte feltene f\xF8rst.",
  optional: "valgfritt",
  item: "Element",
  start: "Start",
  useExample: "Bruk eksempelverdier",
  exampleFilled: "Eksempelverdier er fylt inn. Endre det du vil.",
  youNeed: "Dette trenger du",
  youGet: "Dette f\xE5r du",
  soFar: "Dine svar s\xE5 langt",
  nothingEntered: "Ingenting fylt inn enn\xE5",
  noItems: "Ingen {items} enn\xE5",
  addItem: "Legg til {item}",
  edit: "Rediger",
  done: "Ferdig",
  duplicate: "Dupliser",
  moveUp: "Flytt opp",
  moveDown: "Flytt ned",
  required: "Fyll inn dette feltet.",
  hasProblem: "Se p\xE5 dette",
  details: "Detaljer",
  rows: "rader",
  row: "rad",
  values: "verdier",
  value: "verdi",
  showAll: "Vis alle {count} radene",
  showFewer: "Vis f\xE6rre",
  recordActions: "Oppsummering",
  anyHint: "Skriv et tall eller en tekst.",
  search: "S\xF8k",
  noMatch: "Ingenting passer.",
  shownOf: "{count} av {total}",
  dragToMove: "Dra for \xE5 flytte",
  and: "og",
  more: "{count} til",
  oneStep: "ett trinn",
  steps: "{count} trinn",
  introNoInput: 'Dette gir et forslag til svar for "{answer}". Det trenger ingen opplysninger.',
  introQuestion: "Svar p\xE5 {steps}, og f\xE5 et forslag til svar med begrunnelsen for det.",
  introAnswer: 'Svar p\xE5 {steps}, og f\xE5 et forslag til svar for "{answer}" med begrunnelsen for det.',
  notNamed: "ikke {name}",
  hintFromTo: "Fra {min} til {max}",
  hintMoreLess: "Mer enn {min}, mindre enn {max}",
  hintMoreTo: "Mer enn {min} og opp til {max}",
  hintFromLess: "Fra {min}, mindre enn {max}",
  hintOrMore: "{value} eller mer",
  hintMoreThan: "Mer enn {value}",
  hintOrLess: "{value} eller mindre",
  hintLessThan: "Mindre enn {value}",
  whyTitle: "Hvorfor vi sp\xF8r",
  sourceLabel: "Kilde",
  helpDisclosure: "Mer hjelp",
  conditionsTitle: "F\xF8r du svarer",
  answerEmpty: "Skriv svaret ditt f\xF8rst.",
  answerNotNumber: "Skriv et tall.",
  answerNotDate: "Skriv en hel dato.",
  answerAtLeast: "Svaret m\xE5 v\xE6re {value} eller mer.",
  answerAtMost: "Svaret m\xE5 v\xE6re {value} eller mindre.",
  dateAtLeast: "Datoen m\xE5 v\xE6re {value} eller senere.",
  dateAtMost: "Datoen m\xE5 v\xE6re {value} eller tidligere.",
  answerTooLong: "Svaret er for langt. Bruk h\xF8yst {count} tegn.",
  hintOrLater: "{value} eller senere",
  hintOrEarlier: "{value} eller tidligere",
  hubAdded: "Lagt til s\xE5 langt",
  hubAdd: "Legg til en til",
  hubAddFirst: "Legg til den f\xF8rste",
  hubOneAnswer: "1 svar",
  hubAnswers: "{count} svar",
  hubChecks: "{met} av {total} kontroller oppfylt",
  removesOne: "Denne endringen fjerner det senere svaret.",
  removesMany: "Denne endringen fjerner de {count} senere svarene.",
  removesItems: "Den fjerner ogs\xE5 {items}.",
  removeGoOn: "Endre og fjern",
  removeKeep: "Behold svarene mine",
  allSteps: "Alle trinn",
  stepDone: "Ferdig",
  stepUpNext: "Neste",
  stepNotStarted: "Ikke startet",
  fillIn: "Fyll ut",
  overviewLead: "Fyll ut trinnene i hvilken som helst rekkef\xF8lge. {done} av {count} ferdige.",
  oneStepToGo: "Ett trinn igjen. Knappen virker n\xE5r hvert trinn er ferdig.",
  stepsToGo: "{count} trinn igjen. Knappen virker n\xE5r hvert trinn er ferdig.",
  allStepsDone: "Alle trinn er ferdige.",
  partLater: "Senere",
  partLaterNote: "Senere. Ruten avgj\xF8r om denne delen er n\xF8dvendig.",
  partNotNeeded: "Ikke n\xF8dvendig: ruten trengte ikke denne delen.",
  showLess: "Vis f\xE6rre"
};

// ../wizard/src/words/sv.ts
var sv = {
  confirm: "Bekr\xE4fta",
  next: "N\xE4sta",
  showResult: "Visa resultat",
  back: "Tillbaka",
  restart: "B\xF6rja om",
  step: "Steg",
  of: "av",
  result: "Resultat",
  proposed: "F\xF6reslaget",
  proposedNote: "Det h\xE4r resultatet \xE4r ett f\xF6rslag. Det \xE4r inte kontrollerat, och det \xE4r inte ett godk\xE4nnande.",
  selectHint: "V\xE4lj alla som passar, eller v\xE4lj ett av de andra svaren.",
  or: "Eller",
  kept: "Beh\xE5llet fr\xE5n tidigare",
  route: "Din v\xE4g",
  now: "Nu",
  notNeeded: "Beh\xF6vs inte",
  answerCount: "{count} svar",
  oneAnswer: "1 svar",
  moreCanFollow: "Fler kan f\xF6lja",
  answersSoFar: "{count} svar hittills",
  oneAnswerSoFar: "1 svar hittills",
  firstQuestion: "F\xF6rsta fr\xE5gan",
  questionsLeft: "Cirka {count} fr\xE5gor kvar",
  lastQuestion: "Troligen den sista fr\xE5gan",
  change: "\xC4ndra",
  changeAnswer: "\xC4ndra det h\xE4r svaret",
  answers: "Dina svar",
  noAnswers: "Inga svar \xE4nnu.",
  design: "Design",
  check: "Kontroll",
  checks: "Kontroller",
  noChecks: "Inga kontroller \xE4nnu.",
  openItems: "\xD6ppna punkter",
  reasons: "D\xE4rf\xF6r det h\xE4r resultatet",
  nextStep: "Det h\xE4r g\xF6r du nu",
  designs: "Designer",
  preferredDesign: "F\xF6redragen design",
  noPreferred: "Ingen f\xF6redragen design.",
  notAnApproval: "En preferens \xE4r inte ett godk\xE4nnande.",
  lenses: "J\xE4mf\xF6r designerna p\xE5",
  evidence: "Underlag att ta med",
  recovery: "Om det g\xE5r fel",
  consider: "Punkter att t\xE4nka p\xE5",
  example: "Exempel",
  record: "Sammanst\xE4llning",
  copy: "Kopiera sammanst\xE4llningen",
  copied: "Kopierat.",
  copyManual: "Kopiering \xE4r blockerad h\xE4r. Texten nedan \xE4r markerad: tryck Ctrl+C (eller Cmd+C) f\xF6r att kopiera den.",
  copyConfluence: "Kopiera f\xF6r Confluence",
  copiedConfluence: "Kopierat som en tabell. Klistra in den p\xE5 en Confluence-sida.",
  download: "H\xE4mta Markdown",
  downloadBlocked: "Om h\xE4mtningen inte startar, kopiera texten nedan.",
  print: "Skriv ut",
  printBlocked: "Utskrift g\xE5r inte i den h\xE4r inb\xE4ddade vyn. \xD6ppna filen i en egen flik f\xF6r att skriva ut.",
  submit: "Skicka",
  submitting: "Skickar\u2026",
  submitted: "Skickat",
  submittedNote: "Skickat. Sidan har sparat resultatet.",
  submitFailed: "Resultatet sparades inte.",
  submitNoAnswer: "Sidan svarade inte, s\xE5 resultatet \xE4r kanske inte sparat. F\xF6rs\xF6k igen.",
  submitNoParent: "Skicka fungerar bara n\xE4r den h\xE4r guiden k\xF6rs inne i en annan sida.",
  recordText: "Sammanst\xE4llningens text",
  close: "St\xE4ng",
  help: "Hj\xE4lp",
  glossary: "Ordlista",
  copyAddress: "Kopiera adress",
  copyAddressManual: "Adressen \xE4r markerad: tryck Ctrl+C (eller Cmd+C) f\xF6r att kopiera den.",
  rejected: "Det h\xE4r svaret kan inte anv\xE4ndas.",
  modelProblem: "Guiden kan inte forts\xE4tta",
  unanswered: "Inte besvarad",
  uncertain: "Os\xE4ker",
  inputs: "Dina uppgifter",
  notGiven: "inte angivet",
  problems: "Problem",
  add: "L\xE4gg till",
  remove: "Ta bort",
  yes: "Ja",
  no: "Nej",
  choose: "V\xE4lj",
  rule: "Regel",
  noRule: "Ingen regel passade.",
  noResult: "Inget resultat \xE4nnu",
  noResultMessage: "Modellen gav inget v\xE4rde. Se \xF6ver uppgifterna och problemen nedan.",
  fixFirst: "Se \xF6ver de markerade f\xE4lten f\xF6rst.",
  optional: "valfritt",
  item: "Post",
  start: "Starta",
  useExample: "Anv\xE4nd exempelv\xE4rden",
  exampleFilled: "Exempelv\xE4rden \xE4r ifyllda. \xC4ndra det du vill.",
  youNeed: "Det h\xE4r beh\xF6ver du",
  youGet: "Det h\xE4r f\xE5r du",
  soFar: "Dina svar hittills",
  nothingEntered: "Inget ifyllt \xE4nnu",
  noItems: "Inga {items} \xE4nnu",
  addItem: "L\xE4gg till {item}",
  edit: "Redigera",
  done: "Klar",
  duplicate: "Duplicera",
  moveUp: "Flytta upp",
  moveDown: "Flytta ner",
  required: "Fyll i det h\xE4r f\xE4ltet.",
  hasProblem: "Se \xF6ver detta",
  details: "Detaljer",
  rows: "rader",
  row: "rad",
  values: "v\xE4rden",
  value: "v\xE4rde",
  showAll: "Visa alla {count} rader",
  showFewer: "Visa f\xE4rre",
  recordActions: "Sammanst\xE4llning",
  anyHint: "Skriv ett tal eller en text.",
  search: "S\xF6k",
  noMatch: "Inget passar.",
  shownOf: "{count} av {total}",
  dragToMove: "Dra f\xF6r att flytta",
  and: "och",
  more: "{count} till",
  oneStep: "ett steg",
  steps: "{count} steg",
  introNoInput: 'Det h\xE4r ger ett f\xF6rslag till svar f\xF6r "{answer}". Det beh\xF6ver inga uppgifter.',
  introQuestion: "Svara p\xE5 {steps} och f\xE5 ett f\xF6rslag till svar, med sk\xE4len bakom det.",
  introAnswer: 'Svara p\xE5 {steps} och f\xE5 ett f\xF6rslag till svar f\xF6r "{answer}", med sk\xE4len bakom det.',
  notNamed: "inte {name}",
  hintFromTo: "Fr\xE5n {min} till {max}",
  hintMoreLess: "Mer \xE4n {min}, mindre \xE4n {max}",
  hintMoreTo: "Mer \xE4n {min} och upp till {max}",
  hintFromLess: "Fr\xE5n {min}, mindre \xE4n {max}",
  hintOrMore: "{value} eller mer",
  hintMoreThan: "Mer \xE4n {value}",
  hintOrLess: "{value} eller mindre",
  hintLessThan: "Mindre \xE4n {value}",
  whyTitle: "Varf\xF6r vi fr\xE5gar",
  sourceLabel: "K\xE4lla",
  helpDisclosure: "Mer hj\xE4lp",
  conditionsTitle: "Innan du svarar",
  answerEmpty: "Skriv ditt svar f\xF6rst.",
  answerNotNumber: "Skriv ett tal.",
  answerNotDate: "Skriv ett fullst\xE4ndigt datum.",
  answerAtLeast: "Svaret m\xE5ste vara {value} eller mer.",
  answerAtMost: "Svaret m\xE5ste vara {value} eller mindre.",
  dateAtLeast: "Datumet m\xE5ste vara {value} eller senare.",
  dateAtMost: "Datumet m\xE5ste vara {value} eller tidigare.",
  answerTooLong: "Svaret \xE4r f\xF6r l\xE5ngt. Anv\xE4nd h\xF6gst {count} tecken.",
  hintOrLater: "{value} eller senare",
  hintOrEarlier: "{value} eller tidigare",
  hubAdded: "Tillagt hittills",
  hubAdd: "L\xE4gg till en till",
  hubAddFirst: "L\xE4gg till den f\xF6rsta",
  hubOneAnswer: "1 svar",
  hubAnswers: "{count} svar",
  hubChecks: "{met} av {total} kontroller uppfyllda",
  removesOne: "Den h\xE4r \xE4ndringen tar bort det senare svaret.",
  removesMany: "Den h\xE4r \xE4ndringen tar bort de {count} senare svaren.",
  removesItems: "Den tar ocks\xE5 bort {items}.",
  removeGoOn: "\xC4ndra och ta bort",
  removeKeep: "Beh\xE5ll mina svar",
  allSteps: "Alla steg",
  stepDone: "Klart",
  stepUpNext: "N\xE4sta",
  stepNotStarted: "Inte p\xE5b\xF6rjat",
  fillIn: "Fyll i",
  overviewLead: "Fyll i stegen i valfri ordning. {done} av {count} klara.",
  oneStepToGo: "Ett steg kvar. Knappen fungerar n\xE4r varje steg \xE4r klart.",
  stepsToGo: "{count} steg kvar. Knappen fungerar n\xE4r varje steg \xE4r klart.",
  allStepsDone: "Alla steg \xE4r klara.",
  partLater: "Senare",
  partLaterNote: "Senare. V\xE4gen avg\xF6r om den h\xE4r delen beh\xF6vs.",
  partNotNeeded: "Beh\xF6vs inte: v\xE4gen beh\xF6vde inte den h\xE4r delen.",
  showLess: "Visa f\xE4rre"
};

// ../wizard/src/words/index.ts
var WORD_LISTS = { da, sv, nb, de };

// ../wizard/src/types.ts
var TYPED_CONTROLS = ["number", "date", "text"];
var isTypedControl = (control) => TYPED_CONTROLS.includes(control);
var REPEAT_DISPLAYS = ["outline", "hub"];
var RESULT_RESERVED_KEYS = ["reasons", "openItems", "designConditionsFrom", "gapsFrom", "whyFrom", "note"];
var FORM_NAV_STYLES = ["tabs", "columns", "overview", "outline", "none"];
var GUIDED_NAV_STYLES = ["board", "band", "outline", "none"];
function modeOf(sidecar) {
  if (!sidecar) return "form";
  if (sidecar.mode === "guided" || sidecar.mode === "form") return sidecar.mode;
  const model = sidecar.model;
  return model && typeof model === "object" && "intakeDecision" in model ? "guided" : "form";
}
var DEFAULT_LABELS = {
  confirm: "Confirm",
  next: "Next",
  showResult: "Show result",
  back: "Back",
  restart: "Start again",
  step: "Step",
  of: "of",
  result: "Result",
  proposed: "Proposed",
  proposedNote: "This result is a proposal. It is not verified and it is not an approval.",
  selectHint: "Select all that apply, or choose one of the other answers.",
  or: "Or",
  kept: "Kept from before",
  route: "Your route",
  now: "Now",
  notNeeded: "Not needed",
  answerCount: "{count} answers",
  oneAnswer: "1 answer",
  moreCanFollow: "More can follow",
  answersSoFar: "{count} answers so far",
  oneAnswerSoFar: "1 answer so far",
  firstQuestion: "First question",
  questionsLeft: "About {count} questions left",
  lastQuestion: "Probably the last question",
  change: "Change",
  changeAnswer: "Change this answer",
  answers: "Your answers",
  noAnswers: "No answers yet.",
  design: "Design",
  check: "Check",
  checks: "Checks",
  noChecks: "No checks yet.",
  openItems: "Open points",
  reasons: "Why this result",
  nextStep: "What to do next",
  designs: "Designs",
  preferredDesign: "Preferred design",
  noPreferred: "No preferred design.",
  notAnApproval: "A preference is not an approval.",
  lenses: "Compare the designs on",
  evidence: "Evidence to bring",
  recovery: "If it goes wrong",
  consider: "Points to consider",
  example: "Example",
  record: "Record",
  copy: "Copy record",
  copied: "Copied.",
  copyManual: "Copy is blocked here. The text below is selected: press Ctrl+C (or Cmd+C) to copy it.",
  copyConfluence: "Copy for Confluence",
  copiedConfluence: "Copied as a table. Paste it into a Confluence page.",
  download: "Download Markdown",
  downloadBlocked: "If the download does not start, copy the text below.",
  print: "Print",
  printBlocked: "Print is not available in this embedded view. Open the file in its own tab to print.",
  submit: "Submit",
  submitting: "Sending\u2026",
  submitted: "Submitted",
  submittedNote: "Submitted. The page has saved the result.",
  submitFailed: "The result was not saved.",
  submitNoAnswer: "The page did not answer, so the result may not be saved. Try again.",
  submitNoParent: "Submit works only when this guide runs inside another page.",
  recordText: "Record text",
  close: "Close",
  help: "Help",
  glossary: "Glossary",
  copyAddress: "Copy address",
  copyAddressManual: "The address is selected: press Ctrl+C (or Cmd+C) to copy it.",
  rejected: "This answer cannot be used.",
  modelProblem: "The guide cannot continue",
  unanswered: "Not answered",
  uncertain: "Uncertain",
  inputs: "Your inputs",
  notGiven: "not given",
  problems: "Problems",
  add: "Add",
  remove: "Remove",
  yes: "Yes",
  no: "No",
  choose: "Choose",
  rule: "Rule",
  noRule: "No rule matched.",
  noResult: "No result yet",
  noResultMessage: "The model gave no value. Check the inputs and the problems below.",
  fixFirst: "Check the marked fields first.",
  optional: "optional",
  item: "Item",
  start: "Start",
  useExample: "Use example values",
  exampleFilled: "Example values are filled in. Change what you like.",
  youNeed: "What you will need",
  youGet: "What you get",
  soFar: "Your answers so far",
  nothingEntered: "Nothing entered yet",
  noItems: "No {items} yet",
  addItem: "Add {item}",
  edit: "Edit",
  done: "Done",
  duplicate: "Duplicate",
  moveUp: "Move up",
  moveDown: "Move down",
  required: "Fill in this field.",
  hasProblem: "Check this",
  details: "Details",
  rows: "rows",
  row: "row",
  values: "values",
  value: "value",
  showAll: "Show all {count} rows",
  showFewer: "Show fewer",
  recordActions: "Record",
  anyHint: "Write a number or a text.",
  search: "Search",
  noMatch: "Nothing matches.",
  shownOf: "{count} of {total}",
  dragToMove: "Drag to move",
  and: "and",
  more: "{count} more",
  oneStep: "one step",
  steps: "{count} steps",
  introNoInput: 'This gives a proposed answer for "{answer}". It needs no input.',
  introQuestion: "Answer {steps} and get a proposed answer, with the reasons behind it.",
  introAnswer: 'Answer {steps} and get a proposed answer for "{answer}", with the reasons behind it.',
  notNamed: "not {name}",
  hintFromTo: "From {min} to {max}",
  hintMoreLess: "More than {min}, less than {max}",
  hintMoreTo: "More than {min} to {max}",
  hintFromLess: "From {min}, less than {max}",
  hintOrMore: "{value} or more",
  hintMoreThan: "More than {value}",
  hintOrLess: "{value} or less",
  hintLessThan: "Less than {value}",
  whyTitle: "Why we ask",
  sourceLabel: "Source",
  helpDisclosure: "More help",
  conditionsTitle: "Before you answer",
  answerEmpty: "Write your answer first.",
  answerNotNumber: "Write a number.",
  answerNotDate: "Write a full date.",
  answerAtLeast: "The answer must be {value} or more.",
  answerAtMost: "The answer must be {value} or less.",
  dateAtLeast: "The date must be {value} or later.",
  dateAtMost: "The date must be {value} or earlier.",
  answerTooLong: "The answer is too long. Use at most {count} characters.",
  hintOrLater: "{value} or later",
  hintOrEarlier: "{value} or earlier",
  hubAdded: "Added so far",
  hubAdd: "Add one more",
  hubAddFirst: "Add the first one",
  hubOneAnswer: "1 answer",
  hubAnswers: "{count} answers",
  hubChecks: "{met} of {total} checks met",
  removesOne: "This change removes the later answer.",
  removesMany: "This change removes the {count} later answers.",
  removesItems: "It also removes {items}.",
  removeGoOn: "Change and remove",
  removeKeep: "Keep my answers",
  allSteps: "All steps",
  stepDone: "Done",
  stepUpNext: "Up next",
  stepNotStarted: "Not started",
  fillIn: "Fill in",
  overviewLead: "Fill in the steps in any order. {done} of {count} done.",
  oneStepToGo: "One step to go. The button is on when each step is done.",
  stepsToGo: "{count} steps to go. The button is on when each step is done.",
  allStepsDone: "All steps are done.",
  partLater: "Later",
  partLaterNote: "Later. The route decides if this part is needed.",
  partNotNeeded: "Not needed: the route did not need this part.",
  showLess: "Show less"
};
var LABELS_THAT_CAN_BE_EMPTY = [
  "noChecks",
  "noAnswers",
  "noPreferred",
  "kept",
  "selectHint",
  "proposedNote",
  "nextStep",
  "reasons",
  "openItems",
  "designs",
  "answers",
  "moreCanFollow"
];
var contractOf = (sidecar) => sidecar.model?.contract === "basic" ? "basic" : "review";
var LANGUAGES = { en: "English", da: "Danish", sv: "Swedish", nb: "Norwegian", de: "German" };
function languageOf(sidecar) {
  const raw = sidecar?.language;
  if (typeof raw !== "string") return "en";
  const code = raw.trim().toLowerCase().split(/[-_]/)[0];
  const known2 = code === "no" || code === "nn" ? "nb" : code;
  return Object.prototype.hasOwnProperty.call(LANGUAGES, known2) ? known2 : "en";
}
var PRESENTATION_WORDS = ["back", "restart", "next", "showResult", "start", "helpDisclosure", "whyTitle", "sourceLabel", "conditionsTitle"];
function labelsOf(sidecar) {
  const out = { ...DEFAULT_LABELS, ...WORD_LISTS[languageOf(sidecar)] ?? {} };
  const p = sidecar?.presentation ?? {};
  for (const k of PRESENTATION_WORDS) if (typeof p[k] === "string" && p[k]) out[k] = p[k];
  const own2 = sidecar?.labels;
  const guided = modeOf(sidecar) === "guided";
  if (own2 && typeof own2 === "object") {
    for (const k of Object.keys(own2)) {
      if (!(k in DEFAULT_LABELS) || typeof own2[k] !== "string") continue;
      if (own2[k] || guided && LABELS_THAT_CAN_BE_EMPTY.includes(k)) out[k] = own2[k];
    }
  }
  return out;
}

// ../wizard/src/runtime.ts
var RESERVED_NAMES = ["constructor", "prototype", "__proto__"];
var isTypedAnswer = (a) => typeof a === "object" && a !== null && !Array.isArray(a) && Object.keys(a).length === 1 && Object.prototype.hasOwnProperty.call(a, "value");
var isObj2 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var has2 = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
var isTextList = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");
var clone = (v) => v === void 0 ? v : JSON.parse(JSON.stringify(v));
function terminalActions(sidecar) {
  return Object.keys(sidecar.results ?? {}).filter((k) => !RESULT_RESERVED_KEYS.includes(k));
}
function createGuidedEvaluator(engine2, model, sidecar) {
  let parsed;
  let broken;
  if (typeof model === "string") {
    const read = engine2.parseDmn(model);
    parsed = read.model;
    if (!parsed) broken = `The DMN model cannot be read: ${read.issues.map((i) => i.message).join(" ")}`;
  } else parsed = model;
  const instance = parsed ? engine2.createEngine(parsed) : void 0;
  const { intakeDecision, intakeInput } = sidecar.model;
  return (input) => {
    if (!instance) return { problem: broken };
    try {
      const run = instance.evaluate({ [intakeInput]: input }, intakeDecision);
      const errors = run.issues.filter((i) => i.severity === "error");
      if (errors.length) return { problem: errors.map((i) => i.message).join(" ") };
      const decision = Object.values(run.decisions).find((d) => d.name === intakeDecision);
      return { value: decision ? decision.json : run.values[intakeDecision] };
    } catch (e) {
      return { problem: `The model failed: ${e instanceof Error ? e.message : String(e)}` };
    }
  };
}
var FINDING_LISTS = ["scenarioOptions", "failedGates", "unknownGates", "openItems", "mitigationGates", "evidenceRequiredFor", "skippedGates"];
function readGuidedResult(value, sidecar) {
  const fail = (problem) => ({ problem });
  if (!isObj2(value)) return fail(`the model must return a context with "action", but it returned ${value === null || value === void 0 ? "nothing (null)" : JSON.stringify(value)}.`);
  const v = value;
  if (typeof v.action !== "string" || !v.action) return fail('the result has no "action" text.');
  const optionalText = (key) => v[key] === void 0 || v[key] === null || typeof v[key] === "string";
  const basic = contractOf(sidecar) === "basic";
  let question = null;
  if (v.action === "ASK") {
    const q = v.question;
    if (!isObj2(q) || typeof q.key !== "string") return fail('the action is ASK, but "question" has no "key".');
    if (!has2(sidecar.questions, q.key)) return fail(`the model asks the question "${q.key}", but "questions" in the sidecar has no such key. The keys are: ${Object.keys(sidecar.questions).join(", ")}.`);
    const ids = basic ? ["item"] : ["candidateId", "gateId"];
    for (const k of ids) {
      if (q[k] !== void 0 && q[k] !== null && typeof q[k] !== "string") return fail(`"question.${k}" must be a text or null.`);
    }
    if (basic) {
      for (const k of ["candidateId", "gateId"]) {
        if (q[k] !== void 0 && q[k] !== null) return fail(`"question.${k}" belongs to the contract review. With "contract: basic" the model sends the loop item in "question.item".`);
      }
    }
    if (q.optionIds !== void 0 && q.optionIds !== null && !isTextList(q.optionIds)) return fail('"question.optionIds" must be a list of texts.');
    question = {
      key: q.key,
      candidateId: (basic ? q.item : q.candidateId) ?? null,
      gateId: basic ? null : q.gateId ?? null,
      optionIds: q.optionIds ?? null
    };
  } else {
    if (!terminalActions(sidecar).includes(v.action)) return fail(`the model returned the action "${v.action}", but "results" in the sidecar has no such entry. The entries are: ${terminalActions(sidecar).join(", ")}.`);
    if (v.question !== null && v.question !== void 0) return fail(`the terminal action "${v.action}" must have "question: null".`);
  }
  if (String(v.modelVersion) !== sidecar.model.version || typeof v.modelVersion !== "string") {
    return fail(`the model says modelVersion ${JSON.stringify(v.modelVersion ?? null)}, but the sidecar is for version "${sidecar.model.version}" ("model.version").`);
  }
  const progress = readProgress(v.progress);
  if (progress === void 0) return fail('"progress" must be a context with "remaining": a number of 0 or more (the questions still to answer, with the one on the page).');
  if (basic) {
    if (!optionalText("reason")) return fail('"reason" must be a text (a code of "results.reasons") or null.');
    return {
      result: {
        action: v.action,
        question,
        modelVersion: v.modelVersion,
        // the review fields, empty: the contract basic has no designs and no approval
        validation: "",
        placementApproval: "",
        candidateFindings: [],
        provisionalCandidateIds: [],
        basis: v.reason || null,
        preferredCandidateId: null,
        comparisonLenses: [],
        progress
      }
    };
  }
  if (v.validation !== "SELF_REPORTED") return fail(`"validation" must be SELF_REPORTED, but it is ${JSON.stringify(v.validation ?? null)}.`);
  if (v.placementApproval !== "OUTSIDE_MODEL") return fail(`"placementApproval" must be OUTSIDE_MODEL, but it is ${JSON.stringify(v.placementApproval ?? null)}.`);
  if (!Array.isArray(v.candidateFindings)) return fail('"candidateFindings" must be a list.');
  for (const [i, f] of v.candidateFindings.entries()) {
    const where = `"candidateFindings[${i + 1}]"`;
    if (!isObj2(f)) return fail(`${where} must be a context.`);
    for (const k of ["candidateId", "kind", "status"]) if (typeof f[k] !== "string") return fail(`${where} needs a text "${k}".`);
    if (f.blockingReason !== void 0 && f.blockingReason !== null && typeof f.blockingReason !== "string") return fail(`${where}: "blockingReason" must be a text or null.`);
    for (const k of FINDING_LISTS) if (!isTextList(f[k])) return fail(`${where} needs the list "${k}" (it can be empty).`);
  }
  if (!isTextList(v.provisionalCandidateIds)) return fail('"provisionalCandidateIds" must be a list of texts.');
  if (!isTextList(v.comparisonLenses)) return fail('"comparisonLenses" must be a list of texts.');
  if (!optionalText("basis")) return fail('"basis" must be a text or null.');
  if (!optionalText("preferredCandidateId")) return fail('"preferredCandidateId" must be a text or null.');
  return {
    result: {
      action: v.action,
      question,
      modelVersion: v.modelVersion,
      validation: v.validation,
      placementApproval: v.placementApproval,
      candidateFindings: v.candidateFindings.map((f) => ({
        candidateId: f.candidateId,
        kind: f.kind,
        status: f.status,
        blockingReason: f.blockingReason ?? null,
        scenarioOptions: [...f.scenarioOptions],
        failedGates: [...f.failedGates],
        unknownGates: [...f.unknownGates],
        openItems: [...f.openItems],
        mitigationGates: [...f.mitigationGates],
        evidenceRequiredFor: [...f.evidenceRequiredFor],
        skippedGates: [...f.skippedGates]
      })),
      provisionalCandidateIds: [...v.provisionalCandidateIds],
      basis: v.basis ?? null,
      preferredCandidateId: v.preferredCandidateId ?? null,
      comparisonLenses: [...v.comparisonLenses],
      progress
    }
  };
}
function readProgress(value) {
  if (value === void 0 || value === null) return null;
  const raw = isObj2(value) ? value.remaining : void 0;
  const remaining = typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
  if (typeof remaining !== "number" || !Number.isFinite(remaining) || remaining < 0) return void 0;
  return { remaining: Math.round(remaining) };
}
var findCandidate = (input, id) => Array.isArray(input.candidates) ? input.candidates.find((c) => isObj2(c) && c.candidateId === id) : void 0;
function candidateLabel(sidecar, input, candidateId) {
  if (contractOf(sidecar) === "basic") return itemLabel(sidecar, candidateId);
  const c = findCandidate(input, candidateId);
  const kind = c ? sidecar.candidateKinds?.[c.kind] ?? c.kind : void 0;
  if (!kind) return candidateId;
  const template = sidecar.navigation?.parts?.find((p) => p.repeat?.title)?.repeat?.title;
  return template ? template.replace(/\{(kind|id)\}/g, (_all, name) => name === "kind" ? kind : candidateId) : `${kind} (${candidateId})`;
}
var itemLabel = (sidecar, id) => sidecar.itemLabels && has2(sidecar.itemLabels, id) ? sidecar.itemLabels[id] : id;
var choiceLabel = (c) => typeof c === "string" ? c : c.label;
function assembleOptions(sidecar, question, input) {
  const def = sidecar.questions[question.key];
  const options = [];
  const seen = /* @__PURE__ */ new Set();
  let problem;
  const push = (o) => {
    if (seen.has(o.id)) problem ??= `the option ID "${o.id}" is offered twice for the question "${question.key}". Option IDs must be unique across "choices", the model's options and "extraChoices".`;
    seen.add(o.id);
    options.push(o);
  };
  const fixed = (source) => {
    const m = def[source] ?? {};
    for (const id of Object.keys(m)) {
      const c = m[id];
      push({
        id,
        label: choiceLabel(c),
        source,
        ...typeof c === "object" && c.description ? { description: c.description } : {},
        ...typeof c === "object" && c.tip ? { tip: c.tip } : {},
        ...typeof c === "object" && typeof c.icon === "string" && c.icon ? { icon: c.icon } : {}
      });
    }
  };
  if (def.control === "yesno") {
    const L = labelsOf(sidecar);
    push({ id: "yes", label: L.yes, source: "choices" });
    push({ id: "no", label: L.no, source: "choices" });
  } else if (!isTypedControl(def.control)) fixed("choices");
  if (isTypedControl(def.control)) {
    if (question.optionIds?.length) problem ??= `the model sent "optionIds" for the question "${question.key}", but the user writes the answer of this question (control "${def.control}"). Make the model send no options for it.`;
  } else if (def.choicesFrom) {
    if (!question.optionIds) problem ??= `the question "${question.key}" takes options from the model ("choicesFrom"), but the model sent no "optionIds".`;
    for (const id of question.optionIds ?? []) {
      let label;
      if (def.labelsFrom === "candidateKinds") label = sidecar.candidateKinds && has2(sidecar.candidateKinds, id) ? sidecar.candidateKinds[id] : void 0;
      else if (def.labelsFrom === "gateLabels") label = sidecar.gateLabels && has2(sidecar.gateLabels, id) ? sidecar.gateLabels[id] : void 0;
      else if (def.labelsFrom === "candidates") label = findCandidate(input, id) ? candidateLabel(sidecar, input, id) : void 0;
      else if (def.labelsFrom === "itemLabels") label = itemLabel(sidecar, id);
      if (label === void 0) {
        problem ??= def.labelsFrom === "candidates" ? `the model offers the design "${id}" for the question "${question.key}", but there is no design with this ID.` : `the model offers the option "${id}" for the question "${question.key}", but "${def.labelsFrom}" in the sidecar has no label for it.`;
        label = id;
      }
      push({ id, label, source: "dynamic" });
    }
  } else if (question.optionIds?.length) {
    problem ??= `the model sent "optionIds" with ${question.optionIds.length === 1 ? "an option" : "options"} (${question.optionIds.map((id) => `"${id}"`).join(", ")}) for the question "${question.key}", but the sidecar does not take them. Add "choicesFrom: question.optionIds" and "labelsFrom" to the question, or make the model send no options for it.`;
  }
  fixed("extraChoices");
  if (!options.length && !isTypedControl(def.control)) problem ??= `the question "${question.key}" has no options to choose from.`;
  return { options, ...problem ? { problem } : {} };
}
function checkAsk(result, sidecar, input) {
  const q = result.question;
  if (!q) return null;
  const def = sidecar.questions[q.key];
  const binds = [def.bind];
  for (const source of [def.choices, def.extraChoices]) for (const c of Object.values(source ?? {})) if (typeof c === "object" && c.bind) binds.push(c.bind);
  for (const b of binds) {
    if (b.op === "setCandidate" || b.op === "setCandidateMapValue") {
      if (!q.candidateId) return `the question "${q.key}" writes to a design ("${b.op}"), but the model sent no "candidateId".`;
      if (!findCandidate(input, q.candidateId)) return `the model asks about the design "${q.candidateId}", but there is no design with this ID.`;
    }
    if (b.op === "setCandidateMapValue") {
      if (!q.gateId) return `the question "${q.key}" writes an answer for a check ("setCandidateMapValue"), but the model sent no "gateId".`;
      if (RESERVED_NAMES.includes(q.gateId)) return `the check ID "${q.gateId}" is a reserved object name and cannot be used.`;
    }
    if (b.op === "setMapValue") {
      if (!q.candidateId) return `the question "${q.key}" writes an answer for a loop item ("setMapValue"), but the model sent no "question.item".`;
      if (RESERVED_NAMES.includes(q.candidateId)) return `the item "${q.candidateId}" is a reserved object name and cannot be used.`;
    }
  }
  return assembleOptions(sidecar, q, input).problem ?? null;
}
var DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})$/;
function isDateValue(v) {
  const m = typeof v === "string" ? DATE_TEXT.exec(v) : null;
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}
function resolveBinding(def, answer) {
  if (isTypedAnswer(answer)) return { bind: def.bind, value: answer.value };
  if (def.control === "yesno" && (answer === "yes" || answer === "no") && !(def.extraChoices && has2(def.extraChoices, answer))) return { bind: def.bind, value: answer === "yes" };
  if (typeof answer === "string") {
    const choice = (def.choices && has2(def.choices, answer) ? def.choices[answer] : void 0) ?? (def.extraChoices && has2(def.extraChoices, answer) ? def.extraChoices[answer] : void 0);
    if (choice !== void 0) {
      if (typeof choice === "object") {
        return { bind: choice.bind ?? def.bind, value: has2(choice, "value") ? choice.value : answer };
      }
      return { bind: def.bind, value: answer };
    }
  }
  return { bind: def.bind, value: answer };
}
function setOwn(target, key, value) {
  if (typeof key !== "string" || RESERVED_NAMES.includes(key)) throw new Error(`"${key}" is a reserved object name and cannot be written.`);
  Object.defineProperty(target, key, { value: clone(value), enumerable: true, writable: true, configurable: true });
}
function applyBinding(input, bind, value, question) {
  const next = clone(input);
  const candidate = () => {
    const c = findCandidate(next, question.candidateId);
    if (!question.candidateId || !c) throw new Error(`The binding "${bind.op}" needs a design, but the question names ${question.candidateId ? `the unknown design "${question.candidateId}"` : "no design"}.`);
    return c;
  };
  switch (bind.op) {
    case "set":
      setOwn(next, bind.field, value);
      break;
    case "setConstant":
      setOwn(next, bind.field, bind.value);
      break;
    case "addCandidate": {
      if (typeof value !== "string") throw new Error('The binding "addCandidate" needs one selected kind.');
      if (!Array.isArray(next.candidates)) throw new Error('The input has no "candidates" list.');
      let n = next.candidates.length + 1;
      while (next.candidates.some((c) => c.candidateId === `c${n}`)) n++;
      const design = {};
      setOwn(design, "candidateId", `c${n}`);
      setOwn(design, "kind", value);
      next.candidates.push(design);
      break;
    }
    case "setCandidate":
      setOwn(candidate(), bind.field, value);
      break;
    case "setCandidateMapValue": {
      const c = candidate();
      if (!question.gateId) throw new Error('The binding "setCandidateMapValue" needs a check ID, but the question names no check.');
      if (!has2(c, bind.field) || !isObj2(c[bind.field])) setOwn(c, bind.field, {});
      setOwn(c[bind.field], question.gateId, value);
      break;
    }
    case "setMapValue": {
      if (!question.candidateId) throw new Error('The binding "setMapValue" needs a loop item, but the model sent no "question.item".');
      if (!has2(next, bind.field) || !isObj2(next[bind.field])) setOwn(next, bind.field, {});
      setOwn(next[bind.field], question.candidateId, value);
      break;
    }
    default:
      throw new Error(`"${bind.op}" is not a binding operation.`);
  }
  return next;
}

// ../wizard/src/icons.ts
var UI_ICONS = {
  chevron: "M6 3.5 10.5 8 6 12.5",
  back: "M10 3.5 5.5 8 10 12.5",
  check: "M3.5 8.5 6.5 11.5 12.5 4.5",
  cross: "M4 4l8 8M12 4l-8 8",
  question: "M6 6.2a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.6M8 11.9v.1",
  dash: "M4 8h8",
  clock: "M8 4.5V8l2.2 1.6M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z",
  wrench: "M9.5 2.5a3.5 3.5 0 0 0-3.2 4.9L2.5 11.2l2.3 2.3 3.8-3.8a3.5 3.5 0 0 0 4.9-3.2l-2.2 1.7-1.8-1.8 1.7-2.2a3.5 3.5 0 0 0-1.7-1.7Z",
  plus: "M8 3.5v9M3.5 8h9",
  copy: "M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z",
  download: "M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10",
  print: "M4.5 6V2.5h7V6M4.5 11.5h-2V6h11v5.5h-2M4.5 9.5h7v4h-7z",
  restart: "M3 8a5 5 0 1 0 1.6-3.7M3 2.5v2.8h2.8",
  info: "M8 7.2v4M8 4.6v.1M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z",
  star: "M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3l-3.6 1.9.7-4L2.2 6.4l4-.6z",
  up: "M8 12.5v-9M4.5 7 8 3.5 11.5 7",
  down: "M8 3.5v9M4.5 9 8 12.5 11.5 9",
  trash: "M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.5 9h6l.5-9M6.8 7.2v3.6M9.2 7.2v3.6",
  wand: "M2.5 13.5 9.5 6.5M11 2.5v2M10 3.5h2M13 7v2M12 8h2M5.5 2.5v1.6M4.7 3.3h1.6",
  text: "M3 4h10M3 8h10M3 12h6",
  table: "M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 6.5v6",
  send: "M13.5 2.5 7 9M13.5 2.5 9.5 13.5 7 9 2.5 6.5z"
};
var CIRCLE = "M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z";
var CHOICE_ICONS = {
  // people and places
  person: "M8 8a2.75 2.75 0 1 0 0-5.5A2.75 2.75 0 0 0 8 8ZM2.5 14c.6-2.9 2.8-4.5 5.5-4.5s4.9 1.6 5.5 4.5",
  team: "M6 7.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5ZM1.5 13.5c.5-2.4 2.3-3.8 4.5-3.8s4 1.4 4.5 3.8M10.5 3.2a2.2 2.2 0 0 1 0 4.2M12 9.9c1.3.5 2.2 1.7 2.5 3.6",
  "id-card": "M1.5 3.5h13v9h-13zM5.5 8.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM3 10.5c.4-1 1.3-1.5 2.5-1.5s2.1.5 2.5 1.5M9.5 6.5h3M9.5 9h3",
  building: "M3 14V2.5h6.5V14M9.5 6h3.5v8M1.5 14h13M5 5h2M5 7.5h2M5 10h2M11 8.5h.5M11 11h.5",
  bank: "M2 6.5 8 3l6 3.5M3 6.5h10M4 7.5v4.5M6.7 7.5v4.5M9.3 7.5v4.5M12 7.5v4.5M2.5 13.5h11",
  home: "M2.5 7.5 8 3l5.5 4.5M4 6.5v7h3v-3.5h2v3.5h3v-7",
  store: "M2.5 6 3.5 2.5h9l1 3.5M2.5 6a1.8 1.8 0 0 0 3.6 0 1.9 1.9 0 0 0 3.8 0 1.8 1.8 0 0 0 3.6 0M3.5 8v5.5h9V8M6.5 13.5V10h3v3.5",
  location: "M8 14.5S3 9.8 3 6.5a5 5 0 0 1 10 0c0 3.3-5 8-5 8ZM8 8.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4Z",
  globe: `${CIRCLE}M2 8h12M8 2c1.8 1.6 2.6 3.6 2.6 6S9.8 12.4 8 14M8 2C6.2 3.6 5.4 5.6 5.4 8S6.2 12.4 8 14`,
  // money and payments
  card: "M1.5 4h13v8h-13zM1.5 6.8h13M4 9.8h3",
  contactless: "M5 5.5a4 4 0 0 1 0 5M7.5 4a6.2 6.2 0 0 1 0 8M10 2.5a8.5 8.5 0 0 1 0 11",
  banknote: "M1.5 4.5h13v7h-13zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM4 6.5v.1M12 9.4v.1",
  coins: "M6 10a4 4 0 1 1 0-8 4 4 0 0 1 0 8ZM10 6a4 4 0 1 1-4 4",
  transfer: "M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13",
  receipt: "M3.5 1.5h9v13l-1.5-1-1.5 1-1.5-1-1.5 1-1.5-1-1.5 1zM5.5 5h5M5.5 7.5h5M5.5 10h3",
  percent: "M12.5 3.5l-9 9M4.5 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM11.5 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  tag: "M2 2h5.5l6.5 6.5-5.5 5.5L2 7.5zM5 5h.1",
  chart: "M2.5 2.5v11h11M5.5 11V8M8.5 11V5M11.5 11V7",
  "trend-up": "M2 11.5 6 7.5l2.5 2.5L14 4.5M10.5 4.5H14V8",
  "trend-down": "M2 4.5 6 8.5l2.5-2.5L14 11.5M10.5 11.5H14V8",
  // devices and channels
  phone: "M4.5 1.5h7v13h-7zM7 12h2",
  laptop: "M3 3.5h10v7H3zM1.5 12.5h13",
  kiosk: "M4 1.5h8v8H4zM6 4h4M6 6.5h2.5M5.5 9.5 5 14.5h6l-.5-5",
  mail: "M1.5 3.5h13v9h-13zM1.5 4l6.5 5 6.5-5",
  chat: "M2 3h12v8H6.5L3.5 13.5V11H2z",
  link: "M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1",
  cloud: "M4.5 12.5h7a3 3 0 0 0 .4-6 4 4 0 0 0-7.7.9 2.6 2.6 0 0 0 .3 5.1Z",
  database: "M2.5 3.5c0-1.1 2.5-2 5.5-2s5.5.9 5.5 2-2.5 2-5.5 2-5.5-.9-5.5-2ZM2.5 3.5v9c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2v-9M2.5 8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2",
  robot: "M4 5.5h8v7H4zM8 5.5V3M8 2.4v.1M6.2 8.5v.1M9.8 8.5v.1M6.5 10.5h3M2.5 8v2M13.5 8v2",
  upload: "M8 11V2.5M4.5 6 8 2.5 11.5 6M3 13.5h10",
  // security and checks
  lock: "M4 7h8v6.5H4zM5.5 7V5a2.5 2.5 0 0 1 5 0v2M8 9.5V11",
  unlock: "M4 7h8v6.5H4zM5.5 7V5a2.5 2.5 0 0 1 4.8-1M8 9.5V11",
  shield: "M8 1.8 13 3.5v4c0 3.2-2.1 5.5-5 6.7-2.9-1.2-5-3.5-5-6.7v-4z",
  "shield-check": "M8 1.8 13 3.5v4c0 3.2-2.1 5.5-5 6.7-2.9-1.2-5-3.5-5-6.7v-4zM5.8 8l1.5 1.5 3-3",
  key: "M10 9.5a3.5 3.5 0 1 0-3.2-2.1L2 12.2V14h2v-1.5h1.5V11h1.4l1.2-1.2c.6.5 1.2.7 1.9.7ZM10.5 5.5v.1",
  eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8ZM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  search: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM10.3 10.3l3.2 3.2",
  scale: "M8 2v12M4.5 14h7M3 4.5h10M3 4.5 1.5 9a1.5 1.5 0 0 0 3 0L3 4.5M13 4.5 11.5 9a1.5 1.5 0 0 0 3 0L13 4.5",
  clipboard: "M5.5 2h5v2h-5zM5.5 3H3.5v11.5h9V3h-2M5.5 8.5l1.3 1.3L9.5 7M5.5 12h5",
  "check-circle": `${CIRCLE}M5.2 8.2l2 2 3.6-4`,
  "cross-circle": `${CIRCLE}M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4`,
  "question-circle": `${CIRCLE}M6.2 6.4a1.9 1.9 0 1 1 2.8 1.6c-.6.4-1 .7-1 1.5M8 11.4v.1`,
  alert: `${CIRCLE}M8 4.8v4M8 11.2v.1`,
  warning: "M8 2 14.5 13.5h-13zM8 6.5v3M8 11.5v.1",
  ban: `${CIRCLE}M3.8 3.8l8.4 8.4`,
  flag: "M3.5 14V2.5M3.5 3h8.5l-1.8 3 1.8 3H3.5",
  // things and time
  document: "M4 1.5h5l3 3v10H4zM9 1.5v3h3M6 8h4M6 10.5h4",
  folder: "M1.5 4v9h13V5.5H7.5L6 3.5H2a.5.5 0 0 0-.5.5Z",
  calendar: "M2.5 3.5h11v10h-11zM2.5 6.5h11M5 2v3M11 2v3",
  lightning: "M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z",
  truck: "M1.5 3.5h8v7h-8zM9.5 6h3l2 2.5v2h-5M5.75 12a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0ZM12.75 12a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z",
  car: "M2.5 10.5V8l1.5-3.5h8L13.5 8v2.5zM3 10.5v2h2v-2M11 10.5v2h2v-2M2.5 8h11M5 9.2v.1M11 9.2v.1",
  heart: "M8 13.5S2 10 2 5.8A3 3 0 0 1 8 4.5a3 3 0 0 1 6 1.3C14 10 8 13.5 8 13.5Z",
  leaf: "M3 13c0-6 4-9.5 10.5-10C13 9.5 9.5 13.5 3.5 13.5M3 13l5.5-5.5",
  sliders: "M2.5 4.5h11M2.5 8h11M2.5 11.5h11M5 3v3M10.5 6.5v3M7 10v3"
};
var ICONS = { ...UI_ICONS, ...CHOICE_ICONS };
var ICON_NAMES = [...Object.keys(CHOICE_ICONS), ...Object.keys(UI_ICONS).filter((n) => !(n in CHOICE_ICONS))];
var isIconName = (name) => typeof name === "string" && Object.prototype.hasOwnProperty.call(ICONS, name);

// ../wizard/src/blocks.ts
var BLOCK_KINDS = ["section", "note", "text", "quote", "picture"];
var NOTE_TONES = ["info", "caution", "positive"];
var BLOCK_KEYS = {
  section: ["section", "fields"],
  note: ["note", "tone"],
  text: ["text"],
  quote: ["quote", "source"],
  picture: ["picture", "alt", "caption"]
};
var isObj3 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var has3 = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function kindsOf(block) {
  return isObj3(block) ? BLOCK_KINDS.filter((k) => has3(block, k)) : [];
}
function textBlockOf(block) {
  const kinds = kindsOf(block);
  if (kinds.length !== 1) return null;
  const text = (v) => typeof v === "string" && v.trim() ? v : null;
  if (kinds[0] === "note" && text(block.note)) return { kind: "note", text: block.note, tone: NOTE_TONES.includes(block.tone) ? block.tone : "info" };
  if (kinds[0] === "text" && text(block.text)) return { kind: "text", text: block.text };
  if (kinds[0] === "quote" && text(block.quote)) return { kind: "quote", text: block.quote, ...text(block.source) ? { source: block.source } : {} };
  if (kinds[0] === "picture" && text(block.picture)) return { kind: "picture", file: block.picture.trim(), alt: typeof block.alt === "string" ? block.alt : "", ...text(block.caption) ? { caption: block.caption } : {} };
  return null;
}

// ../wizard/src/choices.ts
var CHOICE_DISPLAYS = ["list", "cards", "tiles", "chips", "segments", "dropdown"];
var TILES_MAX = 8;
var SEGMENTS_MAX = 4;
var SEGMENT_LABEL_MAX = 24;
function displayMisfit(display, choices) {
  const n = choices.labels.length;
  switch (display) {
    case "tiles":
      return n < 2 || n > TILES_MAX ? `Tiles are for 2 to ${TILES_MAX} choices, and there are ${n}.` : null;
    case "segments":
      if (choices.multiple) return "Segments are for one answer only.";
      if (n < 2 || n > SEGMENTS_MAX) return `Segments are for 2 to ${SEGMENTS_MAX} choices, and there are ${n}.`;
      {
        const long = choices.labels.find((l) => l.length > SEGMENT_LABEL_MAX);
        return long ? `Segments are for short labels (${SEGMENT_LABEL_MAX} characters or fewer), and "${long}" is longer.` : null;
      }
    case "dropdown":
      return choices.multiple ? "A dropdown is for one answer only." : null;
    default:
      return null;
  }
}
function choiceDisplay(wanted, choices) {
  if (typeof wanted !== "string" || !CHOICE_DISPLAYS.includes(wanted)) return "list";
  return displayMisfit(wanted, choices) ? "list" : wanted;
}

// ../wizard/src/format.ts
function singular(listName, typeName) {
  const fromName = (raw) => {
    if (!raw) return null;
    const words = raw.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_]+/g, " ").trim().toLowerCase();
    if (!/^[a-z][a-z ]*$/.test(words)) return null;
    const parts2 = words.split(" ");
    const last = parts2[parts2.length - 1];
    let one = null;
    if (/[^aeiou]ies$/.test(last) && last.length > 4) one = last.slice(0, -3) + "y";
    else if (/(sses|shes|ches|xes|zes)$/.test(last)) one = last.slice(0, -2);
    else if (/[^su]s$/.test(last) && !/(is|ss)$/.test(last) && last.length > 3) one = last.slice(0, -1);
    if (!one) return null;
    return [...parts2.slice(0, -1), one].join(" ");
  };
  const fromType = (raw) => {
    if (!raw) return null;
    const m = /^t(?:_|(?=[A-Z]))(.+)$/.exec(raw) ?? /^(.+?)(?:Type|_t)$/.exec(raw);
    if (!m) return null;
    const words = m[1].replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_]+/g, " ").trim().toLowerCase();
    return /^[a-z][a-z ]*$/.test(words) && !/(list|items|s)$/.test(words) ? words : null;
  };
  return fromName(listName) ?? fromType(typeName);
}
function templateFields(template) {
  return [...template.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1].trim());
}
var RANGE_WORDS = {
  hintFromTo: "From {min} to {max}",
  hintMoreLess: "More than {min}, less than {max}",
  hintMoreTo: "More than {min} to {max}",
  hintFromLess: "From {min}, less than {max}",
  hintOrMore: "{value} or more",
  hintMoreThan: "More than {value}",
  hintOrLess: "{value} or less",
  hintLessThan: "Less than {value}"
};
function rangeHint(allowed, words = {}) {
  const t = allowed?.trim();
  if (!t) return null;
  const say = (key, values) => fillWords(words[key] ?? RANGE_WORDS[key], values);
  const num2 = "(-?\\d+(?:\\.\\d+)?)";
  let m = new RegExp(`^([\\[(\\]])\\s*${num2}\\s*\\.\\.\\s*${num2}\\s*([\\])\\[])$`).exec(t);
  if (m) {
    const open = m[1] !== "[";
    const close = m[4] !== "]";
    return say(open ? close ? "hintMoreLess" : "hintMoreTo" : close ? "hintFromLess" : "hintFromTo", { min: m[2], max: m[3] });
  }
  m = new RegExp(`^(>=|>|<=|<)\\s*${num2}$`).exec(t);
  if (m) return say(m[1] === ">=" ? "hintOrMore" : m[1] === ">" ? "hintMoreThan" : m[1] === "<=" ? "hintOrLess" : "hintLessThan", { value: m[2] });
  return null;
}
function fillWords(text, values) {
  return text.replace(/\{([a-zA-Z]+)\}/g, (all, name) => Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : all);
}

// ../wizard/src/form.ts
var SIMPLE4 = {
  number: "number",
  string: "text",
  boolean: "boolean",
  date: "date",
  time: "time",
  "date and time": "datetime",
  dateTime: "datetime",
  "days and time duration": "duration",
  "years and months duration": "duration",
  dayTimeDuration: "duration",
  yearMonthDuration: "duration"
};
var has4 = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
var isObj4 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function parseAllowedValues(text) {
  if (!text || !text.trim()) return null;
  const parts2 = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted && ch === "\\") {
      current += ch + (text[++i] ?? "");
      continue;
    }
    if (ch === '"') quoted = !quoted;
    if (ch === "," && !quoted) {
      parts2.push(current);
      current = "";
    } else current += ch;
  }
  parts2.push(current);
  const out = [];
  for (const raw of parts2) {
    const p = raw.trim();
    if (/^"(?:[^"\\]|\\.)*"$/.test(p)) {
      try {
        out.push(JSON.parse(p));
      } catch {
        return null;
      }
    } else if (/^-?\d+(\.\d+)?$/.test(p)) {
      const digits = p.replace(/[-.]/g, "").replace(/^0+/, "").replace(/0+$/, "");
      out.push(digits.length > 15 ? p : Number(p));
    } else if (p === "true" || p === "false") out.push(p === "true");
    else return null;
  }
  return out.length ? out : null;
}
function pickDecision(model, sidecar, notes) {
  const decisions = model.drgElements.filter((e) => e.kind === "decision");
  const wanted = sidecar?.model?.decision;
  const named = wanted ? decisions.find((d) => d.name === wanted) ?? decisions.find((d) => d.id === wanted) : void 0;
  if (named) return named;
  const required = /* @__PURE__ */ new Set();
  for (const d of decisions) for (const r of d.informationRequirements ?? []) if (r.requiredDecision) required.add(r.requiredDecision);
  const tops = decisions.filter((d) => !required.has(d.id));
  const chosen = tops[0] ?? decisions[0];
  if (tops.length > 1) {
    notes.push(`The model has ${tops.length} top decisions (${tops.map((d) => `"${d.name}"`).join(", ")}). The wizard answers "${chosen.name}". Set "model.decision" in the sidecar to choose another one.`);
  }
  return chosen;
}
function typeIndex(engine2, model) {
  const types = /* @__PURE__ */ new Map();
  for (const t of engine2.importedTypes?.(model) ?? []) types.set(t.name, t);
  for (const t of model.itemDefinitions) types.set(t.name, t);
  return types;
}
function resolveType(types, def) {
  let list2 = !!def.isCollection;
  let allowed = def.allowedValues?.text ?? def.typeConstraint?.text;
  let components = def.components ?? [];
  let typeRef = def.typeRef;
  let description = def.description;
  for (let i = 0; i < 20 && typeRef && types.has(typeRef) && !components.length; i++) {
    const t = types.get(typeRef);
    list2 = list2 || t.isCollection;
    allowed = allowed ?? t.allowedValues?.text ?? t.typeConstraint?.text;
    components = t.components;
    description = description ?? t.description;
    typeRef = t.typeRef;
  }
  const values = parseAllowedValues(allowed);
  let kind = components.length ? "group" : typeRef && has4(SIMPLE4, typeRef) ? SIMPLE4[typeRef] : "any";
  if (kind !== "group" && values) kind = "choice";
  return { kind, typeRef, list: list2, allowed, values, components, description };
}
function buildFormPlan(engine2, model, sidecar) {
  const notes = [];
  const decision = pickDecision(model, sidecar, notes);
  const types = typeIndex(engine2, model);
  let stepRequired = false;
  const field = (name, path, def, copies2, fallbackLabel, depth = 0) => {
    const namedType = def.typeRef;
    const { kind, list: list2, allowed, values, components, description, typeRef: base } = resolveType(types, def);
    const copy = has4(copies2, path) ? copies2[path] : {};
    const out = {
      path,
      name,
      label: copy.label ?? def.label ?? fallbackLabel,
      kind,
      widget: "",
      list: list2,
      children: [],
      ...namedType ? { typeRef: namedType } : {},
      ...copy.help ?? description ? { help: copy.help ?? description } : {},
      ...copy.tip ? { tip: copy.tip } : {},
      ...copy.unit ? { unit: copy.unit } : {},
      ...copy.placeholder ? { placeholder: copy.placeholder } : {},
      ...typeof copy.required === "boolean" ? { required: copy.required } : {},
      ...typeof copy.showIf === "string" && copy.showIf.trim() ? { showIf: copy.showIf } : {},
      ...kind === "choice" && base === "number" ? { numeric: true } : {}
    };
    if (kind === "number" && !values) {
      const hint = rangeHint(allowed, labelsOf(sidecar));
      if (hint) out.hint = hint;
    }
    if (list2) {
      const one = copy.itemName ?? singular(name || fallbackLabel, namedType);
      if (one) out.itemName = one;
      if (copy.item && kind === "group") out.itemTemplate = copy.item;
    }
    if (kind === "choice") {
      out.choices = values.map((value) => {
        const own2 = has4(copy.choices, String(value)) ? copy.choices[String(value)] : void 0;
        const label = typeof own2 === "string" ? own2 : own2 && typeof own2 === "object" && typeof own2.label === "string" ? own2.label : String(value);
        const tip = own2 && typeof own2 === "object" && typeof own2.tip === "string" && own2.tip ? own2.tip : void 0;
        const icon2 = own2 && typeof own2 === "object" && typeof own2.icon === "string" && own2.icon ? own2.icon : void 0;
        const description2 = own2 && typeof own2 === "object" && typeof own2.description === "string" && own2.description.trim() ? own2.description : void 0;
        return { value, label, ...description2 ? { description: description2 } : {}, ...tip ? { tip } : {}, ...icon2 ? { icon: icon2 } : {} };
      });
    }
    if (kind === "group" && depth < 12) {
      out.children = components.map((c) => field(c.name, path === "value" ? c.name : `${path}.${c.name}`, c, copies2, sentence(c.name), depth + 1));
    }
    const fallback = kind === "choice" ? out.choices.length <= 5 ? "radio" : "select" : kind === "boolean" ? "toggle" : kind === "number" ? "number" : kind === "date" ? "date" : kind === "any" ? "textarea" : "text";
    const wanted = copy.widget;
    const fits = wanted && (kind === "choice" && (wanted === "radio" || wanted === "select") || kind === "boolean" && (wanted === "toggle" || wanted === "radio") || kind !== "choice" && kind !== "boolean" && kind !== "group" && ["textarea", "text", "number", "date"].includes(wanted));
    out.widget = fits ? wanted : fallback;
    if (kind === "choice" && !list2 && typeof copy.display === "string") {
      out.display = choiceDisplay(copy.display, { labels: out.choices.map((c) => c.label) });
      out.widget = out.display === "dropdown" ? "select" : "radio";
    }
    if (stepRequired && out.required === void 0 && kind !== "group" && !list2 && out.widget !== "toggle") out.required = true;
    return out;
  };
  const instance = engine2.createEngine(model);
  const inputs = instance.inputsOf(decision.id);
  const copies = sidecar?.steps ?? [];
  const byName = new Map(inputs.map((i) => [i.name, i]));
  const inputTitle = (input) => input.label ?? sentence(input.localName ?? input.name);
  const pathsOf = (root) => {
    const paths = [];
    const walk = (f) => {
      if (f.kind !== "group" || f.path !== "value") paths.push(f.path);
      f.children.forEach(walk);
    };
    walk(root);
    return paths;
  };
  const partOf = (input, fieldCopies2, label, only) => {
    const root = field("", "value", { typeRef: input.variable?.typeRef, description: input.description }, fieldCopies2, label);
    return { input: input.name, title: root.label, root, paths: pathsOf(root), ...only ? { only } : {} };
  };
  const copiesFor = (copy, input, names) => {
    const all = isObj4(copy.fields) ? copy.fields : {};
    if (!names) return all;
    const out = {};
    for (const [key, value] of Object.entries(all)) {
      if (ownerOf(key, names) !== input) continue;
      Object.defineProperty(out, key === input ? "value" : key.slice(input.length + 1), { value, enumerable: true, writable: true, configurable: true });
    }
    return out;
  };
  const whole = /* @__PURE__ */ new Set();
  const inParts = /* @__PURE__ */ new Set();
  const steps2 = [];
  const fieldCopies = /* @__PURE__ */ new Map();
  const page = (parts2, title, copy, copyIndex) => {
    const first = parts2[0];
    const key = parts2.length > 1 ? parts2.map((p) => p.input).join(" + ") : first.only ? `${first.input}: ${first.only.join(", ")}` : first.input;
    return {
      input: first.input,
      title,
      root: first.root,
      paths: first.paths,
      parts: parts2,
      key,
      ...copy?.intro ? { intro: copy.intro } : {},
      ...copy?.tip ? { tip: copy.tip } : {},
      ...copyIndex !== void 0 ? { copyIndex } : {},
      ...copy && Array.isArray(copy.blocks) ? { blocks: blocksOf(copy.blocks, parts2, Array.isArray(copy.inputs)) } : {}
    };
  };
  copies.forEach((copy, copyIndex) => {
    if (!isObj4(copy)) return;
    const several = Array.isArray(copy.inputs);
    const names = several ? [...new Set(copy.inputs.filter((n) => typeof n === "string"))] : typeof copy.input === "string" ? [copy.input] : [];
    const only = !several && Array.isArray(copy.only) ? [...new Set(copy.only.filter((n) => typeof n === "string"))] : void 0;
    const found = names.map((n) => byName.get(n)).filter((i) => !!i && !whole.has(i.name) && (only ? true : !inParts.has(i.name)));
    if (!found.length) return;
    stepRequired = copy.required === true;
    const titles = found.map(inputTitle);
    const parts2 = found.map((input, i) => {
      const own2 = copiesFor(copy, input.name, several ? names : null);
      fieldCopies.set(input.name, { ...fieldCopies.get(input.name), ...own2 });
      const label = several ? titles.indexOf(titles[i]) !== titles.lastIndexOf(titles[i]) ? input.name : titles[i] : copy.title ?? titles[i];
      if (only) inParts.add(input.name);
      else whole.add(input.name);
      return partOf(input, own2, label, only);
    });
    steps2.push(page(parts2, copy.title ?? parts2.map((p) => p.title).join(" \xB7 "), copy, copyIndex));
  });
  for (const input of inputs) {
    if (whole.has(input.name) || inParts.has(input.name)) continue;
    stepRequired = false;
    const title = inputTitle(input);
    steps2.push(page([partOf(input, {}, title)], title, null));
  }
  stepRequired = false;
  const planInputs = inputs.map((input) => {
    const one = steps2.find((st) => st.parts.length === 1 && !st.parts[0].only && st.input === input.name);
    return partOf(input, fieldCopies.get(input.name) ?? {}, one ? one.title : inputTitle(input));
  });
  return { decision: { id: decision.id, name: decision.name, ...decision.question ? { question: decision.question } : {} }, modelName: typeof model.name === "string" ? model.name.trim() : "", steps: steps2, inputs: planInputs, notes };
}
function sectionFieldOf(name, parts2, several) {
  const owner = several ? ownerOf(name, parts2.map((p) => p.input)) : parts2[0]?.input;
  const part = parts2.find((p) => p.input === owner);
  if (!part) return null;
  const rest = several ? name.slice(part.input.length + 1) : name;
  if (part.root.kind === "group" && !part.root.list) {
    const field = part.root.children.find((c) => c.name === rest);
    if (!field || part.only && !part.only.includes(field.name)) return null;
    return { input: part.input, field, segments: [field.name] };
  }
  const whole = rest === "value" || several && !rest;
  return whole ? { input: part.input, field: part.root, segments: [] } : null;
}
var showIfOf = (copy) => typeof copy.showIf === "string" && copy.showIf.trim() ? { showIf: copy.showIf } : {};
function blocksOf(copies, parts2, several) {
  const used = /* @__PURE__ */ new Set();
  const out = [];
  for (const copy of copies) {
    if (!isObj4(copy)) continue;
    const kinds = kindsOf(copy);
    if (kinds.length === 1 && kinds[0] === "section" && typeof copy.section === "string") {
      const fields = [];
      for (const name of Array.isArray(copy.fields) ? copy.fields : []) {
        const f = typeof name === "string" ? sectionFieldOf(name, parts2, several) : null;
        const key = f ? `${f.input}\0${f.segments.join(".")}` : "";
        if (!f || used.has(key)) continue;
        used.add(key);
        fields.push(f);
      }
      out.push({ kind: "section", title: copy.section, fields, ...showIfOf(copy) });
      continue;
    }
    const text = textBlockOf(copy);
    if (text) out.push({ ...text, ...showIfOf(copy) });
  }
  return out;
}
function ownerOf(key, names) {
  let best = null;
  for (const name of names) if ((key === name || key.startsWith(`${name}.`)) && (!best || name.length > best.length)) best = name;
  return best;
}
function sentence(name) {
  const s = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_]+/g, " ").trim();
  if (!s) return name;
  return s[0].toUpperCase() + (s === s.toUpperCase() ? s.slice(1) : s.slice(1).replace(/ ([A-Z])(?=[a-z])/g, (_, c) => ` ${c.toLowerCase()}`));
}
var HIDDEN = Object.freeze({});
var GONE = Object.freeze({});
function fieldNames(plan) {
  const out = /* @__PURE__ */ new Set();
  const walk = (f) => {
    if (f.name) out.add(f.name);
    f.children.forEach(walk);
  };
  for (const p of plan.inputs) walk(p.root);
  return [...out];
}

// ../wizard/src/md.ts
function safeHref(raw) {
  const href2 = raw.trim();
  if (!/^(https?:\/\/|mailto:)/i.test(href2)) return null;
  if (/[\s\u0000-\u001f]/.test(href2)) return null;
  return href2;
}
function readLink(s, i) {
  let depth = 0;
  let j = i;
  for (; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "[") depth++;
    else if (s[j] === "]" && --depth === 0) break;
  }
  if (j >= s.length || s[j + 1] !== "(") return null;
  const text = s.slice(i + 1, j);
  let k = j + 2;
  depth = 1;
  for (; k < s.length; k++) {
    if (s[k] === "(") depth++;
    else if (s[k] === ")" && --depth === 0) break;
    else if (/\s/.test(s[k]) && s[k] !== " ") return null;
  }
  if (k >= s.length) return null;
  const href2 = s.slice(j + 2, k).trim().replace(/^<(.*)>$/, "$1");
  if (!href2) return null;
  return { text, href: href2, end: k + 1 };
}
function linksIn(text) {
  const out = [];
  const s = String(text ?? "");
  for (let i = s.indexOf("["); i >= 0; i = s.indexOf("[", i + 1)) {
    if (s[i - 1] === "\\") continue;
    const link = readLink(s, i);
    if (link) out.push({ href: link.href, safe: safeHref(link.href) !== null });
  }
  return out;
}

// ../wizard/src/theme.ts
var LAYOUTS = ["card", "focus", "document", "conversation"];
var THEME_MODES = ["light", "dark", "auto"];
var SURFACES = ["sand", "white"];
var DENSITIES = ["comfortable", "compact"];
var MAX_CORNERS = 16;
var DARK_PAGE = "#0E1A22";
var DARK_PAPER = "#16252F";
var MIN_CONTRAST = 4.5;
function parseHex(text) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!m) return null;
  const h2 = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h2.slice(i, i + 2), 16));
}
function luminance(c) {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
var WHITE = [255, 255, 255];
function accentProblem(text) {
  const c = parseHex(text);
  if (!c) return `"${text}" is not a colour. Write it as #RRGGBB or #RGB, for example "#0077A4", in quotes.`;
  const ratio = contrast(c, WHITE);
  if (ratio < MIN_CONTRAST) {
    return `The accent ${text} is too light: white text on it has a contrast of ${(Math.floor(ratio * 100) / 100).toFixed(2)} to 1, and it must be ${MIN_CONTRAST} to 1 or more. Use a darker colour.`;
  }
  return null;
}
var FONT_NAME = /^[\p{L}\p{N} _-]{1,64}$/u;
function fontProblem(name) {
  return FONT_NAME.test(name) ? null : `"${name}" is not a font name the page can use. Use only letters, digits, spaces, hyphens and underscores, for example "Segoe UI".`;
}
function pageCss(look) {
  const mode = look?.theme?.mode;
  const white = look?.theme?.surface === "white";
  const dark = `html,body{background:${white ? DARK_PAPER : DARK_PAGE};color-scheme:dark}`;
  if (mode === "dark") return `@media screen{${dark}}`;
  const light = white ? "html,body{background:#fff}" : "";
  return mode === "auto" ? `${light}@media screen and (prefers-color-scheme:dark){${dark}}` : light;
}

// ../wizard/src/version.ts
var WIZARD_VERSION = "1.16.0";

// ../wizard/src/submit.ts
var SUBMIT_TIMEOUT_MIN_MS = 1e3;
var SUBMIT_TIMEOUT_MAX_MS = 6e5;
function isTargetOrigin(text) {
  return text === "*" || originOf(text) !== null;
}
function originOf(text) {
  if (!/^https?:\/\/[^\s/?#@]+$/i.test(text)) return null;
  try {
    const origin = new URL(text).origin;
    return /^https?:\/\//.test(origin) ? origin : null;
  } catch {
    return null;
  }
}
var isTimeout = (value) => typeof value === "number" && Number.isInteger(value) && value >= SUBMIT_TIMEOUT_MIN_MS && value <= SUBMIT_TIMEOUT_MAX_MS;

// ../wizard/src/validate.ts
var NO_PLACE = Object.freeze({ line: 0, column: 0 });
var FIELD_NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
var CONTROLS = ["single", "multiple-or-exclusive", "number", "date", "text", "yesno"];
var TYPED_KEYS = { unit: ["number"], placeholder: ["number", "date", "text"], min: ["number", "date"], max: ["number", "date"], multiline: ["text"] };
var LABEL_SOURCES = ["candidateKinds", "gateLabels", "candidates"];
var BASIC_LABEL_SOURCES = ["itemLabels"];
var CONTRACTS = ["review", "basic"];
var REVIEW_ONLY_KEYS = ["candidateKinds", "gateLabels", "gateGuidance", "recoveryGuidance"];
var GATE_STATES = ["met", "mitigated", "failed", "unknown", "waiting", "skipped"];
var ROUTE_TEXTS = ["here", "notApproved", "empty", "compared", "preferred", "mitigation"];
var ROUTE_KEYS_NOT_USED = ["title", "boundary", "nodes"];
var PRESENTATION_TEXTS = ["title", "intro", "disclaimer", "helpDisclosure", "whyTitle", "sourceLabel", "conditionsTitle", "back", "restart"];
var ADR_LISTS = ["decisionContext", "tradeOffReview", "deliveryReview", "governanceReview", "sources"];
var EXPORT_ACTIONS = ["print", "download-markdown", "copy", "submit", "copy-confluence"];
var GUIDED_KEYS = [
  "schemaVersion",
  "mode",
  "contentVersion",
  "model",
  "presentation",
  "replay",
  "questions",
  "candidateKinds",
  "gateLabels",
  "gateGuidance",
  "recoveryGuidance",
  "results",
  "trace",
  "routeMap",
  "export",
  "adr",
  "formalHandoff",
  "labels",
  "language",
  "navigation",
  "glossary",
  "look",
  "itemLabels"
];
var GUIDED_PROGRESS = ["parts", "answers", "model", "none"];
var FORM_KEYS = ["schemaVersion", "mode", "contentVersion", "model", "presentation", "steps", "results", "record", "export", "labels", "language", "navigation", "glossary", "look"];
var TONES = ["positive", "caution", "negative", "neutral"];
var WIDGETS = ["radio", "select", "toggle", "textarea", "number", "text", "date"];
var RECORD_SECTIONS = ["result", "reasons", "inputs", "problems"];
var isObj5 = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var has5 = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
var quote = (items) => items.map((s) => `"${s}"`).join(", ");
var join = (path, key) => path ? `${path}.${key}` : key;
var Check = class {
  constructor(positions) {
    this.positions = positions;
    this.problems = [];
  }
  add(severity, path, message) {
    let pos;
    for (let p = path; this.positions && !pos; p = p.replace(/(\.[^.[\]]+|\[\d+\])$/, "")) {
      pos = this.positions.get(p);
      if (!/[.[]/.test(p)) break;
    }
    if (pos && pos.line === 0) pos = void 0;
    else pos ??= this.positions?.get("");
    this.problems.push({ severity, path, message, ...pos ? { line: pos.line, column: pos.column } : {} });
  }
  error(path, message) {
    this.add("error", path, message);
  }
  warn(path, message) {
    this.add("warning", path, message);
  }
  /** A required or optional non-empty text. */
  text(o, key, path, required = true) {
    const p = join(path, key);
    if (!has5(o, key) || o[key] === void 0) {
      if (required) this.error(p, `"${key}" is missing. Add a text.`);
      return void 0;
    }
    const v = o[key];
    if (typeof v !== "string") {
      this.error(p, `"${key}" must be text, but it is ${describe2(v)}. If you mean text, put it in quotes.`);
      return void 0;
    }
    if (!v.trim()) {
      this.error(p, `"${key}" is empty. Add a text.`);
      return void 0;
    }
    return v;
  }
  /** A required or optional map. */
  map(o, key, path, required = true) {
    const p = join(path, key);
    if (!has5(o, key) || o[key] === void 0) {
      if (required) this.error(p, `"${key}" is missing. Add a map (key: value lines).`);
      return void 0;
    }
    if (!isObj5(o[key])) {
      this.error(p, `"${key}" must be a map (key: value lines), but it is ${describe2(o[key])}.`);
      return void 0;
    }
    return o[key];
  }
  /** A map where every value is a non-empty text. */
  textMap(o, key, path, required = true) {
    const m = this.map(o, key, path, required);
    if (!m) return void 0;
    for (const k of Object.keys(m)) this.text(m, k, join(path, key));
    return m;
  }
  /** A list of non-empty texts with at least one entry. */
  textList(o, key, path, required = true) {
    const p = join(path, key);
    if (!has5(o, key) || o[key] === void 0) {
      if (required) this.error(p, `"${key}" is missing. Add a list with at least one text.`);
      return void 0;
    }
    const v = o[key];
    if (!Array.isArray(v)) {
      this.error(p, `"${key}" must be a list, but it is ${describe2(v)}.`);
      return void 0;
    }
    if (!v.length) this.error(p, `"${key}" is an empty list. Add at least one text, or remove the key.`);
    v.forEach((x, i) => {
      if (typeof x !== "string" || !x.trim()) this.error(`${p}[${i}]`, `Entry ${i + 1} of "${key}" must be a non-empty text, but it is ${describe2(x)}.`);
    });
    return v;
  }
  /** A "?" tip: a text in the small part of Markdown. A link that is not safe to open is only words. */
  tip(o, path) {
    return this.rich(o, "tip", path, false);
  }
  /** A help text in the small part of Markdown. A link that is not safe to open gives a warning. */
  rich(o, key, path, required = true) {
    const text = this.text(o, key, path, required);
    this.links(text, join(path, key));
    return text;
  }
  links(text, path) {
    for (const link of linksIn(text ?? "")) {
      if (!link.safe) this.warn(path, `The link to "${link.href}" does not open: a link must start with https://, http:// or mailto:. The page shows only its words.`);
    }
  }
  /**
   * The blocks of a form step or of a guided question. Each block is a map with one kind key: `section`
   * (form steps), `note`, `text`, `quote` or `picture`. Guided blocks can have `place`.
   */
  blocks(o, path, form) {
    if (!has5(o, "blocks")) return;
    const p = join(path, "blocks");
    if (!Array.isArray(o.blocks)) return this.error(p, `"blocks" must be a list, but it is ${describe2(o.blocks)}.`);
    const kinds = form ? BLOCK_KINDS : BLOCK_KINDS.filter((k) => k !== "section");
    o.blocks.forEach((b, i) => {
      const bp = `${p}[${i}]`;
      if (!isObj5(b)) return this.error(bp, `A block must be a map with one of ${kinds.join(", ")}, but it is ${describe2(b)}.`);
      const found = kindsOf(b);
      if (!found.length) return this.error(bp, `A block needs one of the keys ${kinds.join(", ")}.`);
      if (found.length > 1) return this.error(bp, `A block has one of the keys ${kinds.join(", ")}, but this one has ${found.join(" and ")}. Make a block for each.`);
      const kind = found[0];
      if (kind === "section" && !form) return this.error(`${bp}.section`, 'A section is for the steps of a form. A question shows its choices; use "note", "text", "quote" or "picture" here.');
      if (kind === "section") {
        this.text(b, "section", bp);
        const fields = this.textList(b, "fields", bp, false);
        (fields ?? []).forEach((f, k) => {
          if (typeof f === "string" && fields.indexOf(f) !== k) this.error(`${bp}.fields[${k}]`, `"${f}" is in "fields" two times.`);
        });
      } else if (kind === "quote") {
        this.rich(b, "quote", bp);
        this.text(b, "source", bp, false);
      } else if (kind === "picture") {
        const file = this.text(b, "picture", bp);
        const problem = file === void 0 ? null : imageNameProblem(file);
        if (problem) this.error(`${bp}.picture`, problem);
        if (!has5(b, "alt")) this.error(`${bp}.alt`, 'A picture needs "alt": a short text that says what the picture shows, for people who cannot see it.');
        else this.text(b, "alt", bp);
        this.text(b, "caption", bp, false);
      } else this.rich(b, kind, bp);
      if (kind === "note" && has5(b, "tone") && !NOTE_TONES.includes(b.tone)) this.error(`${bp}.tone`, `"${String(b.tone)}" is not a tone of a note. Use ${NOTE_TONES.join(", ")}.`);
      const more = form ? ["showIf"] : ["place"];
      if (!form && has5(b, "place") && b.place !== "above" && b.place !== "below") this.error(`${bp}.place`, `"place" must be above or below, but it is ${describe2(b.place)}.`);
      if (form) this.text(b, "showIf", bp, false);
      this.unknownKeys(b, [...BLOCK_KEYS[kind], ...more], bp);
    });
  }
  /** Warns about keys that the wizard does not use. */
  unknownKeys(o, known2, path) {
    for (const k of Object.keys(o)) if (!known2.includes(k)) this.warn(join(path, k), `"${k}" is not a known key here, so it is not used. Known keys: ${known2.join(", ")}.`);
  }
};
function describe2(v) {
  if (v === null) return "empty (null)";
  if (Array.isArray(v)) return "a list";
  if (typeof v === "object") return "a map";
  if (typeof v === "string") return v ? `the text "${v}"` : "an empty text";
  if (typeof v === "boolean") return `the Boolean ${v}`;
  return `the ${typeof v} ${String(v)}`;
}
function fieldNameProblem(name) {
  if (typeof name !== "string" || !name) return "It must be a text.";
  if (RESERVED_NAMES.includes(name)) return `"${name}" is a reserved object name and is not allowed.`;
  if (!FIELD_NAME.test(name)) return `"${name}" is not a plain field name. Start with a letter and use only letters, digits and underscores (no dots, spaces or hyphens).`;
  return null;
}
function validateSidecarShape(data, positions) {
  const c = new Check(positions);
  if (!isObj5(data)) {
    c.error("", `The sidecar must be a map of keys (schemaVersion, model, ...), but it is ${describe2(data)}.`);
    return { mode: "form", problems: c.problems };
  }
  if (has5(data, "mode") && data.mode !== "guided" && data.mode !== "form") c.error("mode", `"mode" must be guided or form, but it is ${describe2(data.mode)}.`);
  const mode = modeOf(data);
  if (mode === "guided") guidedShape(data, c);
  else formShape(data, c);
  return { mode, problems: c.problems };
}
function guidedShape(d, c) {
  c.unknownKeys(d, GUIDED_KEYS, "");
  if (d.schemaVersion !== 1) c.error("schemaVersion", `"schemaVersion" must be the integer 1 (without quotes), but it is ${has5(d, "schemaVersion") ? describe2(d.schemaVersion) : "missing"}.`);
  c.text(d, "contentVersion", "", false);
  const model = c.map(d, "model", "");
  const contract = model && typeof model.contract === "string" && CONTRACTS.includes(model.contract) ? model.contract : "review";
  const basic = contract === "basic";
  if (model) {
    if (has5(model, "contract") && (typeof model.contract !== "string" || !CONTRACTS.includes(model.contract))) {
      c.error("model.contract", `"contract" must be review or basic, but it is ${describe2(model.contract)}.`);
    }
    const file = c.text(model, "file", "model");
    if (file && /[\\/]/.test(file)) c.error("model.file", `"file" must be the file name only, without a folder: "${file.split(/[\\/]/).pop()}".`);
    const spec = c.text(model, "specification", "model");
    if (spec && spec !== "OMG DMN 1.6") c.error("model.specification", `"specification" must be 'OMG DMN 1.6', but it is "${spec}".`);
    c.text(model, "version", "model");
    const intake = c.text(model, "intakeDecision", "model");
    const input = c.text(model, "intakeInput", "model");
    if (input && fieldNameProblem(input)) c.error("model.intakeInput", `"intakeInput" is not a valid name. ${fieldNameProblem(input)}`);
    const formal = c.text(model, "formalDecision", "model", !basic);
    if (intake && formal && intake === formal) c.error("model.formalDecision", `"formalDecision" must name a different decision than "intakeDecision" ("${intake}").`);
    if (has5(model, "formalInputs")) c.textList(model, "formalInputs", "model");
  }
  const pres = c.map(d, "presentation", "");
  if (pres) for (const k of PRESENTATION_TEXTS) c.text(pres, k, "presentation", k === "title");
  const replay = c.map(d, "replay", "");
  if (replay) {
    const initial = c.map(replay, "initial", "replay");
    if (initial) {
      if (!basic && (!Array.isArray(initial.candidates) || initial.candidates.length)) c.error("replay.initial.candidates", '"replay.initial" must include "candidates: []" (an empty list).');
      for (const k of Object.keys(initial)) {
        const why = fieldNameProblem(k);
        if (why) c.error(`replay.initial.${k}`, `The start value "${k}" is not a valid field name. ${why}`);
      }
    }
  }
  if (basic) {
    for (const k of REVIEW_ONLY_KEYS) if (has5(d, k)) c.warn(k, `"${k}" is for the contract review (designs and checks). With "contract: basic" it is not used. Remove it, or use "itemLabels" for the labels of the loop items.`);
  }
  const itemLabels = c.textMap(d, "itemLabels", "", false);
  if (itemLabels && !basic) c.warn("itemLabels", '"itemLabels" is for the contract basic (the loop items of "question.item"). With the contract review it is not used. Add "contract: basic" to "model", or use "candidateKinds" and "gateLabels".');
  for (const id of Object.keys(itemLabels ?? {})) if (RESERVED_NAMES.includes(id)) c.error(`itemLabels.${id}`, `"${id}" is a reserved object name and cannot be an item ID.`);
  const kinds = c.textMap(d, "candidateKinds", "", false);
  const gateLabels = c.textMap(d, "gateLabels", "", false);
  for (const id of Object.keys(gateLabels ?? {})) if (RESERVED_NAMES.includes(id)) c.error(`gateLabels.${id}`, `"${id}" is a reserved object name and cannot be a check ID.`);
  const guidance = c.map(d, "gateGuidance", "", false);
  let usesRecovery = false;
  if (guidance) {
    for (const id of Object.keys(guidance)) {
      const p = `gateGuidance.${id}`;
      if (!gateLabels || !has5(gateLabels, id)) c.error(p, `The check "${id}" has guidance but no label. Add "${id}" to "gateLabels" too.`);
      const g = c.map(guidance, id, "gateGuidance");
      if (!g) continue;
      whyBlock(g, p, c);
      for (const k of ["check", "evidence"]) c.rich(g, k, p);
      c.text(g, "source", p);
      if (has5(g, "conditions")) c.textList(g, "conditions", p);
      if (has5(g, "recovery") && typeof g.recovery !== "boolean") c.error(`${p}.recovery`, `"recovery" must be true or false (without quotes), but it is ${describe2(g.recovery)}.`);
      if (g.recovery === true) usesRecovery = true;
    }
  }
  for (const id of Object.keys(gateLabels ?? {})) {
    if (!guidance || !has5(guidance, id)) c.error(`gateLabels.${id}`, `The check "${id}" has a label but no guidance. Add "${id}" to "gateGuidance" too.`);
  }
  const recovery = c.map(d, "recoveryGuidance", "", false);
  if (recovery) for (const k of ["check", "evidence", "source"]) c.text(recovery, k, "recoveryGuidance");
  else if (usesRecovery && !has5(d, "recoveryGuidance")) c.error("recoveryGuidance", 'A check uses "recovery: true", so "recoveryGuidance" is needed. Add it with "check", "evidence" and "source".');
  const questions = c.map(d, "questions", "");
  if (questions) {
    if (!Object.keys(questions).length) c.error("questions", '"questions" is empty. Add at least one question.');
    for (const key of Object.keys(questions)) questionShape(questions, key, { kinds, gateLabels, itemLabels, basic, yesNo: labelsOf(d) }, c);
  }
  if (has5(d, "navigation")) guidedNavigation(d, questions, c);
  const results = c.map(d, "results", "");
  let actions = [];
  if (results) {
    actions = Object.keys(results).filter((k) => !RESULT_RESERVED_KEYS.includes(k));
    if (!actions.length) c.error("results", '"results" has no terminal action. Add at least one, with "title" and "next".');
    for (const a of actions) {
      const r = c.map(results, a, "results");
      if (!r) continue;
      c.text(r, "title", `results.${a}`);
      c.rich(r, "next", `results.${a}`);
      c.tip(r, `results.${a}`);
      if (a === "ASK") c.error("results.ASK", '"ASK" is the action for a question. It cannot be a result.');
    }
    c.textMap(results, "reasons", "results", false);
    c.textMap(results, "openItems", "results", false);
  }
  const trace = c.map(d, "trace", "", false);
  if (trace) {
    for (const k of ["inProgressTitle", "resultTitle", "boundary"]) c.text(trace, k, "trace");
    const states = c.map(trace, "gateStates", "trace");
    if (states) {
      for (const k of GATE_STATES) c.text(states, k, "trace.gateStates");
      c.unknownKeys(states, GATE_STATES, "trace.gateStates");
    }
    const reasons = c.textMap(trace, "routeReasons", "trace", false);
    for (const a of Object.keys(reasons ?? {})) {
      if (results && !actions.includes(a)) c.error(`trace.routeReasons.${a}`, `"${a}" is not a terminal action in "results". The actions are: ${quote(actions)}.`);
    }
  }
  const routeMap = c.map(d, "routeMap", "", false);
  if (routeMap) {
    for (const k of ROUTE_TEXTS) c.text(routeMap, k, "routeMap");
    for (const k of ROUTE_KEYS_NOT_USED) {
      if (has5(routeMap, k)) c.warn(`routeMap.${k}`, `"${k}" is not used: the route outline takes its parts from "stage" of the questions, and its notes from "trace". Remove it.`);
    }
    c.unknownKeys(routeMap, [...ROUTE_TEXTS, ...ROUTE_KEYS_NOT_USED], "routeMap");
  }
  const exp = c.map(d, "export", "", false);
  if (exp) exportShape(exp, c, true);
  const adr = c.map(d, "adr", "", false);
  if (adr) {
    c.text(adr, "scopeBoundary", "adr");
    for (const k of ADR_LISTS) c.textList(adr, k, "adr");
    const route = c.map(adr, "routeActions", "adr", false);
    for (const a of Object.keys(route ?? {})) {
      if (results && !actions.includes(a)) c.error(`adr.routeActions.${a}`, `"${a}" is not a terminal action in "results". The actions are: ${quote(actions)}.`);
      c.textList(route, a, "adr.routeActions");
    }
  }
  wordsShape(d, c, true);
  glossaryShape(d, c);
  lookShape(d, c, true);
}
var HELP_PLACES = ["inline", "tips", "panel"];
var FIELD_LAYOUTS = ["columns", "single"];
var COLUMNS_WARN_FROM = 8;
function lookShape(d, c, guided) {
  const look = c.map(d, "look", "", false);
  if (!look) return;
  c.unknownKeys(look, ["layout", "help", "density", "fields", "theme", "logo"], "look");
  const layout = c.text(look, "layout", "look", false);
  if (layout && !LAYOUTS.includes(layout)) c.error("look.layout", `"${layout}" is not a layout. Use ${LAYOUTS.join(", ")}.`);
  const help = c.text(look, "help", "look", false);
  if (help && !HELP_PLACES.includes(help)) c.error("look.help", `"${help}" is not a place for the help. Use inline, tips or panel.`);
  if (help === "panel" && !guided) c.warn("look.help", 'The help panel is for guided wizards. A form shows the help in the page, as with "inline". Use "tips" to put the help of the fields into their "?" tips.');
  else if (help === "panel" && (layout === "focus" || layout === "document" || layout === "conversation")) c.warn("look.help", `The help panel is for the card layout. With the layout ${layout}, the help is in the page, as with "inline".`);
  if (layout === "conversation" && !guided) c.warn("look.layout", "The layout conversation is for guided wizards. A form shows as with the layout card. Use card, focus or document.");
  const nav = d.navigation;
  if (layout === "document" && nav && typeof nav === "object" && !Array.isArray(nav) && has5(nav, "style")) {
    const style = nav.style;
    if (guided) c.warn("navigation.style", 'The document layout shows all the parts in the page, so "style" has no effect. Remove it, or use the layout card or focus.');
    else if (style !== "none") c.warn("navigation.style", `The document layout shows the steps in the page, so "style: ${String(style)}" has no effect. Use "none" to show only the steps that are done and the step on the page. Or use the layout card or focus.`);
  }
  if (layout === "conversation" && guided && nav && typeof nav === "object" && !Array.isArray(nav) && has5(nav, "style")) {
    c.warn("navigation.style", 'The conversation layout shows the answers as a log, not as an outline, so "style" has no effect. Remove it, or use the layout card or focus.');
  }
  const density = c.text(look, "density", "look", false);
  if (density && !DENSITIES.includes(density)) c.error("look.density", `"${density}" is not a density. Use comfortable or compact.`);
  const fields = c.text(look, "fields", "look", false);
  if (fields && !FIELD_LAYOUTS.includes(fields)) c.error("look.fields", `"${fields}" is not a way to put the fields. Use columns or single.`);
  else if (fields && guided) c.warn("look.fields", 'The fields are for forms. A guided wizard has one question on each page, so "fields" has no effect. Remove it.');
  themeShape(look, c);
  logoShape(look, c);
}
function logoShape(look, c) {
  if (!has5(look, "logo")) return;
  const logo = look.logo;
  let file;
  let path = "look.logo";
  if (typeof logo === "string") file = c.text(look, "logo", "look");
  else if (isObj5(logo)) {
    path = "look.logo.file";
    file = c.text(logo, "file", "look.logo");
    c.text(logo, "alt", "look.logo", false);
    c.unknownKeys(logo, ["file", "alt"], "look.logo");
  } else return c.error("look.logo", `"logo" must be a picture file next to the sidecar, for example logo.svg, or a map with "file" and "alt", but it is ${describe2(logo)}.`);
  const problem = file === void 0 ? null : imageNameProblem(file);
  if (problem) c.error(path, problem);
}
function themeShape(look, c) {
  const theme = c.map(look, "theme", "look", false);
  if (!theme) return;
  const p = "look.theme";
  c.unknownKeys(theme, ["mode", "accent", "surface", "corners", "font"], p);
  const mode = c.text(theme, "mode", p, false);
  if (mode && !THEME_MODES.includes(mode)) c.error(`${p}.mode`, `"${mode}" is not a mode. Use light, dark or auto.`);
  if (has5(theme, "accent") && theme.accent === null) {
    c.error(`${p}.accent`, 'The accent is empty. In YAML, "#" starts a comment: put the colour in quotes, for example accent: "#0077A4".');
  } else {
    const accent = c.text(theme, "accent", p, false);
    const problem = accent === void 0 ? null : accentProblem(accent);
    if (problem) c.error(`${p}.accent`, problem);
  }
  const surface = c.text(theme, "surface", p, false);
  if (surface && !SURFACES.includes(surface)) c.error(`${p}.surface`, `"${surface}" is not a surface. Use sand or white.`);
  if (has5(theme, "corners") && theme.corners !== void 0) {
    const v = theme.corners;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > MAX_CORNERS) c.error(`${p}.corners`, `"corners" must be a whole number of pixels from 0 to ${MAX_CORNERS}, but it is ${describe2(v)}.`);
  }
  if (has5(theme, "font") && theme.font !== void 0) {
    const v = theme.font;
    const list2 = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [v];
    if (Array.isArray(v) && !v.length) c.error(`${p}.font`, '"font" is an empty list. Give one or more font names, or remove the key.');
    list2.forEach((name, i) => {
      const at = Array.isArray(v) ? `${p}.font[${i}]` : `${p}.font`;
      if (typeof name === "string" && !name.trim()) c.error(at, "A font name is empty. Remove the extra comma, or write a name.");
      else if (typeof name !== "string") c.error(at, `A font name must be a text, but it is ${describe2(name)}.`);
      else {
        const problem = fontProblem(name.trim());
        if (problem) c.error(at, problem);
      }
    });
  }
}
function glossaryShape(d, c) {
  const g = c.map(d, "glossary", "", false);
  if (!g) return;
  const seen = /* @__PURE__ */ new Map();
  const name = (n, term, path) => {
    const k = n.trim().replace(/\s+/g, " ").toLowerCase();
    const other = seen.get(k);
    if (other !== void 0) c.error(path, other === term ? `"${n}" is two times in the entry "${term}".` : `"${n}" is already in the glossary, in the entry "${other}". A word can mark only one entry.`);
    else seen.set(k, term);
  };
  for (const term of Object.keys(g)) {
    const p = `glossary.${term}`;
    if (!term.trim()) {
      c.error(p, "A term of the glossary is empty. Write the term as the key.");
      continue;
    }
    name(term, term, p);
    const v = g[term];
    if (typeof v === "string") {
      if (!v.trim()) c.error(p, `The meaning of "${term}" is empty. Add a text.`);
      c.links(v, p);
    } else if (isObj5(v)) {
      c.rich(v, "text", p);
      c.text(v, "source", p, false);
      c.textList(v, "also", p, false)?.forEach((a, i) => typeof a === "string" && a.trim() && name(a, term, `${p}.also[${i}]`));
      c.unknownKeys(v, ["text", "source", "also"], p);
    } else c.error(p, `An entry of the glossary must be a text, or a map with "text", "source" and "also", but it is ${describe2(v)}.`);
  }
}
function wordsShape(d, c, guided) {
  const language = c.text(d, "language", "", false);
  if (language) {
    const code = language.trim().toLowerCase().split(/[-_]/)[0];
    if (code !== "en" && languageOf({ language }) === "en") {
      c.warn("language", `There is no word list for the language "${language}", so the built-in words are English. The languages are: ${Object.keys(LANGUAGES).join(", ")}. Use "labels" for words in another language.`);
    }
  }
  const labels = c.map(d, "labels", "", false);
  for (const k of Object.keys(labels ?? {})) {
    if (guided && labels[k] === "" && LABELS_THAT_CAN_BE_EMPTY.includes(k)) continue;
    c.text(labels, k, "labels");
  }
}
function exportShape(exp, c, required) {
  const p = "export.explicitActions";
  if (!has5(exp, "explicitActions")) {
    if (required) c.error(p, '"explicitActions" is missing. Add a list, for example [print, download-markdown]. Use [] for no extra actions.');
    return;
  }
  const list2 = exp.explicitActions;
  if (!Array.isArray(list2)) return c.error(p, `"explicitActions" must be a list, but it is ${describe2(list2)}.`);
  list2.forEach((a, i) => {
    if (typeof a !== "string") c.error(`${p}[${i}]`, `Entry ${i + 1} of "explicitActions" must be text, but it is ${describe2(a)}.`);
    else if (!EXPORT_ACTIONS.includes(a)) c.warn(`${p}[${i}]`, `"${a}" is not a known export action, so it does nothing. Known actions: ${EXPORT_ACTIONS.join(", ")}.`);
  });
  submitShape(exp, list2.includes("submit"), c);
}
function submitShape(exp, asked, c) {
  const p = "export.submit";
  if (!has5(exp, "submit") || exp.submit === void 0) {
    if (asked) c.error(p, `"explicitActions" has submit, but "export.submit" is missing. Add it with "targetOrigin": the origin of the page that embeds the wizard (for example https://example.sharepoint.com), or '*' for any page.`);
    return;
  }
  const submit = c.map(exp, "submit", "export");
  if (!submit) return;
  if (!asked) c.warn(p, '"export.submit" is set, but "explicitActions" does not have submit, so there is no Submit button. Add submit to the list.');
  const origin = c.text(submit, "targetOrigin", p);
  if (origin !== void 0 && !isTargetOrigin(origin.trim())) c.error(`${p}.targetOrigin`, `"targetOrigin" must be an origin such as https://example.sharepoint.com (no path after the host), or '*' for any page. It is ${JSON.stringify(origin)}.`);
  c.text(submit, "label", p, false);
  if (has5(submit, "timeoutMs") && !isTimeout(submit.timeoutMs)) c.error(`${p}.timeoutMs`, `"timeoutMs" must be a whole number of milliseconds from ${SUBMIT_TIMEOUT_MIN_MS} to ${SUBMIT_TIMEOUT_MAX_MS} (one second to ten minutes), but it is ${describe2(submit.timeoutMs)}.`);
  c.unknownKeys(submit, ["targetOrigin", "label", "timeoutMs"], p);
}
function whyBlock(o, path, c) {
  const why = c.map(o, "why", path);
  if (!why) return;
  c.rich(why, "matters", `${path}.why`);
  c.rich(why, "strategy", `${path}.why`);
}
function questionShape(questions, key, maps, c) {
  const p = `questions.${key}`;
  const q = c.map(questions, key, "questions");
  if (!q) return;
  for (const k of ["stage", "title"]) c.text(q, k, p);
  c.text(q, "source", p, false);
  c.rich(q, "help", p, false);
  if (has5(q, "why")) whyBlock(q, p, c);
  const control = c.text(q, "control", p);
  if (control && !CONTROLS.includes(control)) c.error(`${p}.control`, `"${control}" is not a control. Use single, multiple-or-exclusive, number, date, text or yesno.`);
  const typed2 = control === "number" || control === "date" || control === "text";
  typedKeys(q, p, control, c);
  if (has5(q, "bind")) bindShape(q.bind, `${p}.bind`, c, maps.basic);
  else c.error(`${p}.bind`, '"bind" is missing. Say where the answer goes, for example {op: set, field: myField}.');
  const fixedIds = /* @__PURE__ */ new Map();
  for (const source of ["choices", "extraChoices"]) {
    const m = c.map(q, source, p, false);
    if (!m) continue;
    for (const id of Object.keys(m)) {
      const cp = `${p}.${source}.${id}`;
      if (fixedIds.has(id)) c.error(cp, `The option ID "${id}" is used in both "choices" and "extraChoices". Option IDs must be unique.`);
      fixedIds.set(id, source);
      choiceShape(m[id], cp, c, maps.basic);
    }
  }
  let dynamicIds;
  if (has5(q, "choicesFrom")) {
    if (q.choicesFrom !== "question.optionIds") c.error(`${p}.choicesFrom`, `"choicesFrom" must be question.optionIds, but it is ${describe2(q.choicesFrom)}.`);
    const from = c.text(q, "labelsFrom", p);
    const sources = maps.basic ? BASIC_LABEL_SOURCES : LABEL_SOURCES;
    if (from && !sources.includes(from)) {
      c.error(`${p}.labelsFrom`, maps.basic && LABEL_SOURCES.includes(from) ? `"${from}" is for the contract review. With "contract: basic" the labels of the options of the model are in "itemLabels": use "labelsFrom: itemLabels".` : `"labelsFrom" must be ${sources.length > 1 ? `one of ${sources.join(", ")}` : sources[0]}, but it is "${from}".`);
    }
    if (from === "itemLabels") dynamicIds = Object.keys(maps.itemLabels ?? {});
    if (from === "candidateKinds") {
      if (!maps.kinds) c.error(`${p}.labelsFrom`, 'This question takes its labels from "candidateKinds", but the sidecar has no "candidateKinds" map.');
      dynamicIds = Object.keys(maps.kinds ?? {});
    }
    if (from === "gateLabels") {
      if (!maps.gateLabels) c.error(`${p}.labelsFrom`, 'This question takes its labels from "gateLabels", but the sidecar has no "gateLabels" map.');
      dynamicIds = Object.keys(maps.gateLabels ?? {});
    }
  } else if (has5(q, "labelsFrom")) {
    c.error(`${p}.labelsFrom`, '"labelsFrom" is only used together with "choicesFrom: question.optionIds". Add "choicesFrom" or remove "labelsFrom".');
  }
  for (const id of dynamicIds ?? []) {
    if (fixedIds.has(id)) c.error(`${p}.${fixedIds.get(id)}.${id}`, `The option ID "${id}" is also an ID in "${q.labelsFrom}", which the model can offer here. Option IDs must be unique across "choices", the model's options and "extraChoices".`);
  }
  if (typed2 || control === "yesno") {
    const own2 = control === "yesno" ? "has the answers Yes and No" : "has no options: the user writes the answer";
    for (const k of ["choices", "choicesFrom"]) if (has5(q, k)) c.error(`${p}.${k}`, `The control ${control} ${own2}. Remove "${k}". Other answers, such as "Not sure yet", go in "extraChoices".`);
    if (control === "yesno") {
      for (const id of ["yes", "no"]) if (fixedIds.get(id) === "extraChoices") c.error(`${p}.extraChoices.${id}`, `"${id}" is the ID of the built-in answer ${id === "yes" ? "Yes" : "No"} of the control yesno. Use another ID.`);
    }
  } else if (!fixedIds.size && !has5(q, "choicesFrom")) c.error(p, 'This question has no options. Add "choices", or "choicesFrom: question.optionIds" with "labelsFrom".');
  if (control === "multiple-or-exclusive" && !has5(q, "choicesFrom")) {
    c.error(`${p}.control`, 'The control multiple-or-exclusive needs options from the model. Add "choicesFrom: question.optionIds" with "labelsFrom", or use the control single.');
  }
  if (typed2 && has5(q, "bind") && isObj5(q.bind) && q.bind.op !== void 0 && ["setConstant", "addCandidate"].includes(q.bind.op)) {
    c.error(`${p}.bind.op`, `The binding "${String(q.bind.op)}" cannot take the value that the user writes. With the control ${control} use set${maps.basic ? " or setMapValue" : ", setCandidate or setCandidateMapValue"}.`);
  }
  if (typed2 && has5(q, "display")) c.warn(`${p}.display`, `"display" is not used with the control ${control}: the answer is a box. Remove it.`);
  else displayShape(q, p, c, {
    multiple: control === "multiple-or-exclusive",
    // the labels are known when all options are fixed; with more answers the display is for the options of the model
    labels: !has5(q, "choicesFrom") && control !== "multiple-or-exclusive" ? [...control === "yesno" ? [maps.yesNo.yes, maps.yesNo.no] : [], ...["choices", "extraChoices"].flatMap((k) => isObj5(q[k]) ? Object.values(q[k]) : []).map((ch) => typeof ch === "string" ? ch : isObj5(ch) && typeof ch.label === "string" ? ch.label : "")] : null,
    choices: ["choices", "extraChoices"].flatMap((k) => isObj5(q[k]) ? Object.entries(q[k]).map(([id, ch]) => ({ path: `${p}.${k}.${id}`, choice: ch, model: false })) : [])
  });
  const guidance = c.map(q, "guidance", p, false);
  if (guidance) {
    if (has5(guidance, "consider")) c.textList(guidance, "consider", `${p}.guidance`);
    c.text(guidance, "example", `${p}.guidance`, false);
    c.unknownKeys(guidance, ["consider", "example"], `${p}.guidance`);
  }
  if (maps.basic) {
    for (const k of ["helpByGate", "displayContext", "comparisonGuidance"]) if (has5(q, k)) c.warn(`${p}.${k}`, `"${k}" is for the contract review (designs and checks). With "contract: basic" it is not used. Remove it.`);
  }
  const helpByGate = c.textMap(q, "helpByGate", p, false);
  for (const id of Object.keys(helpByGate ?? {})) {
    if (!maps.gateLabels || !has5(maps.gateLabels, id)) c.error(`${p}.helpByGate.${id}`, `"${id}" is not a check in "gateLabels".`);
  }
  if (has5(q, "displayContext")) {
    const list2 = q.displayContext;
    if (!Array.isArray(list2) || list2.some((x) => x !== "comparisonLenses")) c.error(`${p}.displayContext`, '"displayContext" must be the list [comparisonLenses]. No other context can be shown.');
  }
  c.textMap(q, "comparisonGuidance", p, false);
  c.text(q, "mapLabel", p, false);
  c.tip(q, p);
  c.blocks(q, p, false);
  if (has5(q, "mapSection")) c.warn(`${p}.mapSection`, '"mapSection" is not used: the route outline puts each answer in the part of its "stage". Remove it.');
  placeholders(q, p, c, maps.basic);
  c.unknownKeys(
    q,
    ["stage", "title", "control", "bind", "why", "source", "help", "tip", "guidance", "helpByGate", "displayContext", "comparisonGuidance", "mapLabel", "mapSection", "choices", "choicesFrom", "labelsFrom", "extraChoices", "display", "blocks", ...Object.keys(TYPED_KEYS)],
    p
  );
}
function typedKeys(q, p, control, c) {
  for (const [k, controls] of Object.entries(TYPED_KEYS)) {
    if (!has5(q, k)) continue;
    if (!control || !controls.includes(control)) {
      c.error(`${p}.${k}`, `"${k}" is for the control${controls.length > 1 ? "s" : ""} ${controls.join(", ").replace(/, ([^,]*)$/, " and $1")}${control ? `, not for ${control}` : ""}. Remove it or change the control.`);
      continue;
    }
    if (k === "unit" || k === "placeholder") c.text(q, k, p);
    if (k === "multiline" && typeof q[k] !== "boolean") c.error(`${p}.${k}`, `"multiline" must be true or false, but it is ${describe2(q[k])}.`);
    if ((k === "min" || k === "max") && control === "number" && (typeof q[k] !== "number" || !Number.isFinite(q[k]))) c.error(`${p}.${k}`, `"${k}" must be a number, but it is ${describe2(q[k])}.`);
    if ((k === "min" || k === "max") && control === "date" && !isDateValue(q[k])) {
      c.error(`${p}.${k}`, `"${k}" must be a date written as YYYY-MM-DD in quotes, for example '2026-01-31', but it is ${describe2(q[k])}.`);
    }
  }
  const ok = (v) => control === "number" ? typeof v === "number" && Number.isFinite(v) : control === "date" && isDateValue(v);
  if (ok(q.min) && ok(q.max) && q.min > q.max) c.error(`${p}.min`, `"min" (${String(q.min)}) is after "max" (${String(q.max)}). No answer can fit.`);
}
function choiceShape(choice, path, c, basic) {
  if (typeof choice === "string") {
    if (!choice.trim()) c.error(path, "The label of this option is empty.");
    return;
  }
  if (!isObj5(choice)) return c.error(path, `An option must be a label (text) or a map with "label", but it is ${describe2(choice)}.`);
  c.text(choice, "label", path);
  c.text(choice, "description", path, false);
  c.tip(choice, path);
  iconShape(choice, path, c);
  if (has5(choice, "bind")) bindShape(choice.bind, `${path}.bind`, c, basic);
  c.unknownKeys(choice, ["label", "description", "tip", "icon", "value", "bind"], path);
}
function iconShape(choice, path, c) {
  const name = c.text(choice, "icon", path, false);
  if (name === void 0) return;
  if (isImageFile(name)) {
    const problem = imageNameProblem(name);
    if (problem) c.error(`${path}.icon`, problem);
  } else if (!isIconName(name)) c.error(`${path}.icon`, `"${name}" is not a built-in icon or a picture file (.png, .svg, .jpg, .webp or .gif). The icons are: ${ICON_NAMES.join(", ")}.`);
}
function displayShape(o, path, c, about) {
  const display = about.checked ? o.display : c.text(o, "display", path, false);
  if (display === void 0) return;
  if (!CHOICE_DISPLAYS.includes(display)) {
    c.error(`${path}.display`, `"${display}" is not a display. Use one of: ${CHOICE_DISPLAYS.join(", ")}.`);
    return;
  }
  const d = display;
  const misfit2 = about.multiple ? displayMisfit(d, { labels: ["a", "b"], multiple: true }) : about.labels ? displayMisfit(d, { labels: about.labels }) : null;
  if (misfit2) c.warn(`${path}.display`, `${misfit2} The page shows the choices as a list.`);
  if (misfit2 || d !== "segments" && d !== "dropdown" && d !== "chips") return;
  for (const { path: cp, choice } of about.choices) {
    if (!isObj5(choice)) continue;
    if (d !== "chips" && typeof choice.tip === "string") c.warn(`${cp}.tip`, `A tip on a choice does not show with the display ${d}. Put the text in the tip of the question or the field, or use another display.`);
    if (d !== "chips" && typeof choice.icon === "string") c.warn(`${cp}.icon`, `An icon does not show with the display ${d}. Use cards, tiles, chips or list.`);
    if (typeof choice.description === "string") c.warn(`${cp}.description`, `A description does not show with the display ${d}. Use cards, tiles or list, or put the text in a tip.`);
  }
}
function guidedNavigation(d, questions, c) {
  const nav = c.map(d, "navigation", "");
  if (!nav) return;
  c.unknownKeys(nav, ["style", "progress", "parts"], "navigation");
  const style = c.text(nav, "style", "navigation", false);
  if (style && !GUIDED_NAV_STYLES.includes(style)) c.error("navigation.style", `"${style}" is not a style of a guided wizard. Use ${GUIDED_NAV_STYLES.join(", ")}.`);
  const progress = c.text(nav, "progress", "navigation", false);
  if (progress && !GUIDED_PROGRESS.includes(progress)) c.error("navigation.progress", `"${progress}" is not a progress of a guided wizard. Use ${GUIDED_PROGRESS.join(", ")}.`);
  if (!has5(nav, "parts")) return;
  const parts2 = nav.parts;
  if (!Array.isArray(parts2) || !parts2.length) return c.error("navigation.parts", `"parts" must be a list with at least one part, but it is ${describe2(parts2)}.`);
  const defs = Object.values(questions ?? {}).filter(isObj5);
  const stages = [];
  for (const q of defs) if (typeof q.stage === "string" && !stages.includes(q.stage)) stages.push(q.stage);
  const placed = /* @__PURE__ */ new Map();
  const titles = /* @__PURE__ */ new Set();
  let repeats = 0;
  parts2.forEach((part, i) => {
    const p = `navigation.parts[${i}]`;
    if (!isObj5(part)) return c.error(p, `A part must be a map with "title" and "stages", but it is ${describe2(part)}.`);
    c.unknownKeys(part, ["title", "stages", "repeat"], p);
    const title = c.text(part, "title", p);
    if (title !== void 0) {
      if (titles.has(title)) c.error(`${p}.title`, `The title "${title}" is already the title of another part. Give each part its own title.`);
      titles.add(title);
    }
    const own2 = c.textList(part, "stages", p) ?? [];
    for (const [j, stage] of own2.entries()) {
      if (questions && !stages.includes(stage)) c.error(`${p}.stages[${j}]`, `"${stage}" is not a stage of a question. The stages are: ${quote(stages)}.`);
      else if (placed.has(stage)) c.error(`${p}.stages[${j}]`, `The stage "${stage}" is already in the part "${placed.get(stage)}". A stage can be in one part only.`);
      else placed.set(stage, title ?? String(i + 1));
    }
    if (!has5(part, "repeat")) return;
    repeats++;
    const repeat = c.map(part, "repeat", p);
    if (!repeat) return;
    c.unknownKeys(repeat, ["title", "display"], `${p}.repeat`);
    const display = c.text(repeat, "display", `${p}.repeat`, false);
    if (display !== void 0 && !REPEAT_DISPLAYS.includes(display)) c.error(`${p}.repeat.display`, `"${display}" is not a display of the designs. Use outline or hub.`);
    const itemTitle = c.text(repeat, "title", `${p}.repeat`, false);
    for (const [, name] of (itemTitle ?? "").matchAll(/\{([^{}\s]*)\}/g)) {
      if (name !== "kind" && name !== "id") c.warn(`${p}.repeat.title`, `"{${name}}" is not filled in: the title of a design can use only {kind} and {id}.`);
    }
    const adds = defs.some((q) => own2.includes(q.stage) && [q.bind, ...["choices", "extraChoices"].flatMap((k) => (isObj5(q[k]) ? Object.values(q[k]) : []).map((ch) => isObj5(ch) ? ch.bind : void 0))].some((b) => isObj5(b) && b.op === "addCandidate"));
    if (questions && !adds) c.warn(`${p}.repeat`, `No question of the part "${title ?? i + 1}" adds a design (addCandidate), so the designs are not in this part. Put "repeat" on the part that adds them.`);
  });
  if (repeats > 1) c.error("navigation.parts", 'Only one part can have "repeat": the designs are one loop.');
  for (const stage of stages) if (!placed.has(stage)) c.error("navigation.parts", `The stage "${stage}" is in no part. Add it to the "stages" of a part.`);
}
function placeholders(q, p, c, basic) {
  const ops = [isObj5(q.bind) ? q.bind.op : void 0];
  for (const k of ["choices", "extraChoices"]) {
    if (isObj5(q[k])) {
      for (const ch of Object.values(q[k])) if (isObj5(ch) && isObj5(ch.bind)) ops.push(ch.bind.op);
    }
  }
  if (basic) {
    for (const key of ["title", "mapLabel", "tip"]) {
      const text = q[key];
      if (typeof text !== "string") continue;
      for (const [, name] of text.matchAll(/\{([^{}\s]*)\}/g)) {
        if (name !== "item") c.warn(`${p}.${key}`, `"{${name}}" is not filled in: with "contract: basic" a question text can use only {item}.`);
        else if (!ops.includes("setMapValue")) c.warn(`${p}.${key}`, '"{item}" needs a question that writes an answer for a loop item (setMapValue). The model can ask this question with no item: then the page shows the word "Item".');
      }
    }
    return;
  }
  const hasDesign = ops.some((op) => op === "setCandidate" || op === "setCandidateMapValue");
  const hasCheck = ops.includes("setCandidateMapValue");
  for (const key of ["title", "mapLabel", "tip"]) {
    const text = q[key];
    if (typeof text !== "string") continue;
    for (const [, name] of text.matchAll(/\{([^{}\s]*)\}/g)) {
      if (name !== "design" && name !== "check") c.warn(`${p}.${key}`, `"{${name}}" is not filled in: a question text can use only {design} and {check}.`);
      else if (name === "design" && !hasDesign) c.warn(`${p}.${key}`, '"{design}" needs a question that writes to a design (setCandidate or setCandidateMapValue). The model can ask this question with no design: then the page shows the word "Design".');
      else if (name === "check" && !hasCheck) c.warn(`${p}.${key}`, '"{check}" needs a question that writes an answer for a check (setCandidateMapValue). The model can ask this question with no check: then the page shows the word "Check".');
    }
  }
}
function bindShape(bind, path, c, basic = false) {
  if (!isObj5(bind)) return c.error(path, `"bind" must be a map such as {op: set, field: myField}, but it is ${describe2(bind)}.`);
  const op = bind.op;
  const field = (forbidden) => {
    if (!has5(bind, "field")) return c.error(`${path}.field`, `The binding "${op}" needs "field": the name of the field to write.`);
    const why = fieldNameProblem(bind.field);
    if (why) return c.error(`${path}.field`, `"field" is not a valid field name. ${why}`);
    if (forbidden.includes(bind.field)) c.error(`${path}.field`, `The field "${bind.field}" is managed by the guide and cannot be written by "${op}". Use another field name.`);
  };
  const only = (keys) => {
    for (const k of Object.keys(bind)) if (!keys.includes(k)) c.error(`${path}.${k}`, `The binding "${op}" does not use "${k}". It uses: ${keys.join(", ")}.`);
  };
  const REVIEW_OPS = ["addCandidate", "setCandidate", "setCandidateMapValue"];
  if (basic && typeof op === "string" && REVIEW_OPS.includes(op)) {
    return c.error(`${path}.op`, `The binding "${op}" is for the designs of the contract review. With "contract: basic" use set, setConstant or setMapValue (an answer for the loop item "question.item").`);
  }
  if (!basic && op === "setMapValue") {
    return c.error(`${path}.op`, 'The binding "setMapValue" is for the loop items of the contract basic. Add "contract: basic" to "model", or use setCandidateMapValue for a check of a design.');
  }
  const managed = basic ? [] : ["candidates"];
  switch (op) {
    case "set":
      field(managed);
      only(["op", "field"]);
      break;
    case "setConstant":
      field(managed);
      if (!has5(bind, "value")) c.error(`${path}.value`, 'The binding "setConstant" needs "value": the constant to write.');
      only(["op", "field", "value"]);
      break;
    case "addCandidate":
      if (bind.list !== "candidates") c.error(`${path}.list`, `The binding "addCandidate" needs "list: candidates"${has5(bind, "list") ? `, but "list" is ${describe2(bind.list)}` : ""}.`);
      if (!Array.isArray(bind.fields) || bind.fields.length !== 2 || bind.fields[0] !== "candidateId" || bind.fields[1] !== "kind") {
        c.error(`${path}.fields`, 'The binding "addCandidate" needs "fields: [candidateId, kind]".');
      }
      only(["op", "list", "fields"]);
      break;
    case "setCandidate":
      field(["candidateId"]);
      only(["op", "field"]);
      break;
    case "setCandidateMapValue":
      field(["candidateId", "kind"]);
      if (bind.keyFrom !== "question.gateId") c.error(`${path}.keyFrom`, `The binding "setCandidateMapValue" needs "keyFrom: question.gateId"${has5(bind, "keyFrom") ? `, but "keyFrom" is ${describe2(bind.keyFrom)}` : ""}.`);
      only(["op", "field", "keyFrom"]);
      break;
    case "setMapValue":
      field([]);
      if (bind.keyFrom !== "question.item") c.error(`${path}.keyFrom`, `The binding "setMapValue" needs "keyFrom: question.item"${has5(bind, "keyFrom") ? `, but "keyFrom" is ${describe2(bind.keyFrom)}` : ""}.`);
      only(["op", "field", "keyFrom"]);
      break;
    default:
      c.error(`${path}.op`, `${has5(bind, "op") ? `"${String(op)}" is not a binding operation` : '"op" is missing'}. Use ${basic ? "set, setConstant or setMapValue" : "set, setConstant, addCandidate, setCandidate or setCandidateMapValue"}.`);
  }
}
function formShape(d, c) {
  c.unknownKeys(d, FORM_KEYS, "");
  if (has5(d, "schemaVersion") && d.schemaVersion !== 1) c.error("schemaVersion", `"schemaVersion" must be the integer 1 (without quotes), but it is ${describe2(d.schemaVersion)}.`);
  c.text(d, "contentVersion", "", false);
  const model = c.map(d, "model", "", false);
  if (model) {
    const file = c.text(model, "file", "model", false);
    if (file && /[\\/]/.test(file)) c.error("model.file", `"file" must be the file name only, without a folder: "${file.split(/[\\/]/).pop()}".`);
    c.text(model, "decision", "model", false);
    c.text(model, "version", "model", false);
    c.unknownKeys(model, ["file", "decision", "version", "specification"], "model");
  }
  const nav = c.map(d, "navigation", "", false);
  if (nav) {
    c.unknownKeys(nav, ["style", "progress"], "navigation");
    const style = c.text(nav, "style", "navigation", false);
    if (style === "steps") c.error("navigation.style", '"steps" is now "tabs": the steps as tabs above the card, with what was entered. Use tabs (the default), columns, overview, outline or none.');
    else if (style && !FORM_NAV_STYLES.includes(style)) c.error("navigation.style", `"${style}" is not a style of a form. Use ${FORM_NAV_STYLES.join(", ")}.`);
    const progress = c.text(nav, "progress", "navigation", false);
    if (progress && !["steps", "none"].includes(progress)) c.error("navigation.progress", `"${progress}" is not a progress of a form. Use steps or none.`);
  }
  const pres = c.map(d, "presentation", "", false);
  if (pres) {
    const keys = ["title", "intro", "disclaimer", "back", "restart", "next", "showResult", "start"];
    for (const k of keys) c.text(pres, k, "presentation", false);
    c.unknownKeys(pres, keys, "presentation");
  }
  if (has5(d, "steps")) {
    if (!Array.isArray(d.steps)) c.error("steps", `"steps" must be a list, but it is ${describe2(d.steps)}.`);
    else {
      const whole = /* @__PURE__ */ new Map();
      const parts2 = /* @__PURE__ */ new Map();
      d.steps.forEach((s, i) => {
        const p = `steps[${i}]`;
        if (!isObj5(s)) return c.error(p, `A step must be a map with "input" (or "inputs"), but it is ${describe2(s)}.`);
        let names = [];
        if (has5(s, "inputs")) {
          if (has5(s, "input")) c.error(`${p}.input`, 'A step has "input" or "inputs", not both. Put all its inputs in "inputs".');
          const list2 = c.textList(s, "inputs", p);
          names = (list2 ?? []).filter((n) => typeof n === "string" && n.trim());
          names.forEach((n, k) => {
            if (names.indexOf(n) !== k) c.error(`${p}.inputs[${k}]`, `The input "${n}" is in "inputs" two times.`);
          });
          if (has5(s, "only")) c.error(`${p}.only`, '"only" is for a step with one "input". On a step with "inputs", each input shows all its fields.');
        } else {
          const input2 = c.text(s, "input", p);
          if (input2) names = [input2];
        }
        const only = !has5(s, "inputs") && has5(s, "only") ? c.textList(s, "only", p) : void 0;
        const input = names.length === 1 ? names[0] : null;
        if (only && input) {
          const own2 = parts2.get(input) ?? /* @__PURE__ */ new Map();
          only.forEach((f, k) => {
            if (typeof f !== "string") return;
            if (own2.has(f)) c.error(`${p}.only[${k}]`, own2.get(f) === i ? `"${f}" is in "only" two times.` : `The field "${f}" of "${input}" is on two steps: steps[${own2.get(f)}] and this one.`);
            else own2.set(f, i);
          });
          parts2.set(input, own2);
          if (whole.has(input)) c.error(`${p}.only`, `The input "${input}" has a step of its own (steps[${whole.get(input)}]), so it cannot also be on a step with "only". Use "only" on each step that shows a part of it.`);
        } else {
          for (const n of [...new Set(names)]) {
            const at = has5(s, "inputs") ? `${p}.inputs` : `${p}.input`;
            if (whole.has(n)) c.error(at, `The input "${n}" is on two steps. Put each input on one step, or use "only" to put a part of it on each step.`);
            else if (parts2.has(n)) c.error(at, `The input "${n}" is on a step with "only", so it cannot also be on a step of its own. Use "only" on each step that shows a part of it.`);
            else whole.set(n, i);
          }
        }
        c.text(s, "title", p, false);
        c.rich(s, "intro", p, false);
        c.tip(s, p);
        if (has5(s, "required") && typeof s.required !== "boolean") c.error(`${p}.required`, `"required" must be true or false, but it is ${describe2(s.required)}.`);
        const fields = c.map(s, "fields", p, false);
        for (const f of Object.keys(fields ?? {})) {
          const fp = `${p}.fields.${f}`;
          const copy = c.map(fields, f, `${p}.fields`);
          if (!copy) continue;
          for (const k of ["label", "unit", "placeholder", "item", "itemName", "showIf"]) c.text(copy, k, fp, false);
          c.rich(copy, "help", fp, false);
          c.tip(copy, fp);
          if (has5(copy, "required") && typeof copy.required !== "boolean") c.error(`${fp}.required`, `"required" must be true or false, but it is ${describe2(copy.required)}.`);
          if (typeof copy.item === "string" && !/\{[^{}]+\}/.test(copy.item)) c.error(`${fp}.item`, `"item" needs a field name in braces, for example "{id} \xB7 {kind}", but it is "${copy.item}".`);
          const widget = c.text(copy, "widget", fp, false);
          if (widget && !WIDGETS.includes(widget)) c.error(`${fp}.widget`, `"${widget}" is not a widget. Use one of: ${WIDGETS.join(", ")}.`);
          const choices = c.map(copy, "choices", fp, false);
          for (const v of Object.keys(choices ?? {})) {
            const cp = `${fp}.choices.${v}`;
            const one = choices[v];
            if (typeof one === "string") {
              if (!one.trim()) c.error(cp, `The label of the choice "${v}" is empty. Add a text.`);
            } else if (isObj5(one)) {
              c.text(one, "label", cp, false);
              c.text(one, "description", cp, false);
              c.tip(one, cp);
              iconShape(one, cp, c);
              c.unknownKeys(one, ["label", "description", "tip", "icon"], cp);
            } else c.error(cp, `A choice must be a label (text) or a map with one or more of "label", "description", "tip" and "icon", but it is ${describe2(one)}.`);
          }
          const display = c.text(copy, "display", fp, false);
          if (display && !CHOICE_DISPLAYS.includes(display)) c.error(`${fp}.display`, `"${display}" is not a display. Use one of: ${CHOICE_DISPLAYS.join(", ")}.`);
          if (display && widget && CHOICE_DISPLAYS.includes(display)) c.warn(`${fp}.widget`, `"display" wins over "widget" for the choices. Remove "widget: ${widget}".`);
          c.unknownKeys(copy, ["label", "help", "tip", "unit", "placeholder", "widget", "display", "choices", "item", "itemName", "required", "showIf"], fp);
        }
        c.blocks(s, p, true);
        c.unknownKeys(s, ["input", "inputs", "only", "title", "intro", "tip", "required", "fields", "blocks"], p);
      });
    }
  }
  const results = c.map(d, "results", "", false);
  if (results) {
    const copy = (o, key, path) => {
      const r = c.map(o, key, path);
      if (!r) return;
      const p = join(path, key);
      const tone = c.text(r, "tone", p, false);
      if (tone && !TONES.includes(tone)) c.error(`${p}.tone`, `"${tone}" is not a tone. Use one of: ${TONES.join(", ")}.`);
      c.text(r, "title", p, false);
      c.rich(r, "message", p, false);
      c.tip(r, p);
      c.unknownKeys(r, ["tone", "title", "message", "tip"], p);
    };
    c.text(results, "title", "results", false);
    c.text(results, "reasonsTitle", "results", false);
    const values = c.map(results, "values", "results", false);
    for (const k of Object.keys(values ?? {})) copy(values, k, "results.values");
    if (has5(results, "default")) copy(results, "default", "results");
    const decisions = c.map(results, "decisions", "results", false);
    for (const k of Object.keys(decisions ?? {})) {
      const dd = c.map(decisions, k, "results.decisions");
      if (!dd) continue;
      c.text(dd, "label", `results.decisions.${k}`, false);
      if (has5(dd, "hide") && typeof dd.hide !== "boolean") c.error(`results.decisions.${k}.hide`, `"hide" must be true or false, but it is ${describe2(dd.hide)}.`);
    }
    for (const k of ["why", "headline"]) {
      if (!has5(results, k)) continue;
      const list2 = results[k];
      if (!Array.isArray(list2)) {
        c.error(`results.${k}`, `"${k}" must be a list of names, but it is ${describe2(list2)}.`);
        continue;
      }
      const seen = /* @__PURE__ */ new Set();
      list2.forEach((name, i) => {
        if (typeof name !== "string" || !name.trim()) c.error(`results.${k}[${i}]`, `An entry of "${k}" must be a name (text), but it is ${describe2(name)}.`);
        else if (seen.has(name)) c.error(`results.${k}[${i}]`, `"${name}" is in "${k}" two times.`);
        seen.add(name);
      });
    }
    const format = c.map(results, "format", "results", false);
    for (const k of Object.keys(format ?? {})) {
      const f = c.map(format, k, "results.format");
      if (!f) continue;
      const fp = `results.format.${k}`;
      if (has5(f, "decimals") && !(typeof f.decimals === "number" && Number.isInteger(f.decimals) && f.decimals >= 0 && f.decimals <= 10)) c.error(`${fp}.decimals`, `"decimals" must be a whole number from 0 to 10, but it is ${describe2(f.decimals)}.`);
      c.text(f, "unit", fp, false);
      if (!has5(f, "decimals") && !has5(f, "unit")) c.error(fp, 'A number format needs "decimals" or "unit".');
      c.unknownKeys(f, ["decimals", "unit"], fp);
    }
    c.textMap(results, "fields", "results", false);
    c.unknownKeys(results, ["title", "values", "default", "reasonsTitle", "decisions", "why", "headline", "format", "fields"], "results");
  }
  const record = c.map(d, "record", "", false);
  if (record) {
    c.text(record, "title", "record", false);
    c.text(record, "note", "record", false);
    if (has5(record, "sections")) {
      const list2 = record.sections;
      if (!Array.isArray(list2)) c.error("record.sections", `"sections" must be a list, but it is ${describe2(list2)}.`);
      else list2.forEach((s, i) => {
        if (!RECORD_SECTIONS.includes(s)) c.error(`record.sections[${i}]`, `${describe2(s)} is not a record section. Use: ${RECORD_SECTIONS.join(", ")}.`);
      });
    }
    c.unknownKeys(record, ["title", "sections", "note"], "record");
  }
  const exp = c.map(d, "export", "", false);
  if (exp) exportShape(exp, c, false);
  wordsShape(d, c, false);
  glossaryShape(d, c);
  lookShape(d, c, false);
}
var baseName = (path) => path.split(/[\\/]/).pop() ?? path;
function checkSidecarAgainstModel(sidecar, source, baseEngine, positions) {
  const c = new Check(positions);
  const engine2 = engineWithImports(baseEngine, source.imports);
  const parsed = engine2.parseDmn(source.xml);
  for (const i of parsed.issues) if (i.severity === "error") c.error("model.file", `The DMN file cannot be read: ${i.message}`);
  const model = parsed.model;
  if (!model) {
    if (!c.problems.length) c.error("model.file", "The DMN file cannot be read.");
    return c.problems;
  }
  for (const i of engine2.validateModel(model)) {
    if (i.severity === "error") c.error("model.file", `The DMN model has an error${i.elementName ? ` in "${i.elementName}"` : ""}: ${i.message}`);
  }
  const wanted = sidecar?.model?.file;
  if (wanted && source.fileName && baseName(source.fileName) !== wanted) {
    c.error("model.file", `The sidecar is for the model file "${wanted}", but the DMN file is "${baseName(source.fileName)}".`);
  }
  if (c.problems.length) return c.problems;
  if (modeOf(sidecar) === "guided") guidedModelCheck(sidecar, model, engine2, c);
  else formModelCheck(sidecar, model, engine2, c);
  return c.problems;
}
function guidedModelCheck(s, model, engine2, c) {
  const decisions = model.drgElements.filter((e) => e.kind === "decision");
  const names = quote(decisions.map((d) => d.name));
  const intake = decisions.find((d) => d.name === s.model.intakeDecision);
  if (!intake) c.error("model.intakeDecision", `The model has no decision with the name "${s.model.intakeDecision}". The decisions are: ${names}.`);
  const formal = s.model.formalDecision === void 0 ? void 0 : decisions.find((d) => d.name === s.model.formalDecision);
  if (s.model.formalDecision === void 0) {
  } else if (!formal) c.error("model.formalDecision", `The model has no decision with the name "${s.model.formalDecision}". The decisions are: ${names}.`);
  else {
    const inputs = engine2.createEngine(model).inputsOf(formal.id).map((i) => i.name);
    const missing = (s.model.formalInputs ?? []).filter((n) => !inputs.includes(n));
    if (missing.length) c.warn("model.formalInputs", `"formalInputs" names ${quote(missing)}, but the decision "${formal.name}" does not use ${missing.length > 1 ? "them" : "it"}. Its inputs are: ${quote(inputs)}.`);
  }
  if (model.sourceVersion !== "1.6") c.warn("model.specification", `The sidecar says OMG DMN 1.6, but the DMN file is version ${model.sourceVersion}.`);
  if (!intake) return;
  if (intake.expression?.kind !== "literal") {
    c.error("model.intakeDecision", `The decision "${intake.name}" must be a literal expression (FEEL text), but it is ${intake.expression ? `a ${intake.expression.kind}` : "empty"}.`);
    return;
  }
  const direct = (intake.informationRequirements ?? []).filter((r) => r.requiredInput);
  const all = engine2.createEngine(model).inputsOf(intake.id);
  if (direct.length !== 1 || all.length !== 1 || all[0].name !== s.model.intakeInput) {
    c.error("model.intakeInput", `The decision "${intake.name}" must have exactly one input, "${s.model.intakeInput}". In the model it uses: ${all.length ? quote(all.map((i) => i.name)) : "no input"}${direct.length !== 1 ? ` (${direct.length} direct input links)` : ""}.`);
    return;
  }
  const evaluate2 = createGuidedEvaluator(engine2, model, s);
  const out = evaluate2(JSON.parse(JSON.stringify(s.replay.initial)));
  if (out.problem) return c.error("replay.initial", `The model cannot be evaluated with the start value: ${out.problem}`);
  const read = readGuidedResult(out.value, s);
  if (!read.result) {
    const where = /modelVersion/.test(read.problem ?? "") ? "model.version" : /"results"/.test(read.problem ?? "") ? "results" : /"questions"/.test(read.problem ?? "") ? "questions" : "replay.initial";
    return c.error(where, `The first evaluation of "${intake.name}" does not fit the sidecar: ${read.problem}`);
  }
  if (read.result.question) {
    const bad2 = checkAsk(read.result, s, s.replay.initial);
    if (bad2) return c.error(`questions.${read.result.question.key}`, `The first question does not fit the sidecar: ${bad2}`);
  }
  walkRoutes(s, evaluate2, c);
}
var ROUTE_WALK_LIMIT = 100;
function walkRoutes(s, evaluate2, c) {
  const start = JSON.parse(JSON.stringify(s.replay.initial));
  const queue = [{ input: start, answers: [] }];
  const seen = /* @__PURE__ */ new Set([JSON.stringify(start)]);
  const reported = /* @__PURE__ */ new Set();
  const expanded = /* @__PURE__ */ new Set();
  const after = (answers) => `After the answers ${answers.join(", ")}`;
  for (let at = 0; at < queue.length; at++) {
    const { input, answers } = queue[at];
    const out = evaluate2(JSON.parse(JSON.stringify(input)));
    const read = out.problem ? void 0 : readGuidedResult(out.value, s);
    if (!read?.result) {
      if (!reported.has("")) c.warn("questions", `${after(answers)}, ${out.problem ? `the model cannot be evaluated: ${out.problem}` : `the result of the model does not fit the sidecar: ${read?.problem}`}`);
      reported.add("");
      continue;
    }
    const q = read.result.question;
    if (!q) continue;
    const bad2 = answers.length ? checkAsk(read.result, s, input) : null;
    if (bad2) {
      if (!reported.has(q.key)) c.warn(`questions.${q.key}`, `${after(answers)}, the wizard stops, because the question does not fit the sidecar: ${bad2}`);
      reported.add(q.key);
      continue;
    }
    const identity = JSON.stringify([q.key, q.candidateId, q.gateId]);
    if (expanded.has(identity)) continue;
    expanded.add(identity);
    const def = s.questions[q.key];
    const tries = [
      ...typedSamples(def).map((value) => ({ answer: { value }, label: String(value) })),
      ...assembleOptions(s, q, input).options.map((o) => ({ answer: def.control === "multiple-or-exclusive" && o.source === "dynamic" ? [o.id] : o.id, label: o.label }))
    ];
    for (const o of tries) {
      if (queue.length >= ROUTE_WALK_LIMIT) break;
      const answer = o.answer;
      let next;
      try {
        const { bind, value } = resolveBinding(def, answer);
        next = applyBinding(input, bind, value, q);
      } catch (e) {
        if (!reported.has(`bind ${q.key}`)) c.warn(`questions.${q.key}`, `${answers.length ? `${after(answers)}, the` : "The"} answer "${o.label}" to the question "${q.key}" cannot be used: ${e instanceof Error ? e.message : String(e)}`);
        reported.add(`bind ${q.key}`);
        continue;
      }
      const key = JSON.stringify(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ input: next, answers: [...answers, `"${o.label}" ("${q.key}")`] });
    }
  }
}
function typedSamples(def) {
  if (def.control === "number") {
    const min = typeof def.min === "number" && Number.isFinite(def.min) ? def.min : void 0;
    const max = typeof def.max === "number" && Number.isFinite(def.max) ? def.max : void 0;
    const out = min !== void 0 || max !== void 0 ? [min, max].filter((x) => x !== void 0) : [0];
    return [...new Set(out)];
  }
  if (def.control === "date") {
    const out = [def.min, def.max].filter((x) => isDateValue(x));
    return out.length ? [...new Set(out)] : ["2026-01-01"];
  }
  if (def.control === "text") return ["Text"];
  return [];
}
function emptyOf(f) {
  if (f.list) return [];
  if (f.kind !== "group") return null;
  const out = {};
  for (const c of f.children) Object.defineProperty(out, c.name, { value: emptyOf(c), enumerable: true, writable: true, configurable: true });
  return out;
}
function scopesOf(root, target) {
  const find = (f, around) => {
    if (f === target) return around;
    for (const c of f.children) {
      const hit = find(c, f.list && f.kind === "group" ? [...around, f] : around);
      if (hit) return hit;
    }
    return null;
  };
  return [root, ...find(root, []) ?? []];
}
function sectionProblem(name, parts2, several) {
  const owner = several ? ownerOf(name, parts2.map((p) => p.input)) : parts2[0]?.input;
  const part = parts2.find((p) => p.input === owner);
  if (!part) return `"${name}" does not start with the name of an input of this step. The inputs are: ${quote(parts2.map((p) => p.input))}.`;
  const rest = several ? name.slice(part.input.length + 1) : name;
  const r = part.root;
  if (r.kind !== "group" || r.list) return `"${part.input}" has no fields, so a section takes it whole: write ${several ? `"${part.input}"` : '"value"'}.`;
  const names = r.children.filter((f) => !part.only || part.only.includes(f.name)).map((f) => f.name);
  const prefix = several ? `${part.input}.` : "";
  if (!rest || rest === "value") return `A section takes fields of "${part.input}" by name: ${quote(names.map((n) => prefix + n))}.`;
  if (r.children.some((f) => f.name === rest)) return `The field "${rest}" is not on this step, because "only" lists ${quote(part.only ?? [])}.`;
  if (r.children.some((f) => rest.startsWith(`${f.name}.`))) return `A section takes fields of the first level of the input, not "${rest}". Name the group: ${quote(names.filter((n) => rest.startsWith(`${n}.`)).map((n) => prefix + n))}.`;
  return `The input "${part.input}" has no field "${rest}". The fields on this step are: ${quote(names.map((n) => prefix + n))}.`;
}
function formModelCheck(s, model, engine2, c) {
  const decisions = model.drgElements.filter((e) => e.kind === "decision");
  if (!decisions.length) return c.error("model.decision", "The model has no decision, so there is nothing to answer.");
  const wanted = s?.model?.decision;
  if (wanted && !decisions.some((d) => d.name === wanted || d.id === wanted)) {
    return c.error("model.decision", `The model has no decision with the name "${wanted}". The decisions are: ${quote(decisions.map((d) => d.name))}.`);
  }
  const plan = buildFormPlan(engine2, model, s);
  for (const note of plan.notes) c.warn("model.decision", note);
  if (s?.navigation?.style === "columns" && plan.steps.length >= COLUMNS_WARN_FROM) c.warn("navigation.style", `The form has ${plan.steps.length} steps. With columns, most of them are thin bars. Use tabs or outline for a form with ${COLUMNS_WARN_FROM} steps or more.`);
  if (!plan.steps.length) c.warn("model.decision", `The decision "${plan.decision.name}" needs no input, so the wizard only shows the result.`);
  const inputs = plan.inputs.map((p) => p.input);
  const notInDecision = (at, name) => {
    const exists = model.drgElements.some((e) => e.kind === "inputData" && e.name === name);
    c.error(at, exists ? `The decision "${plan.decision.name}" does not use the input "${name}". It uses: ${quote(inputs)}.` : `The model has no input data with the name "${name}". The decision "${plan.decision.name}" uses: ${quote(inputs)}.`);
  };
  const topOf = (root, key) => {
    let best;
    for (const f of root.children) if ((key === f.name || key.startsWith(`${f.name}.`)) && (!best || f.name.length > best.name.length)) best = f;
    return best;
  };
  let names;
  const condition = (at, text, scopes) => {
    if (!text.trim() || !engine2.evaluateFeel) return;
    names ??= fieldNames(plan);
    const context = {};
    const put = (target, key, value) => Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
    for (const p of plan.inputs) {
      const dot = p.input.indexOf(".");
      if (dot > 0) {
        const ns = p.input.slice(0, dot);
        const box = isObj5(context[ns]) ? context[ns] : {};
        put(box, p.input.slice(dot + 1), emptyOf(p.root));
        put(context, ns, box);
      } else put(context, p.input, emptyOf(p.root));
    }
    for (const f of scopes) {
      const v = emptyOf({ ...f, list: false });
      if (isObj5(v)) for (const k of Object.keys(v)) put(context, k, v[k]);
    }
    let issues = [];
    try {
      issues = engine2.evaluateFeel(text, context, { names }).issues;
      if (engine2.unknownNamesInFeel) {
        const members = (base) => has5(context, base) && isObj5(context[base]) ? Object.keys(context[base]) : void 0;
        issues = [...issues, ...engine2.unknownNamesInFeel(text, { names: Object.keys(context), fields: names, members })];
      }
    } catch (e) {
      issues = [{ severity: "error", code: "FEEL_SYNTAX", message: e instanceof Error ? e.message : String(e) }];
    }
    const fault = issues.find((x) => x.severity === "error" || ["FEEL_SYNTAX", "UNKNOWN_NAME", "UNKNOWN_FIELD"].includes(x.code));
    if (fault) c.error(at, `The condition cannot be used: ${fault.message} A condition can name the inputs (${quote(inputs.slice(0, 4))}${inputs.length > 4 ? ", \u2026" : ""})${scopes.length ? " and the fields next to it" : ""}.`);
  };
  (s?.steps ?? []).forEach((step, i) => {
    if (!isObj5(step)) return;
    const several = Array.isArray(step.inputs);
    const names2 = several ? step.inputs.filter((n) => typeof n === "string") : typeof step.input === "string" ? [step.input] : [];
    const missing = names2.filter((n) => !inputs.includes(n));
    for (const n of missing) notInDecision(several ? `steps[${i}].inputs[${step.inputs.indexOf(n)}]` : `steps[${i}].input`, n);
    const planStep = plan.steps.find((st) => st.copyIndex === i);
    if (!planStep) return;
    const only = Array.isArray(step.only) ? step.only.filter((n) => typeof n === "string") : null;
    if (only && !several) {
      const part = planStep.parts[0];
      const r = part.root;
      if (r.kind !== "group" || r.list) c.error(`steps[${i}].only`, `"only" needs an input with fields, but "${part.input}" is ${r.list ? "a list" : "one value"}. Remove "only".`);
      else {
        const fieldNames2 = r.children.map((f) => f.name);
        only.forEach((n, k) => {
          if (!fieldNames2.includes(n)) c.error(`steps[${i}].only[${k}]`, `The input "${part.input}" has no field "${n}". Its fields are: ${quote(fieldNames2)}.`);
        });
      }
    }
    const inSections = /* @__PURE__ */ new Map();
    (Array.isArray(step.blocks) ? step.blocks : []).forEach((b, j) => {
      if (!isObj5(b) || !Array.isArray(b.fields) || typeof b.section !== "string") return;
      b.fields.forEach((name, k) => {
        if (typeof name !== "string") return;
        const at = `steps[${i}].blocks[${j}].fields[${k}]`;
        const f = sectionFieldOf(name, planStep.parts, several);
        if (!f) return c.error(at, sectionProblem(name, planStep.parts, several));
        const key = `${f.input}\0${f.segments.join(".")}`;
        if (inSections.has(key) && inSections.get(key) !== j) c.error(at, `"${name}" is in two sections of this step. Put each field in one section.`);
        inSections.set(key, j);
      });
    });
    for (const f of Object.keys(step.fields ?? {})) {
      const fp = `steps[${i}].fields.${f}`;
      const owner = several ? ownerOf(f, planStep.parts.map((p) => p.input)) : planStep.input;
      const part = planStep.parts.find((p) => p.input === owner);
      if (!part) {
        const example = planStep.parts[0];
        c.error(fp, `"${f}" does not start with the name of an input of this step. On a step with "inputs", a field key starts with the name of the input, for example "${example.input}${example.paths.length ? `.${example.paths[0]}` : ""}". The inputs are: ${quote(planStep.parts.map((p) => p.input))}.`);
        continue;
      }
      const path = several ? f === part.input ? "value" : f.slice(part.input.length + 1) : f;
      const paths = part.paths;
      if (!paths.includes(path) && !(path === "value" && part.root.path === "value")) {
        c.error(fp, `The input "${part.input}" has no field "${path}". Its fields are: ${quote(paths)}.`);
        continue;
      }
      if (part.only && path !== "value") {
        const top = topOf(part.root, path);
        if (top && !part.only.includes(top.name)) c.warn(fp, `The field "${top.name}" is not on this step, because "only" lists ${quote(part.only)}. Put the text on the step that shows the field.`);
      }
      const copy = step.fields[f];
      const walk = (x) => x.path === path ? x : x.children.map(walk).find(Boolean);
      const field = walk(part.root);
      if (!field) continue;
      for (const k of ["item", "itemName"]) {
        if (copy[k] !== void 0 && !field.list) c.error(`${fp}.${k}`, `"${k}" is for a list, but the field "${path}" of "${part.input}" is not a list.`);
      }
      const displayed = typeof copy.display === "string" && CHOICE_DISPLAYS.includes(copy.display);
      if (displayed && (field.kind !== "choice" || field.list)) c.warn(`${fp}.display`, `"display" is for a field with allowed values to choose one from, and "${path}" is not such a field. Remove it.`);
      else if (displayed) {
        const choices = Object.entries(copy.choices ?? {}).map(([v, one]) => ({ path: `${fp}.choices.${v}`, choice: one }));
        displayShape(copy, fp, c, { multiple: false, labels: field.choices.map((x) => x.label), choices, checked: true });
      }
      const choiceTips = Object.entries(copy.choices ?? {}).filter(([, one]) => one && typeof one === "object" && typeof one.tip === "string").map(([v]) => v);
      if (choiceTips.length && !(displayed && field.kind === "choice" && !field.list) && (field.kind !== "choice" || field.widget !== "radio" || field.list)) {
        c.warn(`${fp}.choices.${choiceTips[0]}.tip`, field.kind === "choice" && !field.list ? `A tip on a choice shows only with radio buttons, but "${path}" shows a list to choose from (widget ${field.widget}). Add "widget: radio", or put the text in the tip of the field.` : `A tip on a choice shows only with radio buttons, and "${path}" has none. Put the text in the tip of the field.`);
      }
      if (typeof copy.item === "string" && field.list) {
        if (field.kind !== "group") c.error(`${fp}.item`, `"item" is for a list of groups, but "${path}" is a list of single values.`);
        else {
          const itemNames = field.children.map((x) => x.name);
          for (const name of templateFields(copy.item)) if (!itemNames.includes(name)) c.error(`${fp}.item`, `The item label names the field "${name}", but an item of "${path}" has no such field. Its fields are: ${quote(itemNames)}.`);
        }
      }
      if (typeof copy.showIf === "string") condition(`${fp}.showIf`, copy.showIf, field === part.root ? [] : scopesOf(part.root, field));
    }
    (Array.isArray(step.blocks) ? step.blocks : []).forEach((b, j) => {
      if (isObj5(b) && typeof b.showIf === "string") condition(`steps[${i}].blocks[${j}].showIf`, b.showIf, planStep.parts.length === 1 && planStep.parts[0].root.kind === "group" && !planStep.parts[0].root.list ? [planStep.parts[0].root] : []);
    });
  });
  for (const part of plan.inputs) {
    const onPages = plan.steps.flatMap((st) => st.parts.filter((p) => p.input === part.input && p.only));
    if (!onPages.length || part.root.kind !== "group" || part.root.list) continue;
    const shown = new Set(onPages.flatMap((p) => p.only));
    const left = part.root.children.map((f) => f.name).filter((n) => !shown.has(n));
    const first = plan.steps.find((st) => st.parts.some((p) => p.input === part.input && p.only));
    if (left.length) c.warn(`steps[${first?.copyIndex ?? 0}].only`, `${left.length === 1 ? `The field ${quote(left)} of "${part.input}" is` : `The fields ${quote(left)} of "${part.input}" are`} on no step, so the model gets no value for ${left.length === 1 ? "it" : "them"}. Add ${left.length === 1 ? "it" : "them"} to "only" of a step.`);
  }
  const known2 = Object.values(engine2.createEngine(model).evaluate({}, plan.decision.id).decisions).map((d) => d.name);
  for (const k of Object.keys(s?.results?.decisions ?? {})) {
    if (!known2.includes(k)) c.warn(`results.decisions.${k}`, `"${k}" is not a decision behind "${plan.decision.name}". The decisions are: ${quote(known2)}.`);
  }
  (s?.results?.why ?? []).forEach((k, i) => {
    if (typeof k === "string" && !known2.includes(k)) c.error(`results.why[${i}]`, `"${k}" is not a decision behind "${plan.decision.name}". The decisions are: ${quote(known2)}.`);
    else if (typeof k === "string" && s?.results?.decisions?.[k]?.hide) c.warn(`results.why[${i}]`, `"${k}" is in "why", but "results.decisions.${k}.hide" is true, so it is not shown.`);
  });
  for (const k of Object.keys(s?.results?.format ?? {})) {
    if (!known2.some((name) => k === name || k.startsWith(`${name}.`))) c.warn(`results.format.${k}`, `"${k}" does not start with the name of a decision behind "${plan.decision.name}". The decisions are: ${quote(known2)}.`);
  }
}

// ../wizard/src/sidecar.ts
var hasErrors = (problems) => problems.some((p) => p.severity === "error");
function parseSidecarYaml(text) {
  const problems = [];
  const positions = /* @__PURE__ */ new Map();
  const lineCounter = new import_yaml.LineCounter();
  const doc = (0, import_yaml.parseDocument)(text, { uniqueKeys: true, lineCounter, prettyErrors: false, merge: false, version: "1.2", schema: "core" });
  const at = (offset) => {
    if (offset === void 0) return {};
    const p = lineCounter.linePos(offset);
    return { line: p.line, column: p.col };
  };
  for (const e of doc.errors) {
    const duplicate = e.code === "DUPLICATE_KEY";
    problems.push({
      severity: "error",
      path: "",
      message: duplicate ? `A key is used twice in the same map. ${e.message} Remove or rename one of them.` : `The YAML cannot be read: ${e.message}`,
      ...at(e.pos?.[0])
    });
  }
  for (const w of doc.warnings) problems.push({ severity: "error", path: "", message: `The YAML uses something that is not allowed: ${w.message}`, ...at(w.pos?.[0]) });
  if (problems.length) return { problems, positions };
  const convert = (node, path) => {
    const range = node?.range;
    if (range && !positions.has(path)) positions.set(path, at(range[0]));
    const tag = node?.tag;
    if (tag && !tag.startsWith("tag:yaml.org,2002:")) {
      problems.push({ severity: "error", path, message: `The tag "${tag}" is not allowed. Use plain values only.`, ...at(range?.[0]) });
    }
    if (node?.anchor || (0, import_yaml.isAlias)(node)) {
      problems.push({ severity: "error", path, message: "Anchors and aliases (& and *) are not allowed. Write the value out in each place.", ...at(range?.[0]) });
      return null;
    }
    if ((0, import_yaml.isMap)(node)) {
      const out = {};
      for (const pair of node.items) {
        const k = pair.key;
        const keyPos = at(k?.range?.[0]);
        if (!(0, import_yaml.isScalar)(k) || typeof k.value !== "string") {
          const shown = (0, import_yaml.isScalar)(k) ? String(k.source ?? k.value) : "a list or map";
          problems.push({ severity: "error", path, message: `The key ${shown} is not a text. Put it in quotes, for example '${(0, import_yaml.isScalar)(k) ? String(k.source ?? k.value) : "key"}'.`, ...keyPos });
          continue;
        }
        const childPath = path ? `${path}.${k.value}` : k.value;
        if (keyPos.line) positions.set(childPath, keyPos);
        const value = convert(pair.value, childPath);
        Object.defineProperty(out, k.value, { value, enumerable: true, writable: true, configurable: true });
      }
      return out;
    }
    if ((0, import_yaml.isSeq)(node)) return node.items.map((item, i) => convert(item, `${path}[${i}]`));
    if ((0, import_yaml.isScalar)(node)) {
      const v = node.value;
      if (v === null || typeof v === "string" || typeof v === "boolean") return v;
      if (typeof v === "number" && Number.isFinite(v)) return v;
      problems.push({ severity: "error", path, message: `The value ${String(node.source ?? v)} cannot be used. Use text, a number, true, false, a list or a map.`, ...at(range?.[0]) });
      return null;
    }
    return null;
  };
  const data = convert(doc.contents, "");
  return { data, problems, positions };
}
var isPlainMap = (v) => typeof v === "object" && v !== null && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
function overridesProblem(overrides) {
  if (!isPlainMap(overrides)) return 'The sidecar overrides must be a map, for example { export: { submit: { targetOrigin: "https://example.sharepoint.com" } } }.';
  const bad2 = (value, path, depth) => {
    if (depth > 50) return `The sidecar overrides are too deep at "${path}".`;
    if (value === null || typeof value === "string" || typeof value === "boolean") return "";
    if (typeof value === "number") return Number.isFinite(value) ? "" : `The override "${path}" is not a number that can be used.`;
    if (Array.isArray(value)) return value.map((v, i) => bad2(v, `${path}[${i}]`, depth + 1)).find(Boolean) ?? "";
    if (isPlainMap(value)) return Object.keys(value).map((k) => bad2(value[k], path ? `${path}.${k}` : k, depth + 1)).find(Boolean) ?? "";
    return `The override "${path}" must be text, a number, true, false, null, a list or a map.`;
  };
  return bad2(overrides, "", 0);
}
function applySidecarOverrides(data, overrides) {
  const put = (out, key, value) => Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true });
  const copy = (value) => {
    if (Array.isArray(value)) return value.map(copy);
    if (!isPlainMap(value)) return value;
    const out = {};
    for (const key of Object.keys(value)) put(out, key, copy(value[key]));
    return out;
  };
  const merge = (target, patch) => {
    if (!isPlainMap(patch)) return copy(patch);
    const out = {};
    const set = (key, value) => put(out, key, value);
    if (isPlainMap(target)) for (const key of Object.keys(target)) set(key, target[key]);
    for (const key of Object.keys(patch)) {
      if (patch[key] === null) delete out[key];
      else set(key, merge(Object.prototype.hasOwnProperty.call(out, key) ? out[key] : void 0, patch[key]));
    }
    return out;
  };
  return merge(data, overrides);
}
function positionsWithOverrides(positions, overrides) {
  const out = new Map(positions);
  const noPlace = (path) => {
    for (const known2 of [...out.keys()]) if (known2 === path || known2.startsWith(path + ".") || known2.startsWith(path + "[")) out.delete(known2);
    out.set(path, NO_PLACE);
  };
  const walk = (patch, path) => {
    if (!isPlainMap(patch)) return;
    for (const key of Object.keys(patch)) {
      const child = path ? `${path}.${key}` : key;
      if (isPlainMap(patch[key]) && positions.has(child)) walk(patch[key], child);
      else noPlace(child);
    }
  };
  walk(overrides, "");
  return out;
}
function loadSidecar(yamlText, overrides) {
  const parsed = yamlText === void 0 ? { data: {}, problems: [], positions: /* @__PURE__ */ new Map() } : parseSidecarYaml(yamlText);
  if (hasErrors(parsed.problems)) return { mode: "form", problems: parsed.problems, positions: parsed.positions };
  if (overrides !== void 0) {
    const wrong = overridesProblem(overrides);
    if (wrong) return { mode: "form", problems: [...parsed.problems, { severity: "error", path: "sidecarOverrides", message: wrong }], positions: parsed.positions };
    parsed.data = applySidecarOverrides(parsed.data ?? {}, overrides);
    parsed.positions = positionsWithOverrides(parsed.positions, overrides);
  }
  const shape = validateSidecarShape(parsed.data, parsed.positions);
  const problems = sortProblems([...parsed.problems, ...shape.problems]);
  return { sidecar: hasErrors(problems) ? void 0 : parsed.data, mode: shape.mode, problems, data: parsed.data, positions: parsed.positions };
}
function validateWizard(input, engine2) {
  let sidecar = null;
  let problems = [];
  let positions;
  let mode = "form";
  if (input.sidecarText !== void 0 || input.sidecarOverrides !== void 0) {
    const loaded = loadSidecar(input.sidecarText, input.sidecarOverrides);
    problems = loaded.problems;
    mode = loaded.mode;
    positions = loaded.positions;
    if (!loaded.sidecar) return { ok: false, mode, problems };
    sidecar = loaded.sidecar;
  }
  problems = sortProblems([...problems, ...checkSidecarAgainstModel(sidecar, input, engine2, positions)]);
  const ok = !hasErrors(problems);
  return { ok, mode, problems, ...ok ? { sidecar } : {} };
}
function sortProblems(problems) {
  return problems.map((p, i) => ({ p, i })).sort((a, b) => (a.p.line ?? 1e9) - (b.p.line ?? 1e9) || (a.p.column ?? 0) - (b.p.column ?? 0) || a.i - b.i).map((x) => x.p);
}
function formatProblems(problems, fileName = "sidecar") {
  return problems.map((p) => `${fileName}${p.line ? `:${p.line}:${p.column}` : ""}  ${p.severity}  ${p.path ? `${p.path}: ` : ""}${p.message}`).join("\n");
}

// ../wizard/src/value-view.ts
var VALUE_VIEW_CSS = `
.wz-v-num { font-variant-numeric: tabular-nums; }
.wz-v-none { color: var(--wz-n-500); }
.wz-v-group { margin: 0; display: grid; grid-template-columns: 1fr; }
.wz-v-row { display: grid; grid-template-columns: minmax(120px, 34%) 1fr; gap: 2px 16px; padding: 8px 0; border-top: 1px solid var(--wz-n-200); align-items: baseline; }
.wz-v-row:first-child { border-top: 0; }
.wz-v-row-wide { grid-template-columns: 1fr; }
.wz-v-row dt { color: var(--wz-n-600); font-size: 14px; line-height: 20px; }
.wz-v-row dd { margin: 0; font-size: 15px; line-height: 22px; color: var(--wz-ink); font-weight: 500; overflow-wrap: anywhere; min-width: 0; }
.wz-v-row-wide dd { padding-top: 2px; }
.wz-v-nested { padding-left: 12px; border-left: 2px solid var(--wz-n-200); }
.wz-v-chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.wz-v-chips li { padding: 2px 10px; border-radius: 999px; background: var(--wz-navy-50); color: var(--wz-navy-500); font-size: 14px; line-height: 20px; font-weight: 500; }
.wz-v-lines { margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-weight: 400; }
.wz-v-lines li { position: relative; padding-left: 16px; }
.wz-v-lines li::before { content: ""; position: absolute; left: 2px; top: 9px; width: 5px; height: 5px; border-radius: 50%; background: var(--wz-navy-300); }
.wz-v-stack { display: flex; flex-direction: column; gap: 10px; }
.wz-v-block { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.wz-v-block > .wz-v-scroll { align-self: stretch; }
.wz-v-scroll { overflow-x: auto; max-width: 100%; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box, 6px); background: var(--wz-paper, #fff); }
.wz-v-table { border-collapse: collapse; width: 100%; font-size: 14px; line-height: 20px; font-weight: 400; }
.wz-v-table th { text-align: left; font-weight: 500; font-size: 13px; color: var(--wz-n-600); padding: 7px 12px; background: var(--wz-sand); border-bottom: 1px solid var(--wz-n-200); white-space: nowrap; }
/* break-word: a short word such as Medium stays whole, and the column is as wide as its longest word */
.wz-v-table td { padding: 7px 12px; border-bottom: 1px solid var(--wz-n-200); vertical-align: top; color: var(--wz-ink); overflow-wrap: break-word; }
.wz-v-table tr:last-child td { border-bottom: 0; }
.wz-v-table th.wz-v-num, .wz-v-table td.wz-v-num { text-align: right; white-space: nowrap; }
.wz-v-table td.wz-v-date { white-space: nowrap; }
.wz-v-table td .wz-v-scroll { margin: 2px 0; }
.wz-v-more { align-self: flex-start; min-height: 36px; }
@media (max-width: 520px) {
  .wz-v-row { grid-template-columns: 1fr; gap: 0; }
  .wz-v-table thead { display: none; }
  .wz-v-table tr { display: block; padding: 6px 0; border-bottom: 1px solid var(--wz-n-200); }
  .wz-v-table tr:last-child { border-bottom: 0; }
  .wz-v-table td { display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 8px; border: 0; padding: 2px 12px; text-align: left !important; white-space: normal !important; }
  .wz-v-table td::before { content: attr(data-label); color: var(--wz-n-600); font-size: 13px; }
}
`;

// ../wizard/src/styles.ts
var BASE_CSS = (
  /* css */
  `
.wz {
  color-scheme: light;
  --wz-navy-50: #E6EDF1; --wz-navy-100: #C3D2DB; --wz-navy-300: #5C7F96; --wz-navy-500: #003755; --wz-navy-600: #002E48;
  --wz-sand: #F6F4F2; --wz-sand-2: #EEEAE5;
  --wz-n-100: #F3F4F6; --wz-n-200: #E5E7EB; --wz-n-300: #D1D5DB; --wz-n-500: #6B7280; --wz-n-600: #4B5563; --wz-ink: #222222;
  --wz-success: #2E7D4F; --wz-success-bg: #E8F3EC; --wz-warning: #8A5714; --wz-warning-bg: #FBF1E1; --wz-danger: #B3261E; --wz-danger-bg: #FBE9E8;
  --wz-font: "Inter", system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  --wz-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --wz-shadow: 0 1px 2px rgba(0, 55, 85, 0.06), 0 4px 16px rgba(0, 55, 85, 0.05);
  /* the tokens of the theme (look.theme): the build can change the accent (--wz-a-*), the corners and the font */
  --wz-sky-700: var(--wz-a-700, #0077A4); --wz-sky-800: var(--wz-a-800, #005F82); --wz-sky-500: var(--wz-a-500, #009EDC);
  --wz-sky-100: var(--wz-a-100, #C3E9F8); --wz-sky-50: var(--wz-a-50, #E6F6FC); --wz-progress-light: var(--wz-a-progress, #C3E0EB);
  --wz-accent-text: var(--wz-sky-700); --wz-accent-hover: var(--wz-sky-800); --wz-page: var(--wz-sand); --wz-paper: #fff; --wz-on-fill: #fff; --wz-fill-strong: var(--wz-navy-500);
  --wz-faint: #8a919c; --wz-glass: rgba(255, 255, 255, 0.97); --wz-success-fill: #2E7D4F;
  --wz-success-ink: #1f5c39; --wz-warning-ink: #6b430e; --wz-danger-ink: #8c1d17;
  --wz-r-card: 8px; --wz-r-box: 6px; --wz-r-ctl: 4px;
  box-sizing: border-box; min-height: 100%; background: var(--wz-page); color: var(--wz-ink);
  font: 16px/24px var(--wz-font); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
  padding: 0 16px 48px; overflow-wrap: anywhere;
}
.wz *, .wz *::before, .wz *::after { box-sizing: border-box; }
.wz :where(h1, h2, h3, h4, p, ul, ol, dl, dd, fieldset, legend) { margin: 0; padding: 0; }
.wz :where(fieldset) { border: 0; min-width: 0; }
.wz :where(ul, ol) { list-style: none; }
.wz :where(button, input, select, textarea) { font: inherit; color: inherit; }
.wz :where(button) { cursor: pointer; }
.wz button:disabled { cursor: not-allowed; }
.wz [hidden] { display: none !important; }
.wz :focus-visible { outline: 2px solid var(--wz-sky-500); outline-offset: 2px; border-radius: 2px; }
.wz .wz-title:focus, .wz .wz-alert:focus { outline: none; }
.wz ::selection { background: var(--wz-sky-100); color: var(--wz-navy-500); }
.wz code { font: 13px/20px var(--wz-mono); background: var(--wz-n-100); border-radius: 3px; padding: 1px 5px; color: var(--wz-navy-500); }
.wz-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.wz-muted { color: var(--wz-n-600); }
.wz-icon { flex: none; }
.wz-btn-label { display: contents; }

/* ------------------------------------------------------------ header */
.wz-top { max-width: 1120px; margin: 0 auto; padding: 20px 0 16px; display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 24px; }
.wz-top-text { min-width: 0; flex: 1 1 280px; display: flex; flex-direction: column; gap: 4px; }
.wz-logo { display: block; margin-bottom: 8px; line-height: 0; }
.wz-logo-img { display: block; width: auto; height: 32px; max-width: 160px; object-fit: contain; object-position: left center; }
.wz-logo .wz-img-missing { line-height: 16px; }
.wz-app-title { font-size: 18px; line-height: 28px; font-weight: 700; color: var(--wz-navy-500); letter-spacing: -0.005em; }
.wz-disclaimer { display: flex; gap: 6px; align-items: flex-start; font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-disclaimer .wz-icon { margin-top: 2px; color: var(--wz-navy-300); }

/* ------------------------------------------------------------ layout */
.wz-body { max-width: 1120px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.wz-body-single { max-width: 680px; }
.wz-body-single ~ .wz-top, .wz:has(.wz-body-single) .wz-top { max-width: 680px; }
.wz-main, .wz-route { min-width: 0; }
@media (min-width: 960px) {
  .wz { padding: 0 32px 64px; }
  .wz-body:not(.wz-body-single) { grid-template-columns: 312px minmax(0, 1fr); gap: 24px; }
  .wz-route { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow: auto; }
}
/* look.help: panel. The page is wider; the help panel is at the right of the card. */
.wz-body.wz-wide, .wz:has(.wz-wide) .wz-top { max-width: 1440px; }
.wz-body-single.wz-wide, .wz:has(.wz-body-single.wz-wide) .wz-top { max-width: 1024px; }
.wz-with-panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.wz-help-panel { background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); padding: 20px; display: flex; flex-direction: column; gap: 20px; font-size: 15px; }
.wz-panel-more { display: flex; flex-direction: column; gap: 4px; color: var(--wz-n-600); }
/* the page has the panel only when the wizard is wide enough (render-guided.ts measures the wizard) */
.wz-with-panel:has(> .wz-help-panel) { grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; }
.wz-with-panel > .wz-help-panel { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow: auto; }

/* ------------------------------------------------------------ card */
.wz-card { background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); overflow: hidden; }
.wz-card-body { padding: 20px 16px 24px; display: flex; flex-direction: column; gap: 20px; }
@media (min-width: 600px) { .wz-card-body { padding: 28px 32px 32px; gap: 24px; } }
.wz-intro { font-size: 16px; line-height: 24px; color: var(--wz-n-600); padding-bottom: 20px; border-bottom: 1px solid var(--wz-n-200); }
.wz-kicker { font-size: 13px; line-height: 20px; color: var(--wz-n-600); margin-bottom: -16px; }
.wz-title { font-size: 24px; line-height: 32px; font-weight: 500; color: var(--wz-navy-500); letter-spacing: -0.01em; text-wrap: balance; }
@media (min-width: 600px) { .wz-title { font-size: 28px; line-height: 36px; } }
.wz-about { display: flex; flex-wrap: wrap; gap: 8px; margin-top: -8px; }
.wz-about-item { display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 12px; border-radius: 999px; background: var(--wz-navy-50); font-size: 14px; line-height: 20px; }
.wz-about dt { color: var(--wz-n-600); font-size: 12px; }
.wz-about dd { color: var(--wz-navy-500); font-weight: 500; }
.wz-h3 { font-size: 13px; line-height: 20px; font-weight: 700; color: var(--wz-navy-500); letter-spacing: 0.02em; margin-bottom: 6px; }
.wz-h4 { font-size: 13px; line-height: 20px; font-weight: 700; color: var(--wz-navy-500); margin: 12px 0 4px; }
.wz-h4:first-child { margin-top: 0; }
.wz-why { display: flex; flex-direction: column; gap: 4px; color: var(--wz-n-600); font-size: 15px; }
.wz-why .wz-h3 { margin-bottom: 2px; }
.wz-source { font-size: 13px; line-height: 20px; color: var(--wz-n-600); margin-top: 2px; }
.wz-source-label { font-weight: 500; color: var(--wz-navy-500); }
.wz-before { background: var(--wz-sand); border-radius: var(--wz-r-box); padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; font-size: 15px; }
.wz-before .wz-h3 { margin-bottom: 0; }
.wz-check-text { font-weight: 500; color: var(--wz-ink); }
.wz-recovery { color: var(--wz-ink); }
.wz-help { color: var(--wz-n-600); }
.wz-list { display: flex; flex-direction: column; gap: 4px; padding-left: 0; }
.wz-list > li { position: relative; padding-left: 18px; }
.wz-list > li::before { content: ""; position: absolute; left: 4px; top: 10px; width: 5px; height: 5px; border-radius: 50%; background: var(--wz-navy-300); }
.wz-lens-list { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.wz-lens { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box); padding: 10px 12px; font-size: 14px; line-height: 20px; }
.wz-lens dt { font-weight: 500; color: var(--wz-navy-500); }
.wz-lens dd { color: var(--wz-n-600); }
.wz-alert { background: var(--wz-danger-bg); color: var(--wz-danger); border-radius: var(--wz-r-box); padding: 10px 14px; font-size: 14px; line-height: 20px; font-weight: 500; }

/* ------------------------------------------------------------ options */
.wz-options { display: flex; flex-direction: column; gap: 8px; }
.wz-fieldset { display: flex; flex-direction: column; gap: 8px; }
.wz-hint { font-size: 14px; line-height: 20px; color: var(--wz-n-600); padding-bottom: 8px !important; }
.wz-option { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 12px 14px 12px 16px; text-align: left; background: var(--wz-paper); border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); color: var(--wz-navy-500); transition: background 120ms, border-color 120ms, box-shadow 120ms; }
.wz-option:hover { background: var(--wz-sky-50); border-color: var(--wz-sky-500); }
.wz-option:active { background: var(--wz-sky-100); }
.wz-option .wz-icon-chevron { color: var(--wz-navy-300); margin-left: auto; }
.wz-option:hover .wz-icon-chevron { color: var(--wz-accent-text); }
.wz-option.is-before { border-color: var(--wz-sky-700); box-shadow: inset 0 0 0 1px var(--wz-sky-700); background: var(--wz-sky-50); }
.wz-option .wz-tag { margin-left: auto; }
.wz-option .wz-tag + .wz-icon-chevron { margin-left: 0; }
.wz-option-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.wz-option-label { font-size: 16px; line-height: 24px; font-weight: 500; }
/* a word of a choice breaks only when it is longer than the line: "Self-employed" breaks after the hyphen, not in the word */
.wz :is(.wz-option-label, .wz-radio-label, .wz-seg-text) { overflow-wrap: break-word; }
.wz-option-desc { font-size: 14px; line-height: 20px; color: var(--wz-n-600); font-weight: 400; }
.wz-option-check { cursor: pointer; }
.wz-option-check:has(.wz-check:checked) { border-color: var(--wz-sky-700); box-shadow: inset 0 0 0 1px var(--wz-sky-700); background: var(--wz-sky-50); }
.wz-option-check:has(.wz-check:focus-visible) { outline: 2px solid var(--wz-sky-500); outline-offset: 2px; }
.wz-check, .wz-radio { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--wz-sky-700); }
.wz-or { display: flex; flex-direction: column; gap: 8px; }
.wz-or-label { display: flex; align-items: center; gap: 12px; font-size: 13px; color: var(--wz-n-600); margin: 4px 0; }
.wz-or-label::before, .wz-or-label::after { content: ""; flex: 1; height: 1px; background: var(--wz-n-200); }
.wz-tag { flex: none; font-size: 12px; line-height: 16px; padding: 2px 8px; border-radius: 999px; background: var(--wz-paper); border: 1px solid var(--wz-sky-700); color: var(--wz-sky-800); font-weight: 500; white-space: nowrap; }

/* ------------------------------------------------------------ choice displays (display of a question or a field) */
.wz-option-icon { display: inline-flex; flex: none; color: var(--wz-accent-text); }
.wz-choice-mark { display: none; flex: none; color: var(--wz-accent-text); }
:is(.wz-option-check, .wz-radio-row):has(:checked) > .wz-choice-mark { display: inline-flex; }
:is(.wz-display-tiles, .wz-display-chips) :is(.wz-check, .wz-radio) { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; pointer-events: none; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option, .wz-radio-row) { position: relative; flex-direction: column; height: 100%; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option-row, .wz-choice-row) { position: relative; align-items: stretch; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option-row, .wz-choice-row) > .wz-tip-btn { position: absolute; bottom: 8px; right: 8px; margin: 0; }
:is(.wz-display-cards, .wz-display-tiles) :is(.wz-option-row, .wz-choice-row) > :is(.wz-option, .wz-radio-row) { padding-right: 40px; }
.wz-display-cards, .wz-radios.wz-display-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 12px; }
.wz-display-cards :is(.wz-option, .wz-radio-row) { align-items: flex-start; gap: 8px; min-height: 104px; padding: 16px; }
.wz-display-cards .wz-option .wz-tag { margin: auto 0 0; }
.wz-display-cards .wz-option-check .wz-check, .wz-display-cards .wz-radio { position: absolute; top: 16px; right: 16px; }
.wz-display-cards .wz-option-check, .wz-display-cards .wz-radio-row { padding-right: 48px; }
.wz-display-cards .wz-radio-label { font-weight: 500; }
.wz-display-tiles, .wz-radios.wz-display-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 136px), 1fr)); gap: 12px; }
.wz-display-tiles :is(.wz-option, .wz-radio-row) { justify-content: center; align-items: center; gap: 10px; min-height: 128px; padding: 16px 12px; text-align: center; }
.wz-display-tiles .wz-option-text { align-items: center; }
.wz-display-tiles .wz-option-desc { font-size: 13px; line-height: 18px; }
.wz-display-tiles .wz-choice-mark { position: absolute; top: 10px; right: 10px; }
.wz-display-tiles .wz-radio-label { font-weight: 500; }
.wz-display-chips, .wz-radios.wz-display-chips { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px; }
.wz-display-chips > .wz-hint { flex-basis: 100%; }
.wz-display-chips :is(.wz-option, .wz-radio-row) { width: auto; min-height: 40px; padding: 6px 16px; gap: 6px; border-radius: 999px; }
.wz-display-chips .wz-option-label { font-size: 15px; line-height: 20px; }
.wz-display-chips :is(.wz-option-row, .wz-choice-row) { gap: 4px; }
.wz-display-chips :is(.wz-option-row, .wz-choice-row) > :is(.wz-option, .wz-radio-row) { flex: none; }
.wz-display-segments { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); max-width: 560px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); background: var(--wz-paper); overflow: hidden; }
.wz-display-segments .wz-option { justify-content: center; min-height: 48px; padding: 8px 12px; border: 0; border-radius: 0; text-align: center; }
.wz-display-segments .wz-option + .wz-option { border-left: 1px solid var(--wz-n-300); }
.wz-display-segments .wz-option-text { align-items: center; min-width: 0; overflow-wrap: anywhere; }
.wz-display-segments .wz-option:focus-visible { outline-offset: -4px; }
.wz-display-segments .wz-option.is-before { background: var(--wz-sky-700); color: var(--wz-on-fill); box-shadow: none; }
.wz-display-dropdown .wz-select { max-width: 480px; }
.wz-answer-number > .wz-input, .wz-answer-number > .wz-input-unit, .wz-answer-date > .wz-input { max-width: 280px; }
.wz-answer-text > input.wz-input { max-width: 560px; }
.wz-answer-box > .wz-or { margin-top: 8px; }

/* ------------------------------------------------------------ buttons */
.wz-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 18px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-paper); color: var(--wz-navy-500); font-size: 15px; font-weight: 500; white-space: nowrap; transition: background 120ms, border-color 120ms; }
.wz-btn:hover:not(:disabled) { background: var(--wz-n-100); }
.wz-btn:disabled { color: var(--wz-faint); border-color: var(--wz-n-200); background: var(--wz-n-100); }
.wz-btn-primary { border-color: transparent; background: var(--wz-sky-700); color: var(--wz-on-fill); padding: 0 22px; }
.wz-btn-primary:hover:not(:disabled) { background: var(--wz-accent-hover); }
.wz-btn-ghost { border-color: transparent; background: transparent; }
.wz-btn-ghost:hover:not(:disabled) { background: var(--wz-navy-50); }
.wz-btn-sm { min-height: 36px; padding: 0 12px; font-size: 14px; }
.wz-restart { margin-right: -12px; }
.wz-link { border: 0; background: none; padding: 4px 0; color: var(--wz-accent-text); font-size: 14px; font-weight: 500; text-decoration: underline; text-underline-offset: 3px; }
.wz-link:hover { color: var(--wz-sky-800); }
.wz-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; padding-top: 4px; }
.wz-actions:has(> span:first-child:empty):not(:has(.wz-actions-right > *)) { display: none; }
.wz-actions-right { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px 12px; margin-left: auto; }
.wz-options + .wz-actions { margin-top: 20px; }

/* ------------------------------------------------------------ disclosure */
.wz-disclosure-button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 0; border: 0; background: none; text-align: left; color: var(--wz-accent-text); font-size: 15px; font-weight: 500; }
.wz-disclosure-button:hover { color: var(--wz-sky-800); }
.wz-disclosure-button .wz-icon { transition: transform 120ms; }
.wz-disclosure-button[aria-expanded="true"] .wz-icon { transform: rotate(90deg); }
.wz-details { border-top: 1px solid var(--wz-n-200); }
.wz-details .wz-disclosure-body { padding: 4px 0 8px 24px; font-size: 15px; color: var(--wz-n-600); display: flex; flex-direction: column; gap: 4px; }
.wz-details .wz-disclosure-body > div { display: flex; flex-direction: column; gap: 4px; }

/* ------------------------------------------------------------ pills and states */
.wz-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.wz-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; min-height: 24px; border-radius: 999px; font-size: 12px; line-height: 16px; font-weight: 500; background: var(--wz-n-100); color: var(--wz-n-600); white-space: nowrap; }
.wz-status-provisional, .wz-pill-value { background: var(--wz-navy-50); color: var(--wz-navy-500); }
.wz-status-blocked { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-pill-compared { background: var(--wz-sky-50); color: var(--wz-sky-800); }
.wz-pill-preferred { background: var(--wz-fill-strong); color: var(--wz-on-fill); }
.wz-pill-mitigation, .wz-pill-warn { background: var(--wz-warning-bg); color: var(--wz-warning); }
.wz-proposed { display: inline-block; padding: 1px 10px; border: 1px dashed var(--wz-navy-300); border-radius: 999px; background: var(--wz-sand); color: var(--wz-navy-500); font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.wz-state { display: inline-flex; align-items: center; gap: 5px; padding: 2px 10px 2px 7px; min-height: 24px; border-radius: 999px; font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap; border: 1px solid transparent; }
.wz-state-met { background: var(--wz-success-bg); color: var(--wz-success); }
.wz-state-mitigated { background: var(--wz-warning-bg); color: var(--wz-warning); border-style: dashed; border-color: currentColor; }
.wz-state-failed { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-state-unknown { background: var(--wz-n-100); color: var(--wz-n-600); border-color: var(--wz-n-300); }
.wz-state-waiting { background: var(--wz-paper); color: var(--wz-n-600); border-color: var(--wz-n-300); }
.wz-state-skipped { background: var(--wz-paper); color: var(--wz-n-500); border-style: dashed; border-color: var(--wz-n-300); }
.wz-gates { display: flex; flex-direction: column; }
.wz-gate { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 7px 0; border-top: 1px solid var(--wz-n-200); font-size: 14px; line-height: 20px; }
.wz-gate:first-child { border-top: 0; }
.wz-gate-label { min-width: 0; }

/* ------------------------------------------------------------ result */
.wz-callout { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border: 1px dashed var(--wz-navy-300); border-radius: var(--wz-r-box); background: var(--wz-sand); font-size: 14px; line-height: 20px; color: var(--wz-navy-500); }
.wz-callout .wz-icon { margin-top: 2px; }
.wz-next { font-size: 17px; line-height: 26px; }
.wz-preferred p { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.wz-designs { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.wz-design { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box); padding: 14px 16px 8px; display: flex; flex-direction: column; gap: 8px; }
.wz-design.is-compared { border-color: var(--wz-navy-100); }
.wz-design-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
.wz-design-title { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-navy-500); margin: 0; }
.wz-blocked { font-size: 14px; line-height: 20px; color: var(--wz-danger); }
.wz-design .wz-details { margin-top: auto; }
.wz-hub { display: flex; flex-direction: column; gap: 12px; }
.wz-hub .wz-h3 { margin-bottom: 0; }
.wz-hub-items { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); }
.wz-hub-item { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-box); background: var(--wz-paper); padding: 12px 16px; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.wz-hub-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; width: 100%; }
.wz-hub-title { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-navy-500); margin: 0; }
.wz-hub-facts { font-size: 13px; line-height: 18px; color: var(--wz-n-600); margin: 0; }
.wz-hub .wz-actions { margin-top: 8px; }
.wz-removal { background: var(--wz-warning-bg); color: var(--wz-warning-ink); border-left: 4px solid var(--wz-warning); font-weight: 400; display: flex; flex-direction: column; gap: 10px; }
.wz-removal p { margin: 0; }
.wz-removal-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.wz-export { display: flex; flex-direction: column; gap: 10px; margin-top: -18px; }
.wz-export-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.wz-export-status { font-size: 14px; line-height: 20px; color: var(--wz-success); font-weight: 500; min-height: 0; }
.wz-export-status:empty { display: none; }
.wz-export-buttons .wz-submit-status { flex: 0 0 100%; margin: 0; }
.wz-export-status.is-error { color: var(--wz-danger, #b42318); }
.wz-btn[data-action="submit"][data-state="done"]:disabled { opacity: 1; background: var(--wz-success-fill); color: var(--wz-on-fill); }
.wz-note { font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-record-panel { display: flex; flex-direction: column; gap: 6px; }
.wz-record-text { width: 100%; padding: 12px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-sand); font: 12px/18px var(--wz-mono); color: var(--wz-ink); resize: vertical; }

/* ------------------------------------------------------------ route outline */
.wz-route { background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); }
.wz-route-disclosure > .wz-disclosure-button { padding: 0 16px; min-height: 48px; color: var(--wz-navy-500); }
.wz-route-head { flex: 1; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 2px 8px; }
.wz-route-title { font-size: 15px; font-weight: 700; }
.wz-route-count { font-size: 13px; font-weight: 400; color: var(--wz-n-600); }
.wz-route-disclosure > .wz-disclosure-body { padding: 0 10px 14px; font-size: 14px; line-height: 20px; }
.wz-tree, .wz-tree :is(.wz-route-part, .wz-route-group) > ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
/* only the lists of the route: in the document layout, the card of the question is in the tree */
.wz-tree :is(.wz-route-part, .wz-route-group) > ol { margin: 2px 0 6px 14px; padding-left: 8px; border-left: 2px solid var(--wz-n-200); }
.wz-tree :is(.wz-route-part, .wz-route-group) > ol[hidden] { display: none; }
.wz-row { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 8px; align-items: start; width: 100%; min-height: 32px; padding: 5px 6px; border: 0; border-radius: var(--wz-r-ctl); background: none; text-align: left; color: var(--wz-navy-500); font-size: 14px; line-height: 20px; }
button.wz-row:hover { background: var(--wz-sky-50); }
.wz-row-text { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
.wz-row-label { font-weight: 500; overflow-wrap: anywhere; }
.wz-row-sub { font-size: 13px; line-height: 18px; color: var(--wz-n-600); overflow-wrap: anywhere; }
.wz-row-sub .wz-tag { display: inline-block; margin-top: 4px; }
.wz-row-end, .wz-row-now { font-size: 12px; line-height: 20px; color: var(--wz-n-600); white-space: nowrap; font-variant-numeric: tabular-nums; }
.wz-row-now { color: var(--wz-sky-800); font-weight: 700; }
.wz-row[aria-expanded="true"] .wz-row-summary { display: none; }
.wz-mk { width: 16px; height: 16px; margin-top: 2px; border-radius: 50%; border: 2px solid var(--wz-n-300); background: var(--wz-paper); display: inline-flex; align-items: center; justify-content: center; color: var(--wz-on-fill); }
.wz-mk .wz-icon { flex: none; }
.is-done > .wz-row > .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
/* only the line of the question on the page has a background; its part and its design show it by the mark */
.wz-route-line.is-now > .wz-row { background: var(--wz-sky-50); }
.is-now > .wz-row > .wz-mk { border-color: var(--wz-sky-500); box-shadow: 0 0 0 3px var(--wz-sky-100); }
.is-now > .wz-row .wz-row-label { font-weight: 700; }
.is-kept > .wz-row > .wz-mk { border-style: dashed; border-color: var(--wz-sky-700); }
.is-kept > .wz-row .wz-row-label, .is-later > .wz-row .wz-row-label, .is-skipped > .wz-row .wz-row-label { color: var(--wz-n-600); font-weight: 400; }
.is-skipped > .wz-row > .wz-mk { border-style: dashed; color: var(--wz-n-500); }
/* an answer that a later answer replaced (the model asked again): it stays for Back, but the model does not use it */
.wz-route-line.is-replaced > .wz-row .wz-row-label { color: var(--wz-n-600); font-weight: 400; }
.wz-route-line.is-replaced > .wz-row .wz-row-sub { text-decoration: line-through; }
.is-maybe > .wz-row { font-style: italic; color: var(--wz-n-600); }
.is-maybe > .wz-row > .wz-mk { border-style: dashed; }
.is-done[data-state="failed"] > .wz-row > .wz-mk, .wz-route-group[data-state="failed"] > .wz-row > .wz-mk { background: var(--wz-danger); border-color: var(--wz-danger); }
.is-done[data-state="mitigated"] > .wz-row > .wz-mk, .is-done[data-state="unknown"] > .wz-row > .wz-mk { background: var(--wz-warning); border-color: var(--wz-warning); }
.is-done[data-state="skipped"] > .wz-row > .wz-mk { background: var(--wz-n-500); border-color: var(--wz-n-500); }
.wz-boundary { margin: 12px 6px 0; padding-top: 10px; border-top: 1px solid var(--wz-n-200); font-size: 12px; line-height: 18px; color: var(--wz-n-600); }

/* ------------------------------------------------------------ form mode: page */
.wz-mode-form .wz-top { align-items: center; padding: 14px 0 12px; }
.wz-mode-form .wz-body-single, .wz-mode-form:has(.wz-body-single) .wz-top { max-width: 800px; }
.wz-mode-form .wz-card { overflow: clip; }
.wz-mode-form .wz-card-body { gap: 24px; }
.wz-mode-form .wz-kicker { margin: 0; }
.wz-step-head, .wz-start-head { display: flex; flex-direction: column; gap: 6px; }
.wz-title-xl { font-size: 28px; line-height: 36px; }
@media (min-width: 600px) { .wz-title-xl { font-size: 34px; line-height: 42px; } }
.wz-lead { font-size: 17px; line-height: 26px; color: var(--wz-n-600); max-width: 60ch; margin-top: 4px; }
.wz-btn-lg { min-height: 48px; padding: 0 26px; font-size: 16px; }
.wz-btn-primary-soft { border-color: var(--wz-sky-700); color: var(--wz-sky-800); background: var(--wz-paper); }
.wz-btn-primary-soft:hover:not(:disabled) { background: var(--wz-sky-50); }
.wz-notice { display: flex; gap: 8px; align-items: flex-start; padding: 10px 14px; border-radius: var(--wz-r-box); background: var(--wz-success-bg); color: var(--wz-success-ink); font-size: 14px; line-height: 20px; }
.wz-notice .wz-icon { margin-top: 2px; }

/* ------------------------------------------------------------ navigation.style of a form: tabs, columns, overview */
/* the page of the new styles: the card and the tabs up to 1120 px, the columns up to 1440 px */
.wz-mode-form .wz-body-single.wz-body-wide, .wz-mode-form:has(.wz-body-wide) .wz-top { max-width: 1120px; }
.wz-mode-form .wz-body-single.wz-body-cols, .wz-mode-form:has(.wz-body-cols) .wz-top { max-width: 1440px; }
:is(.wz-body-wide, .wz-body-cols) .wz-step-head > p { max-width: 75ch; }
/* tabs: the steps across the width, above the card */
.wz-tabs { margin: 0 0 12px; }
.wz-tabs > ol { display: grid; grid-template-columns: repeat(var(--wz-tab-count, 4), minmax(0, 1fr)) minmax(96px, 0.6fr); gap: 8px; }
.wz-tab { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; height: 100%; min-height: 64px; padding: 8px 12px 10px; border: 1px solid transparent; border-radius: var(--wz-r-card); background: transparent; color: var(--wz-n-600); text-align: left; font-size: 13px; line-height: 18px; }
.wz-tab.is-done { background: var(--wz-paper); box-shadow: var(--wz-shadow); color: var(--wz-ink); }
button.wz-tab:hover { border-color: var(--wz-sky-500); background: var(--wz-sky-50); }
.wz-tab.is-now { background: var(--wz-paper); border-color: var(--wz-sky-700); box-shadow: inset 0 -3px 0 var(--wz-sky-700), var(--wz-shadow); color: var(--wz-ink); }
.wz-tab-head { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; font-weight: 600; color: var(--wz-n-600); font-variant-numeric: tabular-nums; }
.wz-tab-head > .wz-mk { margin-top: 0; }
.wz-tab.is-done .wz-tab-head > .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
.wz-tab.is-now .wz-tab-head > .wz-mk { border-color: var(--wz-sky-500); box-shadow: 0 0 0 3px var(--wz-sky-100); }
.wz-tab-title { font-size: 14px; line-height: 19px; font-weight: 700; color: var(--wz-navy-500); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz-tab.is-later .wz-tab-title { font-weight: 500; color: var(--wz-n-600); }
.wz-tab-sub { color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz[data-w="l"] .wz-tab.is-done .wz-tab-sub { -webkit-line-clamp: 2; }
.wz-tab.is-now .wz-tab-sub { color: var(--wz-sky-800); font-weight: 700; }
/* the tabs scroll sideways (480 to 719 px, or a tab of less than 110 px) */
.wz-tabs.is-strip { overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; padding-bottom: 4px; }
.wz-tabs.is-strip > ol { display: flex; }
.wz-tabs.is-strip > ol > li { flex: 0 0 150px; }
.wz-tabs.is-strip > ol > li:last-child { flex-basis: 110px; }
/* columns: each step is a column, and the card is the wide one */
.wz-cols-row { display: flex; align-items: stretch; gap: 12px; }
.wz-col-here { flex: 1 1 auto; min-width: 0; }
.wz-col { flex: none; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 12px; border: 1px solid transparent; border-radius: var(--wz-r-card); background: transparent; color: var(--wz-ink); text-align: left; font-size: 13px; line-height: 18px; }
.wz-col.is-done { width: 200px; background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-col.is-later { width: 128px; border: 1px dashed var(--wz-n-300); color: var(--wz-n-600); }
button.wz-col:hover { border-color: var(--wz-sky-500); background: var(--wz-sky-50); }
.wz-col-head { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; font-weight: 600; color: var(--wz-n-600); }
.wz-col-head > .wz-mk, .wz-col.is-thin > .wz-mk { margin-top: 0; }
.wz-col.is-done .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
.wz-col-title { font-size: 14px; line-height: 19px; font-weight: 700; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-col.is-later .wz-col-title { font-weight: 500; color: var(--wz-n-600); }
.wz-col-answers { display: flex; flex-direction: column; gap: 6px; width: 100%; }
.wz-col-answer { display: flex; flex-direction: column; }
.wz-col-key { color: var(--wz-n-600); font-size: 12px; line-height: 16px; overflow-wrap: anywhere; }
.wz-col-value { color: var(--wz-ink); font-weight: 500; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.wz-col-none, .wz-col-more { color: var(--wz-n-600); }
.wz-col-change { margin-top: auto; padding-top: 4px; font-size: 13px; font-weight: 600; color: var(--wz-accent-text); }
/* a thin bar: the mark, and the title written upwards */
.wz-col.is-thin { width: 52px; align-items: center; padding: 12px 0; }
.wz-col-vt { writing-mode: vertical-rl; transform: rotate(180deg); max-height: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; line-height: 18px; font-weight: 600; color: var(--wz-navy-500); }
.wz-col.is-later .wz-col-vt { font-weight: 500; color: var(--wz-n-600); }
/* overview: all steps as tiles; in a step, a bar back to them */
.wz-tiles-page { display: flex; flex-direction: column; gap: 16px; }
.wz-tiles-head { display: flex; flex-direction: column; gap: 4px; }
.wz-tiles-lead { color: var(--wz-n-600); }
.wz-tiles { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.wz[data-w="m"] .wz-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.wz[data-w="l"] .wz-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.wz-tiles > li { display: flex; }
.wz-tile-step, .wz-tile-result { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; min-height: 148px; padding: 16px; border: 1px solid transparent; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); color: var(--wz-ink); text-align: left; font-size: 14px; line-height: 20px; }
.wz-tile-step:hover { border-color: var(--wz-sky-500); }
.wz-tile-step.is-next { border-color: var(--wz-sky-700); }
.wz-tile-result { background: var(--wz-sky-50); box-shadow: none; border: 1px dashed var(--wz-sky-700); }
.wz-tile-head { display: flex; align-items: center; gap: 8px; width: 100%; font-size: 12px; line-height: 16px; font-weight: 600; color: var(--wz-n-600); }
.wz-tile-head > .wz-mk { margin-top: 0; }
.wz-tile-step.is-done .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
.wz-tile-head .wz-pill { margin-left: auto; }
.wz-pill-done { background: var(--wz-success-bg); color: var(--wz-success-ink); }
.wz-tile-title { font-size: 17px; line-height: 24px; font-weight: 700; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-tile-sub { color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz-tile-go { display: inline-flex; align-items: center; gap: 4px; margin-top: auto; padding-top: 6px; font-weight: 600; color: var(--wz-accent-text); }
.wz-tile-result .wz-btn { margin-top: auto; }
.wz-overview-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 0 0 12px; padding: 4px 12px 4px 4px; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-overview-where { flex: 1 1 160px; min-width: 0; font-size: 14px; line-height: 20px; font-weight: 600; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-overview-dots { display: flex; gap: 4px; }
.wz-overview-dots > i { width: 8px; height: 8px; border-radius: 50%; background: var(--wz-n-300); }
.wz-overview-dots > i.is-done { background: var(--wz-sky-700); }
.wz-overview-dots > i.is-now { width: 16px; border-radius: 4px; background: var(--wz-sky-500); }
/* guided: the route board and the parts band above the question (navigation.style board and band) */
.wz-body-single.wz-body-board, .wz:has(.wz-body-board) .wz-top { max-width: 1120px; }
.wz-body-single.wz-body-board.wz-wide, .wz:has(.wz-body-board.wz-wide) .wz-top { max-width: 1440px; }
.wz-body-board .wz-card-body > :is(p, .wz-why, .wz-before) { max-width: 75ch; }
.wz-board, .wz-band { margin: 0 0 16px; background: var(--wz-paper); border-radius: var(--wz-r-card); box-shadow: var(--wz-shadow); display: flex; flex-direction: column; }
.wz-board { padding: 12px 6px 10px; gap: 8px; }
.wz-board-top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; padding: 0 10px; }
.wz-board-boundary { margin-left: auto; font-size: 12.5px; line-height: 16px; color: var(--wz-n-600); }
.wz-board-cols, .wz-band-parts { list-style: none; margin: 0; padding: 0; display: flex; }
.wz-board-col { flex: 1 1 0; min-width: 0; padding: 0 10px; border-left: 1px solid var(--wz-n-200); display: flex; flex-direction: column; gap: 2px; }
.wz-board-col:first-child { border-left: 0; }
.wz-board-col.is-skipped { flex: 0 0 150px; }
.wz-board-col.is-now { background: linear-gradient(var(--wz-sky-50), transparent 60%); border-radius: 6px; }
.wz-board-head, .wz-band-button { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 0 8px; align-items: start; }
.wz-board-head { padding: 2px 4px 6px; }
:is(.wz-board-head, .wz-band-button) > .wz-mk { margin-top: 1px; }
.wz-nav-title { font-size: 13.5px; line-height: 18px; font-weight: 700; color: var(--wz-navy-500); overflow-wrap: anywhere; }
.wz-nav-count { grid-column: 2; font-size: 12px; line-height: 16px; color: var(--wz-n-600); }
:is(.wz-board-col, .wz-band-part):is(.is-later, .is-skipped) .wz-nav-title { color: var(--wz-n-600); font-weight: 500; }
:is(.wz-board-col, .wz-band-part).is-done .wz-mk { background: var(--wz-sky-700); border-color: var(--wz-sky-700); }
:is(.wz-board-col, .wz-band-part).is-now .wz-mk { border-color: var(--wz-sky-500); box-shadow: 0 0 0 3px var(--wz-sky-100); }
:is(.wz-board-col, .wz-band-part).is-skipped .wz-mk { border-style: dashed; color: var(--wz-n-500); }
.wz-board-line { border: 0; background: none; font: inherit; color: inherit; text-align: left; padding: 4px 6px; border-radius: 4px; display: flex; flex-direction: column; align-items: flex-start; }
button.wz-board-line { cursor: pointer; }
button.wz-board-line:hover { background: var(--wz-n-100); }
.wz-board-line .wz-nav-label { font-size: 11.5px; line-height: 15px; color: var(--wz-n-600); overflow-wrap: anywhere; }
.wz-board-line .wz-nav-value { font-size: 13px; line-height: 18px; color: var(--wz-ink); font-weight: 500; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.wz-board-line.is-now { background: var(--wz-sky-50); box-shadow: inset 2px 0 0 var(--wz-sky-700); }
.wz-board-line.is-now .wz-nav-value { color: var(--wz-sky-800); font-weight: 700; }
.wz-board-line.is-kept .wz-nav-value { color: var(--wz-n-600); font-weight: 400; }
.wz-board-line .wz-tag { margin-top: 2px; }
.wz-board-group { margin: 6px 6px 0; font-size: 12px; line-height: 16px; font-weight: 700; color: var(--wz-navy-500); }
.wz-board-status { font-weight: 400; color: var(--wz-n-600); }
.wz-board-more { align-self: flex-start; border: 0; background: none; font: inherit; font-size: 12.5px; line-height: 18px; font-weight: 600; color: var(--wz-accent-text); padding: 4px 6px; border-radius: 4px; cursor: pointer; }
.wz-board-more:hover { background: var(--wz-n-100); }
.wz-board > .wz-board-more { margin-left: 10px; }
.wz-board-maybe { margin: 2px 6px; font-size: 12px; line-height: 16px; color: var(--wz-n-600); }
.wz-band { padding: 8px 10px 10px; gap: 8px; }
.wz-band-parts { gap: 6px; }
.wz-band-part { flex: 1 1 0; min-width: 0; display: flex; }
.wz-band-part.is-skipped { flex-grow: 0.7; }
.wz-band-part.is-focus { flex-grow: 1.5; }
.wz-band.is-strip .wz-band-parts { overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: thin; padding-bottom: 2px; }
.wz-band.is-strip .wz-band-part { flex: 0 0 168px; scroll-snap-align: start; }
.wz-band-button { flex: 1; min-width: 0; align-content: start; border: 0; background: none; font: inherit; color: inherit; text-align: left; padding: 8px 10px 9px; border-radius: 6px 6px 2px 2px; box-shadow: inset 0 -3px 0 var(--wz-n-200); cursor: pointer; }
.wz-band-button .wz-nav-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.wz-band-part.is-done .wz-band-button { box-shadow: inset 0 -3px 0 var(--wz-sky-700); }
.wz-band-part.is-now .wz-band-button { box-shadow: inset 0 -3px 0 var(--wz-navy-500); }
.wz-band-part.is-skipped .wz-band-button { box-shadow: none; background-image: linear-gradient(90deg, var(--wz-n-300) 50%, transparent 50%); background-size: 8px 3px; background-repeat: repeat-x; background-position: bottom; }
.wz-band-part.is-focus .wz-band-button { background-color: var(--wz-sky-50); }
.wz-band-button:hover { background-color: var(--wz-n-100); }
.wz-band-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 2px 4px 0; }
.wz-band-chip { max-width: 100%; display: inline-flex; align-items: baseline; gap: 6px; border: 1px solid var(--wz-n-300); background: var(--wz-paper); border-radius: 999px; padding: 4px 12px; font: inherit; font-size: 13px; line-height: 18px; color: inherit; text-align: left; }
button.wz-band-chip { cursor: pointer; }
button.wz-band-chip:hover { border-color: var(--wz-sky-500); }
.wz-band-chip .wz-nav-label { flex: 0 1 auto; min-width: 3em; color: var(--wz-n-600); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wz-band-chip .wz-nav-value { flex: 0 1 auto; min-width: 0; color: var(--wz-navy-500); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wz-band-chip.is-now { background: var(--wz-sky-50); border-color: var(--wz-sky-700); }
.wz-band-chip.is-now .wz-nav-value { color: var(--wz-sky-800); font-weight: 700; }
.wz-band-chip.is-kept { border-style: dashed; }
.wz-band-chip .wz-tag { padding: 0 6px; }
.wz-band-none { font-size: 13px; line-height: 18px; color: var(--wz-n-600); padding: 2px 6px; }

/* first screen */
.wz-start .wz-card-body { gap: 28px; }
@media (min-width: 600px) { .wz-start .wz-card-body { padding: 40px 40px 32px; } }
.wz-start .wz-kicker { font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--wz-sky-800); }
.wz-start-steps .wz-h3 { margin-bottom: 12px; }
.wz-plan { display: flex; flex-direction: column; }
.wz-plan-item { position: relative; display: flex; gap: 14px; padding-bottom: 16px; }
.wz-plan-item:last-child { padding-bottom: 0; }
.wz-plan-item:not(:last-child)::before { content: ""; position: absolute; left: 13px; top: 30px; bottom: 2px; width: 2px; border-radius: 1px; background: var(--wz-progress-light); }
.wz-plan-mark { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; background: var(--wz-navy-50); color: var(--wz-navy-500); font-size: 13px; font-weight: 700; }
.wz-plan-result .wz-plan-mark { background: var(--wz-sky-700); color: var(--wz-on-fill); }
.wz-plan-text { display: flex; flex-direction: column; min-width: 0; padding-top: 2px; }
.wz-plan-title { font-size: 16px; line-height: 24px; font-weight: 500; color: var(--wz-navy-500); }
.wz-plan-needs { font-size: 14px; line-height: 20px; color: var(--wz-n-600); }
.wz-start-actions { justify-content: flex-start; padding-top: 0; }
.wz-start .wz-disclaimer { padding-top: 16px; border-top: 1px solid var(--wz-n-200); }

/* ------------------------------------------------------------ form mode: fields */
.wz-form { display: flex; flex-direction: column; gap: 24px; }
.wz-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; min-width: 0; }
.wz-part { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.wz-part + .wz-part { border-top: 1px solid var(--wz-n-200); padding-top: 20px; }
.wz-part-title { font-size: 16px; line-height: 24px; font-weight: 500; letter-spacing: 0; margin: 0; }
.wz-note { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--wz-r-box); border-left: 3px solid var(--wz-sky-700); background: var(--wz-sky-50); color: var(--wz-ink); font-size: 14px; line-height: 20px; }
.wz-note > .wz-icon { flex: none; margin-top: 2px; color: var(--wz-accent-text); }
.wz-note-text { min-width: 0; }
.wz-note-caution { border-left-color: var(--wz-warning); background: var(--wz-warning-bg); }
.wz-note-caution > .wz-icon { color: var(--wz-warning); }
.wz-note-positive { border-left-color: var(--wz-success); background: var(--wz-success-bg); }
.wz-note-positive > .wz-icon { color: var(--wz-success); }
.wz-text { color: var(--wz-ink); font-size: 15px; line-height: 22px; }
.wz-quote { margin: 0; padding: 4px 0 4px 16px; border-left: 3px solid var(--wz-n-200); }
.wz-quote blockquote { margin: 0; color: var(--wz-n-600); font-size: 15px; line-height: 22px; font-style: italic; }
.wz-quote figcaption { margin-top: 6px; color: var(--wz-n-600); font-size: 13px; line-height: 18px; }
.wz-quote figcaption::before { content: '\u2014 '; }
.wz-picture { margin: 0; }
.wz-picture-img { display: block; max-width: 100%; height: auto; max-height: 480px; border-radius: var(--wz-r-box); }
.wz-picture figcaption { margin-top: 6px; color: var(--wz-n-600); font-size: 13px; line-height: 18px; }
.wz-img-missing { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 6px 10px; border: 1px dashed var(--wz-n-300); border-radius: var(--wz-r-ctl); color: var(--wz-n-600); font-size: 12px; line-height: 16px; overflow-wrap: anywhere; }
.wz-icon-img { display: block; object-fit: contain; }
.wz-cell[data-off] { visibility: hidden; }
.wz-fields > * { grid-column: 1 / -1; min-width: 0; }
@media (min-width: 520px) { .wz-fields > .wz-field-half { grid-column: span 1; } }
/* look.fields: columns. A one-line text is next to another short field when the card is wide (the class wz-cols). single: one field in each row. */
.wz-cols .wz-fields > .wz-field-short { grid-column: span 1; }
.wz-fields-single .wz-fields > :is(.wz-field-half, .wz-field-short) { grid-column: 1 / -1; max-width: 560px; }
.wz-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.wz-label { display: flex; align-items: baseline; gap: 8px; font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-ink); }
.wz-mark { font-size: 12px; line-height: 16px; font-weight: 400; color: var(--wz-n-600); }
.wz-mark-required { color: var(--wz-danger); font-size: 15px; font-weight: 700; margin-left: -4px; }
.wz-input { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-paper); font-size: 16px; line-height: 24px; color: var(--wz-ink); }
.wz-input::placeholder { color: var(--wz-faint); }
.wz-input:hover { border-color: var(--wz-navy-300); }
.wz-input:focus-visible { outline: none; border-color: var(--wz-sky-500); box-shadow: 0 0 0 1px var(--wz-sky-500); border-radius: var(--wz-r-ctl); }
.wz-input[aria-invalid="true"] { border-color: var(--wz-danger); box-shadow: 0 0 0 1px var(--wz-danger); }
.wz-input-number { font-variant-numeric: tabular-nums; }
.wz-field-text > .wz-input, .wz-field-duration > .wz-input { max-width: 480px; }
.wz-textarea { resize: vertical; }
.wz-select { appearance: none; padding-right: 36px; background-image: linear-gradient(45deg, transparent 50%, var(--wz-navy-300) 50%), linear-gradient(135deg, var(--wz-navy-300) 50%, transparent 50%); background-position: calc(100% - 18px) 50%, calc(100% - 13px) 50%; background-size: 5px 5px, 5px 5px; background-repeat: no-repeat; }
.wz-input-unit { display: flex; align-items: center; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-ctl); background: var(--wz-paper); }
.wz-input-unit:hover { border-color: var(--wz-navy-300); }
.wz-input-unit:focus-within { border-color: var(--wz-sky-500); box-shadow: 0 0 0 1px var(--wz-sky-500); }
.wz-input-unit:has([aria-invalid="true"]) { border-color: var(--wz-danger); box-shadow: 0 0 0 1px var(--wz-danger); }
.wz-input-unit .wz-input, .wz-input-unit .wz-input:focus-visible, .wz-input-unit .wz-input[aria-invalid="true"] { flex: 1; min-width: 0; min-height: 42px; border: 0; box-shadow: none; background: transparent; }
.wz-unit { flex: none; padding: 0 12px 0 4px; font-size: 15px; color: var(--wz-n-600); white-space: nowrap; }
.wz-field-help { font-size: 14px; line-height: 20px; color: var(--wz-n-600); }
.wz-field-error { font-size: 14px; line-height: 20px; color: var(--wz-danger); font-weight: 500; }
.wz-radios { display: flex; flex-direction: column; gap: 8px; }
.wz-radios-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); }
.wz-radio-row { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 14px; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); cursor: pointer; font-size: 16px; color: var(--wz-navy-500); background: var(--wz-paper); transition: background 120ms, border-color 120ms; }
.wz-radio-row:hover { background: var(--wz-sky-50); border-color: var(--wz-sky-500); }
.wz-radio-row:has(.wz-radio:checked) { border-color: var(--wz-sky-700); box-shadow: inset 0 0 0 1px var(--wz-sky-700); background: var(--wz-sky-50); font-weight: 500; }
.wz-radio-row:has(.wz-radio:focus-visible) { outline: 2px solid var(--wz-sky-500); outline-offset: 2px; }
/* a chosen chip is filled: after the radio rows, which have the same weight */
.wz-display-chips :is(.wz-option-check, .wz-radio-row):has(:checked) { background: var(--wz-sky-700); border-color: var(--wz-sky-700); box-shadow: none; color: var(--wz-on-fill); }
.wz-display-chips :is(.wz-option-check, .wz-radio-row):has(:checked) :is(.wz-choice-mark, .wz-option-icon) { color: var(--wz-on-fill); }
.wz-seg-group { display: inline-flex; align-self: flex-start; border: 1px solid var(--wz-n-300); border-radius: var(--wz-r-box); background: var(--wz-paper); overflow: hidden; }
.wz-seg-option { position: relative; display: flex; cursor: pointer; }
.wz-seg-option + .wz-seg-option { border-left: 1px solid var(--wz-n-300); }
.wz-seg-text { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 42px; min-width: 76px; padding: 0 16px; font-size: 15px; font-weight: 500; color: var(--wz-navy-500); transition: background 120ms, color 120ms; }
.wz-seg-text .wz-icon { display: none; }
.wz-seg-option:hover .wz-seg-text { background: var(--wz-sky-50); }
.wz-seg-option input:checked + .wz-seg-text { background: var(--wz-sky-700); color: var(--wz-on-fill); }
.wz-seg-option input:checked + .wz-seg-text .wz-icon { display: block; }
.wz-seg-option input:focus-visible + .wz-seg-text { outline: 2px solid var(--wz-navy-500); outline-offset: -4px; border-radius: var(--wz-r-box); }
/* a form field with display: segments: equal parts that fit the field, also four of them on a phone */
.wz-seg-group.wz-display-segments { display: grid; width: 100%; align-self: stretch; }
.wz-display-segments .wz-seg-text { flex: 1; min-width: 0; padding: 6px 10px; text-align: center; overflow-wrap: anywhere; }
.wz-group { border: 1px solid var(--wz-n-200) !important; border-radius: var(--wz-r-card); padding: 12px 16px 16px !important; display: flex; flex-direction: column; gap: 12px; }
.wz-group > legend { padding: 0 6px !important; margin-left: -6px; color: var(--wz-navy-500); }

/* ------------------------------------------------------------ form mode: lists */
.wz-list-block { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.wz-list-block + .wz-list-block { padding-top: 8px; }
.wz-list-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; min-height: 36px; }
.wz-list-title { display: flex; align-items: center; gap: 8px; font-size: 18px; line-height: 26px; font-weight: 500; color: var(--wz-navy-500); }
.wz-count { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; padding: 1px 8px; border-radius: 999px; background: var(--wz-navy-50); color: var(--wz-navy-500); font-size: 12px; line-height: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
.wz-add { align-self: flex-start; }
.wz-empty { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; padding: 16px; border: 1px dashed var(--wz-navy-300); border-radius: var(--wz-r-card); background: var(--wz-sand); }
.wz-empty-text { font-size: 15px; line-height: 22px; color: var(--wz-n-600); }
.wz-items { display: flex; flex-direction: column; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); background: var(--wz-paper); overflow: clip; }
.wz-item + .wz-item { border-top: 1px solid var(--wz-n-200); }
.wz-item-toggle { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 8px 12px; border: 0; background: none; text-align: left; color: var(--wz-navy-500); }
.wz-item-toggle:hover { background: var(--wz-sky-50); }
.wz-item-toggle:focus-visible { outline-offset: -2px; border-radius: var(--wz-r-box); }
.wz-item-toggle .wz-icon-chevron { color: var(--wz-navy-300); transition: transform 120ms; }
.wz-item-toggle[aria-expanded="true"] .wz-icon-chevron { transform: rotate(90deg); }
.wz-item-no { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 6px; border-radius: 999px; background: var(--wz-navy-50); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
.wz-item-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.wz-item-title { font-size: 15px; line-height: 22px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wz-item-summary { font-size: 13px; line-height: 18px; color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
@media (min-width: 600px) { .wz-item-text { flex-direction: row; align-items: baseline; gap: 12px; } .wz-item-title { flex: none; max-width: 60%; } .wz-item-summary { display: block; font-size: 14px; line-height: 20px; white-space: nowrap; text-overflow: ellipsis; } }
.wz-item-flag { display: none; flex: none; padding: 2px 10px; border-radius: 999px; background: var(--wz-danger-bg); color: var(--wz-danger); font-size: 12px; line-height: 16px; font-weight: 500; }
.wz-item.has-problem .wz-item-flag { display: inline-flex; }
.wz-item.is-open > .wz-item-head .wz-item-toggle { background: var(--wz-sand); }
.wz-item.is-open > .wz-item-head .wz-item-no { background: var(--wz-fill-strong); color: var(--wz-on-fill); }
.wz-item-body { display: flex; flex-direction: column; gap: 16px; padding: 16px 12px 12px; border-top: 1px solid var(--wz-n-200); }
@media (min-width: 600px) { .wz-item-body { padding: 20px 16px 12px; } }
.wz-item-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding-top: 12px; border-top: 1px solid var(--wz-n-200); }
.wz-item-tools-right { display: flex; gap: 2px; margin-left: auto; }
.wz-icon-btn { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: var(--wz-r-box); background: none; color: var(--wz-n-600); transition: background 120ms, color 120ms; }
.wz-icon-btn:hover:not(:disabled) { background: var(--wz-navy-50); color: var(--wz-navy-500); }
.wz-icon-btn[data-action="remove"]:hover:not(:disabled) { background: var(--wz-danger-bg); color: var(--wz-danger); }
.wz-icon-btn:disabled { color: var(--wz-n-300); }
.wz-list-nested { padding: 12px; border-radius: var(--wz-r-card); background: var(--wz-sand); }
.wz-list-nested .wz-list-title { font-size: 15px; line-height: 22px; }
.wz-list-nested .wz-list-head { min-height: 0; }
.wz-list-nested .wz-empty { background: var(--wz-paper); padding: 12px; }
.wz-values { display: flex; flex-direction: column; gap: 8px; }
.wz-value-item { display: flex; align-items: flex-start; gap: 4px; }
.wz-value-item > .wz-cell { flex: 1; max-width: 480px; }
/* a small flat group as rows of a table */
.wz-rows { display: flex; flex-direction: column; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); background: var(--wz-paper); overflow: clip; }
.wz-row { display: grid; align-items: center; gap: 4px 8px; padding: 6px 4px 6px 8px; }
.wz-row + .wz-row { border-top: 1px solid var(--wz-n-200); }
.wz-row-head { padding-top: 7px; padding-bottom: 7px; background: var(--wz-sand); font-size: 13px; line-height: 20px; font-weight: 500; color: var(--wz-n-600); }
/* a long column name takes a second line: it is not cut */
.wz-row-head { align-items: end; }
.wz-row-th { min-width: 0; padding-left: 2px; overflow-wrap: break-word; }
.wz-row-unit { margin-left: 4px; font-weight: 400; }
.wz-row-no { font-size: 12px; font-weight: 700; color: var(--wz-n-500); text-align: center; font-variant-numeric: tabular-nums; }
/* the number of an item is its handle: drag it to move the item */
.wz-drag { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.wz-row-no.wz-drag { align-self: stretch; display: inline-flex; align-items: center; justify-content: center; min-width: 24px; min-height: 36px; border-radius: var(--wz-r-ctl); }
.wz-row-no.wz-drag:hover, .wz-item-no.wz-drag:hover { background: var(--wz-navy-100, var(--wz-navy-50)); color: var(--wz-navy-500); }
.wz-value-no { flex: none; margin-top: 4px; }
.wz-dragging { position: relative; z-index: 2; background: var(--wz-paper); box-shadow: 0 6px 18px rgba(0, 32, 70, 0.18); border-radius: var(--wz-r-box); opacity: 0.96; }
.wz-dragging .wz-drag { cursor: grabbing; }
.wz-sorting { user-select: none; -webkit-user-select: none; }
.wz-drop-before { box-shadow: inset 0 3px 0 var(--wz-navy-500); }
.wz-drop-after { box-shadow: inset 0 -3px 0 var(--wz-navy-500); }
@media (prefers-reduced-motion: no-preference) { .wz-sorting > [data-item]:not(.wz-dragging) { transition: box-shadow 80ms; } }
/* search in a long list and in a long choice list */
.wz-search { min-height: 36px; max-width: 240px; padding: 5px 10px; font-size: 14px; line-height: 20px; }
.wz-list-head .wz-search { flex: 1 1 140px; margin-left: auto; }
.wz-choice-search { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-bottom: 4px; }
.wz-search-status { font-size: 13px; line-height: 18px; color: var(--wz-n-600); }
.wz-row-tools { display: flex; justify-content: flex-end; }
.wz-row-tools .wz-icon-btn { width: 36px; height: 36px; }
.wz-row-errors { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 2px; padding: 0 4px 2px 34px; }
.wz-row-errors:not(:has(.wz-field-error:not([hidden]))) { display: none; }
.wz-cell { min-width: 0; }
.wz-cell .wz-input { min-height: 40px; padding: 6px 9px; font-size: 15px; line-height: 22px; }
.wz-cell .wz-select { padding-right: 26px; background-position: calc(100% - 14px) 50%, calc(100% - 9px) 50%; }
.wz-cell .wz-seg-group { display: flex; }
.wz-cell .wz-seg-option { flex: 1; }
.wz-cell .wz-seg-text { flex: 1; min-height: 38px; min-width: 0; padding: 0 8px; font-size: 14px; }
.wz-cell .wz-seg-option input:checked + .wz-seg-text .wz-icon { display: none; }
.wz-row:focus-within { background: var(--wz-sky-50); }
.wz-row-head:focus-within { background: var(--wz-sand); }
/* the rows of an outline are not rows of a table */
.wz-tree .wz-route-line > .wz-row, .wz-tree :is(.wz-route-part, .wz-route-group) > .wz-row { align-items: start; gap: 8px; padding: 5px 6px; }

/* what was entered on the earlier steps */
.wz-sofar { margin-top: 16px; padding: 16px 16px 8px; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); }
@media (min-width: 600px) { .wz-sofar { padding: 20px 32px 12px; } }
.wz-sofar .wz-h3 { margin-bottom: 4px; }
.wz-sofar-item { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 8px 0; border-top: 1px solid var(--wz-n-200); }
.wz-sofar-item:first-child { border-top: 0; }
.wz-sofar-text { min-width: 0; display: flex; flex-direction: column; }
.wz-sofar-title { font-size: 15px; line-height: 22px; font-weight: 500; color: var(--wz-navy-500); }
.wz-sofar-summary { font-size: 14px; line-height: 20px; color: var(--wz-n-600); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.wz-sofar .wz-link { flex: none; min-height: 36px; }

/* ------------------------------------------------------------ form mode: result */
.wz-outcome { display: flex; flex-direction: column; gap: 12px; padding: 20px 16px; border-radius: var(--wz-r-card); background: var(--wz-navy-50); }
@media (min-width: 600px) { .wz-outcome { padding: 24px; } }
.wz-outcome .wz-kicker { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.wz-outcome .wz-proposed { background: var(--wz-paper); }
.wz-outcome-positive { background: var(--wz-success-bg); }
.wz-outcome-positive .wz-title, .wz-outcome-positive .wz-stat-main dd { color: var(--wz-success-ink); }
.wz-outcome-caution { background: var(--wz-warning-bg); }
.wz-outcome-caution .wz-title, .wz-outcome-caution .wz-stat-main dd { color: var(--wz-warning-ink); }
.wz-outcome-negative { background: var(--wz-danger-bg); }
.wz-outcome-negative .wz-title, .wz-outcome-negative .wz-stat-main dd { color: var(--wz-danger-ink); }
.wz-outcome-value { font-size: 15px; line-height: 22px; color: var(--wz-n-600); }
.wz-outcome-value strong { color: var(--wz-ink); font-weight: 500; }
.wz-stats { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 0; }
.wz-stat { flex: 1 1 150px; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 10px 14px 12px; border-radius: var(--wz-r-box); background: var(--wz-paper); }
.wz-stat dt { font-size: 13px; line-height: 20px; color: var(--wz-n-600); }
.wz-stat dd { font-size: 20px; line-height: 28px; font-weight: 500; color: var(--wz-navy-500); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.wz-stat-main { flex-basis: 100%; padding: 12px 16px 14px; }
.wz-stat-main dd { font-size: 30px; line-height: 38px; font-weight: 700; letter-spacing: -0.01em; }
.wz-outcome-more { padding: 2px 14px; border-radius: var(--wz-r-box); background: var(--wz-paper); }
.wz-outcome-more > .wz-v-scroll, .wz-outcome-more > .wz-v-block { margin: 12px 0; }
.wz-outcome-more > .wz-v-chips, .wz-outcome-more > .wz-v-lines { padding: 12px 0; }
.wz-reasons { display: flex; flex-direction: column; }
.wz-reasons > .wz-h3, .wz-inputs .wz-h3 { margin-bottom: 8px; }
.wz-reason-list { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); overflow: clip; }
.wz-reason + .wz-reason { border-top: 1px solid var(--wz-n-200); }
.wz-reason > .wz-disclosure-button, .wz-reason-line { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 8px 14px; color: var(--wz-navy-500); font-size: 15px; line-height: 22px; font-weight: 500; }
.wz-reason > .wz-disclosure-button:hover { background: var(--wz-sky-50); color: var(--wz-navy-500); }
.wz-reason > .wz-disclosure-button:focus-visible { outline-offset: -2px; border-radius: var(--wz-r-box); }
.wz-reason > .wz-disclosure-button > .wz-icon { color: var(--wz-navy-300); }
.wz-reason > .wz-disclosure-button > span, .wz-reason-line { justify-content: space-between; }
.wz-reason > .wz-disclosure-button > span { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.wz-reason-line { padding-left: 40px; gap: 12px; }
.wz-reason-label { min-width: 0; }
.wz-reason .wz-pill { flex: 0 0 auto; max-width: 58%; white-space: normal; text-align: right; font-size: 13px; line-height: 18px; padding: 3px 10px; border-radius: 12px; font-variant-numeric: tabular-nums; }
.wz-reason-body.wz-disclosure-body { display: flex; flex-direction: column; gap: 10px; padding: 2px 14px 14px; }
@media (min-width: 600px) { .wz-reason-body.wz-disclosure-body { padding-left: 40px; } }
.wz-rules { display: flex; flex-direction: column; gap: 4px; }
.wz-rule { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; font-size: 14px; line-height: 22px; color: var(--wz-n-600); }
.wz-rule-no { font-size: 12px; font-weight: 700; color: var(--wz-navy-300); white-space: nowrap; }
.wz-inputs-disclosure { border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); overflow: clip; }
.wz-inputs-disclosure > .wz-disclosure-button { min-height: 48px; padding: 8px 14px; color: var(--wz-navy-500); font-weight: 700; }
.wz-inputs-disclosure > .wz-disclosure-button:hover { background: var(--wz-sky-50); }
.wz-inputs-disclosure > .wz-disclosure-button > .wz-icon { color: var(--wz-navy-300); }
.wz-inputs-disclosure > .wz-disclosure-button:focus-visible { outline-offset: -2px; border-radius: var(--wz-r-box); }
.wz-summary.wz-disclosure-body { display: flex; flex-direction: column; gap: 20px; padding: 4px 14px 16px; }
.wz-summary-group { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.wz-summary-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 2px; border-bottom: 2px solid var(--wz-navy-50); }
.wz-summary-head .wz-h4 { margin: 0; font-size: 15px; }
.wz-result .wz-export { display: contents; }
.wz-result-bar { position: sticky; bottom: 0; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 12px 16px; border-top: 1px solid var(--wz-n-200); border-radius: 0 0 var(--wz-r-card) var(--wz-r-card); background: var(--wz-glass); box-shadow: 0 -6px 16px rgba(0, 55, 85, 0.06); }
@media (min-width: 600px) { .wz-result-bar { padding: 12px 32px; } }
.wz-result-bar .wz-export-buttons { margin-left: auto; justify-content: flex-end; }
@media (max-width: 899px) {
  /* a narrow bar keeps one line: the less used actions show their icon only (the name stays for screen readers and as a tooltip) */
  .wz-result-bar { flex-wrap: nowrap; }
  .wz-result-bar .wz-export-buttons { flex-wrap: nowrap; }
  .wz-result-bar .wz-export-buttons .wz-btn:not(.wz-btn-primary) { padding: 0; width: 44px; }
  .wz-result-bar .wz-export-buttons .wz-btn:not(.wz-btn-primary) .wz-btn-label { display: block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
/* with a Submit button the bar has one action more: the same one line, at each width. The group of buttons may still wrap: the message after Submit takes a line of its own. */
.wz-result-bar:has(.wz-export-buttons .wz-btn-primary) { flex-wrap: nowrap; }
.wz-result-bar .wz-export-buttons:has(.wz-btn-primary) .wz-btn:not(.wz-btn-primary) { padding: 0; width: 44px; }
.wz-result-bar .wz-export-buttons:has(.wz-btn-primary) .wz-btn:not(.wz-btn-primary) .wz-btn-label { display: block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 479px) {
  /* a phone: Back is an arrow, and Print is left out (the record can still be copied and downloaded) */
  .wz-result-bar { padding: 10px 12px; gap: 8px; }
  .wz-result-bar .wz-btn-primary { padding: 0 14px; }
  .wz-result-bar > .wz-btn { padding: 0; width: 44px; }
  .wz-result-bar > .wz-btn .wz-btn-label { display: block; position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .wz-result-bar [data-action="print"] { display: none; }
}

/* ------------------------------------------------------------ "?" tips and help texts */
.wz-tip-btn { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; margin-left: 2px; border: 1px solid var(--wz-n-300); border-radius: 999px; background: var(--wz-paper); color: var(--wz-accent-text); vertical-align: middle; transition: background 120ms, border-color 120ms, color 120ms; }
.wz-tip-btn:hover { background: var(--wz-sky-50); border-color: var(--wz-sky-500); }
.wz-tip-btn[aria-expanded="true"] { background: var(--wz-sky-700); border-color: var(--wz-sky-700); color: var(--wz-on-fill); }
.wz-tip-btn:focus-visible { border-radius: 999px; }
.wz-tip-btn .wz-icon path { stroke-width: 1.9; }
.wz-title .wz-tip-btn { position: relative; top: -3px; margin-left: 8px; }
.wz-list-title .wz-tip-btn { margin-left: 0; }
.wz-tip-slot { position: absolute; width: 0; height: 0; }
.wz-tip-slot-inline { position: static; }
.wz-tip { position: fixed; z-index: 50; top: 0; left: 0; width: max-content; max-width: min(360px, calc(100vw - 16px)); overflow: auto; overscroll-behavior: contain; padding: 12px 40px 12px 14px; background: var(--wz-paper); color: var(--wz-ink); border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); box-shadow: 0 2px 4px rgba(0, 55, 85, 0.08), 0 10px 28px rgba(0, 55, 85, 0.18); font: 400 14px/20px var(--wz-font); letter-spacing: normal; text-transform: none; text-align: left; white-space: normal; }
.wz-tip-title { font-weight: 600; color: var(--wz-navy-500); margin-bottom: 4px; }
.wz-tip-note { margin-top: 8px; font-size: 13px; line-height: 18px; color: var(--wz-n-600); }
.wz-tip-close { position: absolute; top: 6px; right: 6px; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--wz-r-box); background: none; color: var(--wz-n-600); }
.wz-tip-close:hover { background: var(--wz-n-100); color: var(--wz-navy-500); }
.wz-rich { display: flex; flex-direction: column; gap: 8px; }
.wz-rich ol.wz-list { list-style: decimal; padding-left: 22px; }
.wz-rich ol.wz-list > li { padding-left: 2px; }
.wz-rich ol.wz-list > li::before { display: none; }
.wz-rich strong { font-weight: 600; }
.wz-md-link { color: var(--wz-accent-text); text-decoration: underline; text-underline-offset: 2px; }
.wz-md-link:hover { color: var(--wz-sky-800); }
.wz-link-address { font: 13px/20px var(--wz-mono); background: var(--wz-n-100); border-radius: 3px; padding: 1px 5px; color: var(--wz-navy-500); user-select: all; -webkit-user-select: all; overflow-wrap: anywhere; }
.wz-link-copy { border: 0; background: none; padding: 0 2px; color: var(--wz-accent-text); font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
.wz-link-status { margin-left: 4px; color: var(--wz-n-600); font-size: 13px; }
.wz-term { display: inline; padding: 0; margin: 0; border: 0; border-radius: 3px; background: none; font: inherit; letter-spacing: inherit; text-align: inherit; color: inherit; text-decoration: underline dotted var(--wz-navy-300); text-decoration-thickness: 1.5px; text-underline-offset: 3px; cursor: help; }
.wz-term:hover { color: var(--wz-sky-800); text-decoration-color: var(--wz-sky-700); }
.wz-term[aria-expanded="true"] { background: var(--wz-sky-50); text-decoration-style: solid; text-decoration-color: var(--wz-sky-700); }
.wz-label-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wz-label-row > .wz-label { min-width: 0; }
.wz-option-row, .wz-choice-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.wz-option-row > .wz-option, .wz-choice-row > .wz-radio-row { flex: 1; min-width: 0; }
.wz-group > legend .wz-tip-btn, .wz-row-th .wz-tip-btn { margin-left: 6px; }

@media (prefers-reduced-motion: reduce) { .wz * { transition: none !important; } }

/* ------------------------------------------------------------ look.layout: the tools of the header */
.wz-top-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 8px; }
.wz-top-tools:empty { display: none; }
.wz-route-btn .wz-route-btn-count { color: var(--wz-n-600); font-weight: 400; }
.wz-route-btn .wz-route-btn-count::before { content: "\xB7"; margin-right: 6px; }
@media (max-width: 479px) { .wz-route-btn .wz-route-btn-count { display: none; } }

/* ------------------------------------------------------------ a narrow wizard (less than 480 px): one button, and the route from the bottom */
.wz-narrow-nav { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; margin: 0 0 12px; padding: 8px 12px 8px 16px; border: 1px solid var(--wz-n-200); border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); color: var(--wz-navy-500); text-align: left; }
.wz-narrow-nav:hover { border-color: var(--wz-sky-500); }
.wz-narrow-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.wz-narrow-here { font-size: 15px; line-height: 20px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wz-narrow-where { font-size: 13px; line-height: 18px; color: var(--wz-n-600); }
.wz-narrow-bar { flex: none; display: flex; gap: 3px; }
.wz-narrow-bar > i { width: 6px; height: 6px; border-radius: 50%; background: var(--wz-n-300); }
.wz-narrow-bar > i.is-done { background: var(--wz-sky-700); }
.wz-narrow-bar > i.is-now { width: 14px; border-radius: 3px; background: var(--wz-sky-500); }
.wz-narrow-bar.is-line { width: 64px; height: 6px; border-radius: 3px; background: var(--wz-n-300); overflow: hidden; }
.wz-narrow-bar.is-line > i { display: block; height: 100%; border-radius: 0; }
.wz-narrow-open { flex: none; display: inline-flex; align-items: center; gap: 4px; font-size: 13px; line-height: 18px; font-weight: 600; color: var(--wz-accent-text); }
.wz-narrow-open .wz-icon { transform: rotate(90deg); }
.wz[data-w="xs"] .wz-drawer { inset: auto 0 0 0; width: 100%; max-width: 100%; height: auto; max-height: 85%; }
.wz[data-w="xs"] .wz-drawer-box { height: auto; max-height: 85vh; border-radius: 12px 12px 0 0; }
.wz[data-w="xs"] .wz-drawer-head { padding-top: 10px; }
.wz[data-w="xs"] .wz-drawer-head::before { content: ""; position: absolute; top: 6px; left: 50%; width: 36px; height: 4px; margin-left: -18px; border-radius: 2px; background: var(--wz-n-300); }
.wz[data-w="xs"] .wz-drawer-box { position: relative; }

/* ------------------------------------------------------------ look.layout: focus */
/* one question, large, in the middle. The route is in a dialog at the side (layout.ts). */
.wz-drawer { position: fixed; inset: 0 auto 0 0; width: min(400px, 100vw); max-width: 100vw; height: 100%; max-height: 100%; margin: 0; padding: 0; border: 0; background: transparent; color: var(--wz-ink); font: 16px/24px var(--wz-font); overflow: visible; }
.wz-drawer::backdrop { background: rgba(0, 25, 40, 0.45); }
.wz-drawer-box { height: 100%; display: flex; flex-direction: column; background: var(--wz-paper); box-shadow: 0 2px 4px rgba(0, 55, 85, 0.08), 0 10px 28px rgba(0, 55, 85, 0.18); }
.wz-drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 14px 8px 10px 20px; border-bottom: 1px solid var(--wz-n-200); }
.wz-drawer-title { display: flex; flex-direction: column; padding-top: 6px; font-size: 16px; line-height: 22px; font-weight: 700; color: var(--wz-navy-500); }
.wz-drawer-body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 10px 10px 24px; font-size: 14px; line-height: 20px; }
.wz-layout-focus .wz-main { padding-top: 2vh; }
.wz-layout-focus .wz-title { font-size: 28px; line-height: 36px; }
@media (min-width: 600px) {
  .wz-layout-focus .wz-title { font-size: 34px; line-height: 42px; }
  .wz-layout-focus .wz-card-body { padding: 40px 40px 32px; gap: 28px; }
}
.wz-layout-focus .wz-display-list .wz-option { min-height: 64px; }
.wz-layout-focus :is(.wz-display-list, .wz-display-cards) .wz-option-label { font-size: 18px; line-height: 26px; }
.wz-layout-focus .wz-input { min-height: 48px; font-size: 17px; }
.wz-layout-focus .wz-actions .wz-btn { min-height: 48px; }

/* ------------------------------------------------------------ look.layout: conversation */
/* the answers so far are a log, as in a chat: the question at the left, the answer at the right */
.wz-convo { display: flex; flex-direction: column; gap: 16px; width: 100%; max-width: 760px; margin: 0 auto; }
.wz-convo-log { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.wz-convo-turn { display: flex; flex-direction: column; gap: 6px; }
.wz-convo-ask { align-self: flex-start; max-width: 85%; background: var(--wz-paper); box-shadow: var(--wz-shadow); border-radius: 2px var(--wz-r-card) var(--wz-r-card) var(--wz-r-card); padding: 10px 16px; }
.wz-convo-stage { margin: 0 0 2px; font-size: 12px; line-height: 16px; color: var(--wz-n-600); }
.wz-convo-question { margin: 0; font-size: 15px; line-height: 22px; color: var(--wz-navy-500); }
.wz-convo-answer { align-self: flex-end; max-width: 85%; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: flex-end; gap: 4px 14px; background: var(--wz-sky-100); border-radius: var(--wz-r-card) 2px var(--wz-r-card) var(--wz-r-card); padding: 10px 16px; }
.wz-convo-said { margin: 0; font-weight: 500; color: var(--wz-navy-500); overflow-wrap: anywhere; white-space: pre-line; }
.wz-convo-answer .wz-link { padding: 0; font-size: 13px; line-height: 20px; }
.wz-convo-now > .wz-card { border-top-left-radius: 2px; }

/* ------------------------------------------------------------ look.layout: document */
/* all parts in the page: a part that is done is one line, and the part where the user is holds the card */
.wz-doc { display: flex; flex-direction: column; gap: 8px; }
.wz-doc-steps { list-style: none; margin: 0; padding: 0; }
/* a form: the card and the rows are up to 1120 px wide. A row has the title, what was entered (or what a step to come needs) and Change. */
.wz-mode-form.wz-layout-document .wz-body-single, .wz-mode-form.wz-layout-document .wz-top { max-width: 1120px; }
.wz-mode-form.wz-layout-document .wz-step-head > :is(.wz-lead, .wz-intro, p) { max-width: 75ch; }
.wz-doc-row { min-height: 48px; padding: 12px 16px; border-radius: var(--wz-r-card); grid-template-columns: 18px minmax(0, 1fr) auto; gap: 2px 12px; align-items: start; }
.wz-doc-row > .wz-row-text { display: contents; }
.wz-doc-row .wz-row-label { grid-column: 2; grid-row: 1; font-size: 16px; line-height: 22px; }
.wz-doc-row .wz-row-sub { grid-column: 2 / -1; grid-row: 2; font-size: 14px; line-height: 20px; }
.wz-doc-row > .wz-doc-change { grid-column: 3; grid-row: 1; }
/* what a step to come needs: two lines at most */
.wz-doc-step.is-later .wz-row-sub { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.wz:is([data-w="l"], [data-w="m"]) .wz-doc-row { grid-template-columns: 18px minmax(160px, 0.32fr) minmax(0, 1fr) auto; }
.wz:is([data-w="l"], [data-w="m"]) .wz-doc-row .wz-row-sub { grid-column: 3; grid-row: 1; padding-top: 1px; }
.wz:is([data-w="l"], [data-w="m"]) .wz-doc-row > .wz-doc-change { grid-column: 4; }
.wz-doc-row > .wz-mk { grid-column: 1; grid-row: 1; margin-top: 3px; }
.wz-doc-step.is-done > .wz-doc-row { background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-doc-step.is-done > .wz-doc-row:hover { background: var(--wz-sky-50); }
.wz-doc-step.is-later > .wz-doc-row { padding-top: 8px; padding-bottom: 8px; min-height: 40px; }
.wz-doc-change { align-self: center; font-size: 14px; line-height: 20px; font-weight: 500; color: var(--wz-accent-text); }
.wz-doc-here { margin: 4px 0; }
/* guided: the parts of the route */
.wz-doc-tree { gap: 8px; }
.wz-doc-tree > .wz-route-part { padding: 6px 8px; border-radius: var(--wz-r-card); background: var(--wz-paper); box-shadow: var(--wz-shadow); }
.wz-doc-tree > .wz-route-part:is(.is-later, .is-skipped) { background: transparent; box-shadow: none; }
.wz-doc-tree > .wz-route-part > .wz-row { min-height: 40px; padding: 8px; font-size: 16px; line-height: 22px; }
.wz-doc-tree > .wz-route-part > .wz-row > .wz-mk { margin-top: 3px; }
.wz-doc-tree > .wz-route-part.is-now { padding-bottom: 10px; }
.wz-doc-tree .wz-doc-here > .wz-card { box-shadow: none; border: 1px solid var(--wz-sky-100); }
.wz-doc-tree .wz-doc-here > .wz-card > .wz-card-body { padding: 20px; gap: 20px; }
@media (max-width: 599px) {
  /* a narrow screen: the lists of the part where the user is do not move to the right, so the card keeps its width */
  .wz-doc-tree .is-now > ol { margin-left: 0; padding-left: 0; border-left: 0; }
}

/* ------------------------------------------------------------ look: theme and density (theme.ts gives the values of a sidecar) */
.wz-surface-white { --wz-page: var(--wz-paper); }
@media screen {
  .wz.wz-dark { color-scheme: dark; --wz-sand: #0E1A22; --wz-sand-2: #13222C; --wz-paper: #16252F; --wz-ink: #E6EDF1; --wz-on-fill: #fff; --wz-navy-50: #1C2E39; --wz-navy-100: #2A3D4A; --wz-navy-300: #8FA9BA; --wz-navy-500: #DCE7EE; --wz-navy-600: #C3D2DB; --wz-fill-strong: #35576B; --wz-n-100: #1E2D37; --wz-n-200: #2A3A45; --wz-n-300: #40525F; --wz-n-500: #8B98A3; --wz-n-600: #A9B5BF; --wz-faint: #7A8893; --wz-sky-800: var(--wz-a-dark-text, #6CCDF2); --wz-accent-text: var(--wz-a-dark-text, #6CCDF2); --wz-sky-500: var(--wz-a-dark-text, #6CCDF2); --wz-accent-hover: var(--wz-a-800, #005F82); --wz-sky-50: var(--wz-a-dark-50, #133140); --wz-sky-100: var(--wz-a-dark-100, #174559); --wz-progress-light: var(--wz-a-dark-100, #174559); --wz-success: #5FBF86; --wz-success-bg: #16301F; --wz-success-ink: #8EDCAE; --wz-warning: #E0A955; --wz-warning-bg: #33270F; --wz-warning-ink: #F5C77E; --wz-danger: #F08A80; --wz-danger-bg: #3A1B19; --wz-danger-ink: #FF9E94; --wz-glass: rgba(22, 37, 47, 0.97); --wz-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 4px 16px rgba(0, 0, 0, 0.3); }
}
@media screen and (prefers-color-scheme: dark) {
  .wz.wz-auto { color-scheme: dark; --wz-sand: #0E1A22; --wz-sand-2: #13222C; --wz-paper: #16252F; --wz-ink: #E6EDF1; --wz-on-fill: #fff; --wz-navy-50: #1C2E39; --wz-navy-100: #2A3D4A; --wz-navy-300: #8FA9BA; --wz-navy-500: #DCE7EE; --wz-navy-600: #C3D2DB; --wz-fill-strong: #35576B; --wz-n-100: #1E2D37; --wz-n-200: #2A3A45; --wz-n-300: #40525F; --wz-n-500: #8B98A3; --wz-n-600: #A9B5BF; --wz-faint: #7A8893; --wz-sky-800: var(--wz-a-dark-text, #6CCDF2); --wz-accent-text: var(--wz-a-dark-text, #6CCDF2); --wz-sky-500: var(--wz-a-dark-text, #6CCDF2); --wz-accent-hover: var(--wz-a-800, #005F82); --wz-sky-50: var(--wz-a-dark-50, #133140); --wz-sky-100: var(--wz-a-dark-100, #174559); --wz-progress-light: var(--wz-a-dark-100, #174559); --wz-success: #5FBF86; --wz-success-bg: #16301F; --wz-success-ink: #8EDCAE; --wz-warning: #E0A955; --wz-warning-bg: #33270F; --wz-warning-ink: #F5C77E; --wz-danger: #F08A80; --wz-danger-bg: #3A1B19; --wz-danger-ink: #FF9E94; --wz-glass: rgba(22, 37, 47, 0.97); --wz-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 4px 16px rgba(0, 0, 0, 0.3); }
}
.wz-compact .wz-card-body { padding: 16px 16px 20px; gap: 16px; }
@media (min-width: 600px) { .wz-compact .wz-card-body { padding: 20px 24px 24px; gap: 16px; } }
.wz-compact.wz-mode-form .wz-card-body, .wz-compact .wz-form { gap: 16px; }
.wz-compact .wz-fields { gap: 14px 12px; }
.wz-compact .wz-title { font-size: 22px; line-height: 28px; }
@media (min-width: 600px) { .wz-compact .wz-title { font-size: 24px; line-height: 32px; } }
.wz-compact .wz-option { min-height: 44px; padding: 8px 12px 8px 14px; }
.wz-compact .wz-options, .wz-compact .wz-fieldset { gap: 6px; }
.wz-compact :is(.wz-display-cards, .wz-display-tiles) { gap: 8px; }
.wz-compact .wz-display-cards :is(.wz-option, .wz-radio-row) { min-height: 80px; padding: 12px; }
.wz-compact .wz-display-tiles :is(.wz-option, .wz-radio-row) { min-height: 104px; padding: 12px 8px; }
.wz-compact .wz-display-chips :is(.wz-option, .wz-radio-row) { min-height: 36px; padding: 4px 12px; }
.wz-compact .wz-display-segments .wz-option { min-height: 40px; }
.wz-compact .wz-radio-row { min-height: 36px; padding: 6px 12px; }
/* only the height: the room at the sides stays, so the arrow of a list box keeps its place */
.wz-compact .wz-input { min-height: 36px; padding-top: 6px; padding-bottom: 6px; }
.wz-compact .wz-btn { min-height: 36px; }

@media print {
  .wz { background: #fff; padding: 0; font-size: 11pt; line-height: 1.45; }
  .wz-top, .wz-body { max-width: none; }
  .wz-body, .wz-body:not(.wz-body-single) { display: block; }
  .wz-card, .wz-route { box-shadow: none; border: 1px solid var(--wz-n-300); margin-bottom: 12pt; break-inside: auto; }
  .wz-body:not(.wz-body-single) { display: flex; flex-direction: column; }
  .wz-route { order: 2; position: static; max-height: none; overflow: visible; }
  .wz-with-panel { display: block; }
  .wz-help-panel { position: static; max-height: none; overflow: visible; box-shadow: none; border: 1px solid var(--wz-n-300); margin-top: 12pt; }
  .wz-tip-btn, .wz-tip-slot, .wz-link-copy, .wz-link-status { display: none !important; }
  .wz-term { text-decoration: none; }
  .wz-route-btn, .wz-doc-change, .wz-drawer { display: none !important; }
  .wz-doc-step.is-done > .wz-doc-row, .wz-doc-tree > .wz-route-part { box-shadow: none; border: 1px solid var(--wz-n-300); }
  .wz-actions, .wz-restart, .wz-export, .wz-link, .wz-export + .wz-actions, .wz-icon-chevron, .wz-tabs, .wz-overview-bar, .wz-narrow-nav, .wz-col, .wz-board, .wz-band, .wz-result-bar, .wz-sofar { display: none !important; }
  .wz-cols-row { display: block; }
  .wz-result .wz-card-body > .wz-h3:last-of-type { display: none; }
  .wz .wz-disclosure-body[hidden] { display: flex !important; }
  .wz .wz-route-disclosure > .wz-disclosure-body[hidden] { display: block !important; }
  .wz .wz-tree :is(.wz-route-part, .wz-route-group) > ol[hidden] { display: flex !important; }
  .wz-disclosure-button { min-height: 0; padding-top: 8pt !important; padding-bottom: 4pt !important; color: var(--wz-navy-500); }
  .wz-design, .wz-rule, .wz-stat, .wz-v-table tr, .wz-gate, .wz-route-line { break-inside: avoid; }
  .wz-title { font-size: 18pt; line-height: 1.25; }
  .wz * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`
);
var WIZARD_CSS = BASE_CSS + VALUE_VIEW_CSS;

// ../wizard/src/compile.ts
var engine = src_exports;
var COMPILER_API_VERSION = 1;
var here = dirname(fileURLToPath(import.meta.url));
var cachedAssets;
async function loadWizardAssets() {
  if (cachedAssets) return cachedAssets;
  const prebuilt = resolve2(here, "assets.json");
  if (existsSync(prebuilt)) return cachedAssets = JSON.parse(readFileSync2(prebuilt, "utf8"));
  const standalone = resolve2(here, "standalone.ts");
  const engineEntry = resolve2(here, "../../engine/src/index.ts");
  if (!existsSync(standalone) || !existsSync(engineEntry)) {
    throw new Error('The wizard scripts are not built. Run "npm run build -w @dmn-workbench/wizard" first.');
  }
  const { build } = await import("esbuild");
  const bundle = async (entry, globalName) => {
    const out = await build({ entryPoints: [entry], bundle: true, format: "iife", target: "es2020", minify: true, write: false, legalComments: "none", ...globalName ? { globalName } : {} });
    return out.outputFiles[0].text;
  };
  cachedAssets = { engineIife: await bundle(engineEntry, "DmnEngine"), runtimeJs: await bundle(standalone) };
  return cachedAssets;
}
function findImportedModels(dmnText, dmnPath, otherFiles = [], allow = () => true) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const parse = (text) => {
    try {
      return engine.parseDmn(text).model;
    } catch {
      return void 0;
    }
  };
  const main = parse(dmnText);
  if (!main) return out;
  seen.add(main.namespace ?? "");
  const byNamespace = (folder, namespace) => {
    let names = [];
    try {
      names = readdirSync(folder).filter((n) => /\.dmn$/i.test(n)).sort();
    } catch {
    }
    for (const path of [...names.map((n) => resolve2(folder, n)), ...otherFiles.map((f) => resolve2(f))]) {
      try {
        if (!allow(path)) continue;
        const text = readFileSync2(path, "utf8");
        if (parse(text)?.namespace === namespace) return { path, text };
      } catch {
      }
    }
    return void 0;
  };
  const queue = [{ model: main, path: resolve2(dmnPath) }];
  for (let item = queue.shift(); item; item = queue.shift()) {
    for (const imp of item.model.imports ?? []) {
      const ns = imp.namespace ?? "";
      if (!ns || seen.has(ns)) continue;
      const folder = dirname(item.path);
      let found;
      const uri = (imp.locationURI ?? "").trim();
      if (uri && !/^[a-z][a-z0-9+.-]*:/i.test(uri)) {
        const path = resolve2(folder, uri);
        try {
          if (allow(path) && existsSync(path)) {
            const text = readFileSync2(path, "utf8");
            if (parse(text)?.namespace === ns) found = { path, text };
          }
        } catch {
        }
      }
      found ??= byNamespace(folder, ns);
      if (!found) continue;
      seen.add(ns);
      out.push(found.text);
      const model = parse(found.text);
      if (model) queue.push({ model, path: found.path });
    }
  }
  return out;
}
var sha256 = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
var safeScript = (js) => js.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
var escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var BOOT_CSS = `.wz-boot-error,noscript{display:block;max-width:560px;margin:48px auto;padding:16px;font:16px/24px system-ui,sans-serif;color:#B3261E}`;
var PAGE_CSS = `html,body{margin:0;min-height:100%;background:#F6F4F2}body{min-height:100vh}#wizard-root{min-height:100vh}#wizard-root>.wz{min-height:100vh}${BOOT_CSS}`;
var FLOW_PAGE_CSS = `html,body{margin:0;background:#F6F4F2}${BOOT_CSS}`;
var PLACEHOLDER_BASE = /^__[A-Z0-9_]+__\/?$/;
var isFullAddress = (base) => /^https?:\/\/[^/]/i.test(base);
function scriptBaseProblem(base) {
  if (/[\s"'<>;,`\\]/.test(base)) return '"scriptBaseUrl" must not have a space, a quote, a backtick, a comma, a semicolon, a backslash, "<" or ">".';
  if (/^[a-z][a-z0-9+.-]*:/i.test(base) && !isFullAddress(base)) return '"scriptBaseUrl" must be a path, a placeholder such as __SCRIPT_BASE__, or an address that starts with https:// or http://.';
  if (base.startsWith("//")) return '"scriptBaseUrl" must not start with "//". Give the full address with https://.';
  return "";
}
var nameHash = (text) => createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16);
function wizardScriptFiles(assets, scriptBaseUrl = "") {
  const base = scriptBaseUrl && !scriptBaseUrl.endsWith("/") ? scriptBaseUrl + "/" : scriptBaseUrl;
  const file = (role, text) => {
    const name = `dmn-wizard-${role}.${nameHash(text)}.js`;
    return { role, name, url: base + name, text, bytes: Buffer.byteLength(text, "utf8") };
  };
  return [file("engine", assets.engineIife), file("runtime", assets.runtimeJs)];
}
function buildWizardHtml(bundle, assets, options = {}) {
  const confluence = options.target === "confluence";
  const css = (confluence ? FLOW_PAGE_CSS : PAGE_CSS) + pageCss(bundle.sidecar?.look) + WIZARD_CSS;
  const data = JSON.stringify(bundle).replace(/</g, "\\u003c");
  const title = bundle.sidecar?.presentation?.title ?? bundle.meta.modelFile ?? "Wizard";
  let scriptSrc;
  let scriptTags;
  if (options.scripts === "external") {
    const base = options.scriptBaseUrl ?? "";
    const files = wizardScriptFiles(assets, base);
    scriptSrc = isFullAddress(base) || PLACEHOLDER_BASE.test(base) ? files.map((f) => f.url).join(" ") : `'self'`;
    scriptTags = files.map((f) => `<script src="${escapeHtml(f.url)}"></script>`);
  } else {
    const engineJs = safeScript(assets.engineIife);
    const runtimeJs = safeScript(assets.runtimeJs);
    scriptSrc = `${sha256(engineJs)} ${sha256(runtimeJs)}`;
    scriptTags = [`<script>${engineJs}</script>`, `<script>${runtimeJs}</script>`];
  }
  const csp = [`default-src 'none'`, `script-src ${scriptSrc}`, `style-src ${sha256(css)}`, `img-src data:`, `base-uri 'none'`, `form-action 'none'`].join("; ");
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    // In the HTML macro of Confluence the frame of the macro isolates the wizard, and the tag would block the script of the macro.
    ...confluence ? [] : [`<meta http-equiv="Content-Security-Policy" content="${csp}">`],
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    '<meta name="generator" content="DMN Workbench wizard">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${css}</style>`,
    "</head>",
    "<body>",
    '<div id="wizard-root"><noscript>This guide needs JavaScript. Open the file in a browser with JavaScript on.</noscript></div>',
    `<script type="application/json" id="wizard-data">${data}</script>`,
    ...scriptTags,
    "</body>",
    "</html>",
    ""
  ].join("\n");
}
function readOverrides(fileOrJson) {
  let text = fileOrJson;
  let from = "The overrides";
  if (!fileOrJson.trim().startsWith("{")) {
    if (!existsSync(fileOrJson)) return { error: `The overrides file "${fileOrJson}" does not exist.` };
    text = readFileSync2(fileOrJson, "utf8");
    from = `The overrides file "${fileOrJson}"`;
  }
  const parsed = parseSidecarYaml(text);
  if (hasErrors(parsed.problems)) return { error: `${from} cannot be read. ${parsed.problems[0].message}` };
  const wrong = overridesProblem(parsed.data);
  if (wrong) return { error: `${from}: ${wrong}` };
  return { overrides: parsed.data };
}
function builtAtOf(asked, readFiles) {
  if (asked === "now") return (/* @__PURE__ */ new Date()).toISOString();
  if (asked === "none") return void 0;
  if (asked !== void 0 && asked !== "inputs") return asked;
  let newest = 0;
  for (const file of readFiles) {
    try {
      newest = Math.max(newest, statSync2(file).mtimeMs);
    } catch {
    }
  }
  return newest ? new Date(Math.floor(newest / 1e3) * 1e3).toISOString() : void 0;
}
async function compileWizard(input) {
  const fail = (message, path = "") => ({ ok: false, mode: "form", problems: [{ severity: "error", path, message }] });
  if (input.scripts !== void 0 && input.scripts !== "inline" && input.scripts !== "external") return fail(`"scripts" must be "inline" or "external", but it is ${JSON.stringify(input.scripts)}.`, "scripts");
  const external = input.scripts === "external";
  if (input.scriptBaseUrl !== void 0 && typeof input.scriptBaseUrl !== "string") return fail('"scriptBaseUrl" must be text.', "scriptBaseUrl");
  if (input.scriptBaseUrl && !external) return fail('"scriptBaseUrl" is only for scripts: "external".', "scriptBaseUrl");
  const baseProblem = scriptBaseProblem(input.scriptBaseUrl ?? "");
  if (baseProblem) return fail(baseProblem, "scriptBaseUrl");
  if (input.target !== void 0 && input.target !== "standard" && input.target !== "confluence") return fail(`"target" must be "standard" or "confluence", but it is ${JSON.stringify(input.target)}.`, "target");
  const confluence = input.target === "confluence";
  if (confluence && external) return fail('A build for Confluence has its scripts inline: the HTML macro takes one file. Leave out "scripts": "external".', "scripts");
  if (input.builtAt !== void 0 && (typeof input.builtAt !== "string" || !input.builtAt.trim())) return fail('"builtAt" must be text that is not empty: "inputs", "now", "none" or a time.', "builtAt");
  const readFiles = [];
  let sidecarText = input.sidecarText;
  if (sidecarText === void 0 && input.sidecarPath) {
    if (!existsSync(input.sidecarPath)) return fail(`The sidecar file "${input.sidecarPath}" does not exist.`);
    sidecarText = readFileSync2(input.sidecarPath, "utf8");
    readFiles.push(input.sidecarPath);
  }
  if (sidecarText === void 0 && input.dmnText === void 0 && !input.dmnPath) return fail("Give a sidecar file or a DMN file.");
  let dmnPath = input.dmnPath;
  let dmnText = input.dmnText;
  if (dmnText === void 0 && !dmnPath && sidecarText !== void 0) {
    const parsed = parseSidecarYaml(sidecarText);
    if (hasErrors(parsed.problems)) return { ok: false, mode: "form", problems: parsed.problems };
    const named = parsed.data?.model?.file;
    if (typeof named !== "string" || !named.trim()) return fail('The sidecar does not name its DMN file. Add "model.file", or give the DMN file.', "model.file");
    dmnPath = resolve2(dirname(input.sidecarPath ?? "."), basename(named.trim()));
  }
  if (dmnText === void 0) {
    if (!dmnPath || !existsSync(dmnPath)) return fail(`The DMN file "${dmnPath}" does not exist.`, "model.file");
    dmnText = readFileSync2(dmnPath, "utf8");
    readFiles.push(dmnPath);
  }
  const imports = input.imports ?? (dmnPath ? findImportedModels(dmnText, dmnPath) : []);
  const checked = validateWizard({ sidecarText, xml: dmnText, fileName: dmnPath, imports, ...input.sidecarOverrides !== void 0 ? { sidecarOverrides: input.sidecarOverrides } : {} }, engine);
  if (!checked.ok) return { ok: false, mode: checked.mode, problems: checked.problems };
  if (input.images !== void 0 && (typeof input.images !== "object" || input.images === null || Array.isArray(input.images))) return fail('"images" must be a map of picture files by name.', "images");
  const folder = input.sidecarPath ? dirname(resolve2(input.sidecarPath)) : dmnPath ? dirname(resolve2(dmnPath)) : void 0;
  const pictures = readWizardImages(checked.sidecar, { ...folder ? { folder } : {}, ...input.images ? { given: input.images } : {} });
  if (pictures.problems.length) return { ok: false, mode: checked.mode, problems: [...checked.problems, ...pictures.problems] };
  readFiles.push(...pictures.read);
  const builtAt = builtAtOf(input.builtAt, readFiles);
  const problems = [...checked.problems];
  let sidecar = checked.sidecar ?? null;
  if (confluence) {
    const changed = forConfluence(sidecar);
    sidecar = changed.sidecar;
    problems.push(...changed.problems);
  }
  const bundle = {
    mode: checked.mode,
    sidecar,
    dmnXml: dmnText,
    ...imports.length ? { imports } : {},
    ...Object.keys(pictures.images).length ? { images: pictures.images } : {},
    meta: {
      ...dmnPath ? { modelFile: basename(dmnPath) } : {},
      ...input.sidecarPath ? { sidecarFile: basename(input.sidecarPath) } : {},
      ...builtAt ? { builtAt } : {}
    }
  };
  const assets = input.assets ?? await loadWizardAssets();
  const html = buildWizardHtml(bundle, assets, external ? { scripts: "external", scriptBaseUrl: input.scriptBaseUrl } : confluence ? { target: "confluence" } : {});
  const result = { ok: true, mode: checked.mode, problems, html, bytes: Buffer.byteLength(html, "utf8") };
  if (external) result.scripts = wizardScriptFiles(assets, input.scriptBaseUrl);
  if (input.outPath) {
    const folder2 = dirname(resolve2(input.outPath));
    mkdirSync(folder2, { recursive: true });
    writeFileSync(input.outPath, html, "utf8");
    result.outPath = resolve2(input.outPath);
    for (const file of result.scripts ?? []) {
      file.path = resolve2(folder2, file.name);
      writeFileSync(file.path, file.text, "utf8");
    }
  }
  return result;
}
function forConfluence(sidecar) {
  const copy = sidecar ? JSON.parse(JSON.stringify(sidecar)) : {};
  const exp = { ...copy.export ?? {} };
  const before2 = Array.isArray(exp.explicitActions) ? exp.explicitActions : [];
  const problems = [];
  const path = "export.explicitActions";
  if (before2.includes("submit")) problems.push({ severity: "warning", path, message: 'A build for Confluence has no Submit: no page listens to it in the HTML macro. Users keep the result with "Copy for Confluence".' });
  const kept = before2.filter((a) => a !== "submit" && a !== "print");
  exp.explicitActions = kept.includes("copy-confluence") ? kept : [...kept, "copy-confluence"];
  delete exp.submit;
  copy.export = exp;
  return { sidecar: copy, problems };
}
export {
  COMPILER_API_VERSION,
  WIZARD_VERSION,
  applySidecarOverrides,
  buildWizardHtml,
  compileWizard,
  findImportedModels,
  forConfluence,
  formatProblems,
  loadWizardAssets,
  readImageFiles,
  readOverrides,
  readWizardImages,
  safeScript,
  scriptBaseProblem,
  validateWizard,
  wizardScriptFiles
};
