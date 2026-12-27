const HDEMO=(()=>{try{return localStorage.getItem("haidar-demo")==="on"}catch(e){return false}})();document.documentElement.toggleAttribute("data-demo",HDEMO);
const HRULE_BASE=false;
/* The limits the built-in engines work with. A client can change them, and every report prints the ones that were used. */
const HRULES = (() => {
  /* key: [name, unit, normal, strict, relaxed, least, most, what it does] */
  const BASE = {
    dupDays: ['Days between two equal payments', 'days', 3, 7, 1, 0, 60, 'Same amount and same name inside this time is shown as a possible double entry.'],
    revDays: ['Days to look for a reversal', 'days', 14, 30, 7, 1, 90, 'How long after a payment its return can still be joined to it.'],
    limit: ['Approval limit', '₦', 5000000, 1000000, 10000000, 1000, 1e12, 'Payments just under it, or split to stay below it, are shown.'],
    near: ['Just under the limit means from', '%', 90, 80, 95, 50, 99, 'A payment from this share of the limit up to the limit is flagged.'],
    round: ['Round sums from', '₦', 100000, 50000, 500000, 1000, 1e10, 'Whole multiples of this amount are listed.'],
    quiet: ['Quiet spell', 'days', 15, 10, 30, 3, 365, 'No activity for this long is shown.'],
    odd: ['Unusual amounts: distance from normal', 'times', 2, 1.5, 3, 1, 10, 'A lower number shows more lines.'],
    one: ['Too much from one source', '%', 50, 35, 70, 10, 95, 'A warning appears when one name brings more than this share.'],
    passDays: ['Money that leaves again within', 'days', 2, 4, 1, 0, 30, 'A large sum that leaves inside this time is shown as passing through.'],
    passPct: ['Share that must leave again', '%', 90, 80, 97, 50, 100, 'Used with the rule above.']
  };
  const MINE = typeof HRULE_SETS === 'undefined' ? {} : HRULE_SETS, ALL = { ...(typeof HRULE_BASE !== 'undefined' && HRULE_BASE ? BASE : {}), ...MINE }, key = () => 'haidar-rules' + (window.haidarSpace || ''); let own = {};
  const load = () => { try { own = JSON.parse(localStorage.getItem(key()) || '{}') || {}; } catch (e) { own = {}; } }; load();
  const get = k => { const r = ALL[k] || BASE[k], v = own[k]; return typeof v === 'number' && v >= r[5] && v <= r[6] ? v : r[2]; }, list = () => Object.keys(ALL), num = (v, u) => u === '₦' ? '₦' + v.toLocaleString('en-NG') : u === '%' ? v + '%' : v + ' ' + u;
  const used = () => list().map(k => [ALL[k][0], num(get(k), ALL[k][1]), get(k) === ALL[k][2] ? 'Normal' : 'Changed by you']);
  const X = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  function show() {
    const d = document.createElement('dialog'); d.className = 'hr'; d.setAttribute('aria-labelledby', 'hr-t'); const draw = v => list().map(k => '<label>' + X(ALL[k][0] + (ALL[k][1] === '₦' ? ' (₦)' : ALL[k][1] === '%' ? ' (%)' : ' (' + ALL[k][1] + ')')) + '<input name="' + k + '" inputmode="decimal" value="' + v[k].toLocaleString('en-NG') + '"><small>' + X(ALL[k][7]) + '</small></label>').join(''), now = i => Object.fromEntries(list().map(k => [k, i ? ALL[k][i] : get(k)]));
    d.innerHTML = '<form method="dialog"><h2 id="hr-t">Rules and limits</h2><p>These are the limits the built-in engine works with. They are kept on this device, and every report lists the ones that were used.</p><div class="hr-b"><button type="button" data-p="3">Strict</button><button type="button" data-p="2">Normal</button><button type="button" data-p="4">Relaxed</button></div><div class="hr-l">' + draw(now()) + '</div><p class="er" role="alert"></p><div class="hr-b e"><button type="submit" class="a">Save the rules</button><button type="button" data-x>Close</button></div></form>';
    document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { const p = e.target.closest('[data-p]'); if (p) { d.querySelector('.hr-l').innerHTML = draw(now(+p.dataset.p)); d.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b === p)); } if (e.target.closest('[data-x]')) d.close(); });
    d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const o = {}; for (const k of list()) { const i = d.querySelector('[name=' + k + ']'), v = parseFloat(i.value.replace(/[₦,%\s]/g, '')), r = ALL[k]; if (!(v >= r[5] && v <= r[6])) { d.querySelector('.er').textContent = r[0] + ': type a number from ' + r[5].toLocaleString('en-NG') + ' to ' + r[6].toLocaleString('en-NG') + '.'; i.focus(); return; } if (v !== r[2]) o[k] = v; } let all = {}; try { all = JSON.parse(localStorage.getItem(key()) || '{}') || {}; } catch (x) {} list().forEach(k => delete all[k]); own = { ...all, ...o }; localStorage.setItem(key(), JSON.stringify(own)); d.close(); dispatchEvent(new Event('haidar-rules')); });
    d.showModal();
  }
  return { get, list, used, show, load };
})();
