// Tiny DOM helper.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'on' && typeof v === 'object') { for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn); }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function crest(team, size = 34) {
  const c1 = team.colors?.primary ?? '#888';
  const c2 = team.colors?.secondary ?? '#333';
  return h('span', { class: 'crest', style: { width: size + 'px', height: size + 'px', background: `linear-gradient(135deg,${c1},${c2})`, fontSize: (size * 0.34) + 'px' } }, team.tag ?? team.name?.slice(0, 3) ?? '?');
}

export function fmtMoney(n) {
  return '$' + Math.round(n).toLocaleString('en-US');
}
