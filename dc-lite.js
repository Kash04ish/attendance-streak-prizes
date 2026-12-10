// Minimal runtime that renders the canvas .dc templates as a standalone page.
(function () {
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(scope, path) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$|^".*"$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.');
    var v = scope[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }

  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(scope, p);
      return v == null ? '' : String(v);
    });
  }

  function child(scope, extra) {
    var s = Object.create(scope);
    for (var k in extra) s[k] = extra[k];
    return s;
  }

  function renderNodes(nodes, scope, out) {
    for (var i = 0; i < nodes.length; i++) renderNode(nodes[i], scope, out);
    return out;
  }

  function renderNode(tn, scope, out) {
    if (tn.nodeType === 3) {
      out.push(document.createTextNode(tn.data.indexOf('{{') < 0 ? tn.data : interp(tn.data, scope)));
      return;
    }
    if (tn.nodeType !== 1) return;
    var tag = tn.localName;
    if (tag === 'helmet') return;
    if (tag === 'sc-if') {
      if (lookup(scope, (tn.getAttribute('value').match(WHOLE) || [0, 'false'])[1])) renderNodes(tn.childNodes, scope, out);
      return;
    }
    if (tag === 'sc-for') {
      var list = lookup(scope, tn.getAttribute('list').match(WHOLE)[1]) || [];
      var as = tn.getAttribute('as') || 'item';
      for (var j = 0; j < list.length; j++) {
        var extra = { $index: j };
        extra[as] = list[j];
        renderNodes(tn.childNodes, child(scope, extra), out);
      }
      return;
    }
    var el = tn.cloneNode(false);
    el.__ev = {};
    var attrs = Array.prototype.slice.call(tn.attributes);
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name, val = attrs[a].value;
      if (val.indexOf('{{') < 0) continue;
      var m = val.match(WHOLE);
      if (/^on[A-Z]/.test(name) || /^on[a-z]+$/.test(name) && m) {
        el.removeAttribute(name);
        var fn = m ? lookup(scope, m[1]) : null;
        if (typeof fn === 'function') el.__ev[name.slice(2).toLowerCase()] = fn;
        continue;
      }
      if (m) {
        var v = lookup(scope, m[1]);
        if (v === false || v == null) el.removeAttribute(name);
        else el.setAttribute(name, v === true ? '' : String(v));
      } else {
        el.setAttribute(name, interp(val, scope));
      }
    }
    var kids = renderNodes(tn.childNodes, scope, []);
    for (var c = 0; c < kids.length; c++) el.appendChild(kids[c]);
    out.push(el);
  }

  function bind(el) {
    if (el.__bound) return;
    el.__bound = {};
    el.__live = el.__ev || {};
    for (var t in el.__live) listen(el, t);
  }

  function listen(el, type) {
    if (el.__bound[type]) return;
    el.__bound[type] = true;
    el.addEventListener(type, function (e) {
      var f = el.__live[type];
      if (f) f(e);
    });
  }

  function bindTree(node) {
    if (node.nodeType !== 1) return;
    bind(node);
    for (var i = 0; i < node.childNodes.length; i++) bindTree(node.childNodes[i]);
  }

  function morphChildren(parent, fresh) {
    var old = Array.prototype.slice.call(parent.childNodes);
    for (var i = 0; i < fresh.length; i++) {
      var o = old[i], n = fresh[i];
      if (o && o.nodeType === n.nodeType && o.nodeName === n.nodeName && o.namespaceURI === n.namespaceURI) {
        morph(o, n);
      } else {
        bindTree(n);
        if (o) parent.replaceChild(n, o); else parent.appendChild(n);
      }
    }
    for (var k = fresh.length; k < old.length; k++) parent.removeChild(old[k]);
  }

  function morph(o, n) {
    if (o.nodeType === 3) {
      if (o.data !== n.data) o.data = n.data;
      return;
    }
    var na = n.attributes, oa = o.attributes;
    for (var i = oa.length - 1; i >= 0; i--) if (!n.hasAttribute(oa[i].name)) o.removeAttribute(oa[i].name);
    for (var j = 0; j < na.length; j++) if (o.getAttribute(na[j].name) !== na[j].value) o.setAttribute(na[j].name, na[j].value);
    bind(o);
    o.__live = n.__ev || {};
    for (var t in o.__live) listen(o, t);
    morphChildren(o, Array.prototype.slice.call(n.childNodes));
  }

  function DCLogic(props) {
    this.props = props;
    this.state = undefined;
  }
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state || {}, p);
    this.__render();
  };
  DCLogic.prototype.forceUpdate = function () { this.__render(); };
  DCLogic.prototype.renderVals = function () { return {}; };
  window.DCLogic = DCLogic;

  function boot() {
    var tpl = document.getElementById('tpl').content;
    var logicEl = document.getElementById('logic');
    var props = {};
    var decl = JSON.parse(logicEl.getAttribute('data-props') || '{}');
    for (var k in decl) if (k[0] !== '$' && decl[k] && 'default' in decl[k]) props[k] = decl[k].default;
    var Component = new Function('DCLogic', logicEl.textContent + '\n;return Component;')(DCLogic);
    var inst = new Component(props);
    inst.props = props;
    var root = document.getElementById('app');
    var pending = false;
    inst.__render = function () {
      if (pending) return;
      pending = true;
      Promise.resolve().then(function () { pending = false; draw(); });
    };
    function draw() {
      var vals = inst.renderVals() || {};
      morphChildren(root, renderNodes(tpl.childNodes, vals, []));
      fit();
    }
    function fit() {
      var screen = root.firstElementChild;
      while (screen && screen.nodeType === 1 && screen.localName === 'style') screen = screen.nextElementSibling;
      if (!screen) return;
      screen.style.zoom = '';
      var w = screen.offsetWidth;
      var avail = root.clientWidth || document.documentElement.clientWidth;
      if (w > avail) screen.style.zoom = String(avail / w);
    }
    draw();
    window.addEventListener('resize', fit);
    if (inst.componentDidMount) inst.componentDidMount();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
