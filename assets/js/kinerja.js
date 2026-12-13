/* e-planner — Pengukuran Kinerja (IKU) tahunan ala LKjIP.
   Terintegrasi: target dari Cascading (bila target IKU tahun itu kosong), pagu dari Renja/Renja-P,
   realisasi anggaran & output dari menu Realisasi (ep_sakip), dokumen di menu Cetak. Tabel: ep_iku. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const K = { rows: [], sakip: [], lppd: [], ok: false, err: '' };
  const V = { y: null, sel: null, pk: null };
  (EP.navReset = EP.navReset || {}).kinerja = () => { V.sel = null; };
  const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

  /* ---------- muat data bersama data utama ---------- */
  async function loadK() {
    const all = await q(EP.sb.from('ep_iku').select('*').order('urutan').order('id'));
    K.jjOk = all.length ? 'jenjang' in all[0] : K.jjOk;
    K.rows = all.filter((r) => !r.jenjang); // IKU/IKK Eselon II (perilaku lama tidak berubah)
    K.pkRows = all.filter((r) => r.jenjang); // indikator Eselon III/IV hasil impor dari Cascading
    const out = []; let from = 0;
    for (;;) { const r = await q(EP.sb.from('ep_sakip').select('tahun,node_id,ind_id,r').range(from, from + 999)); out.push(...r); if (r.length < 1000) break; from += 1000; }
    K.sakip = out;
    try { K.lppd = await q(EP.sb.from('ep_lppd').select('*')); } catch (e) { K.lppd = []; }
    K.tpOk = all.length ? 'target_periode' in all[0] : false;
    K.ok = true; K.err = '';
  }
  if (EP.load && !EP.load._kinerja) {
    const base = EP.load;
    EP.load = async function () { const r = await base.apply(this, arguments); try { if (EP.sb) await loadK(); } catch (e) { K.ok = false; K.err = e.message; } return r; };
    EP.load._kinerja = true;
  }

  /* ---------- perhitungan ---------- */
  const num = (v) => { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; const s = String(v).trim().replace(/\s|%/g, ''); const x = /,/.test(s) ? parseFloat(s.replace(/\./g, '').replace(',', '.')) : parseFloat(s); return isFinite(x) ? x : null; };
  const nf = (v, d = 2) => (v == null || !isFinite(v) ? '-' : (+v).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: d }));
  const pf = (v) => (v == null || !isFinite(v) ? '-' : (+v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%');
  const rp = (v) => (v == null ? '-' : Math.round(v).toLocaleString('id-ID'));
  const indOf = (k) => (k.ind_id && EP.state.ind ? EP.state.ind.find((i) => i.id === +k.ind_id) : null);
  // IKU/IKK berlaku per periode (mis. 2021–2025 Renstra lama, 2026–2030 Renstra baru)
  const active = (y) => K.rows.filter((k) => +(k.berlaku_dari || 0) <= +y && +y <= +(k.berlaku_sampai || 9999)).sort((a, b) => (a.kategori === b.kategori ? 0 : a.kategori === 'IKK' ? 1 : -1) || (a.urutan || 0) - (b.urutan || 0) || a.id - b.id);
  const byKode = (kd, y) => active(y).find((x) => x.kode === kd) || K.rows.find((x) => x.kode === kd);
  // target: isian IKU, bila kosong diambil dari indikator Cascading yang terhubung
  const tgtSrc = (k, y) => { const t = num((k.target || {})[y]); if (t != null) return { v: t, src: 'IKU' }; const i = indOf(k); const c = i && num((i.targets || {})[y]); return c != null ? { v: c, src: 'Cascading' } : { v: null, src: '' }; };
  const tgt = (k, y) => tgtSrc(k, y).v;
  // realisasi: isian IKU, bila kosong & komposit → dihitung dari komponennya (mis. IKLH)
  const realSrc = (k, y, depth = 0) => {
    const r = num((k.realisasi || {})[y]); if (r != null) return { v: r, src: 'IKU' };
    const nv = (k.nilai || {})[y]; if (nv && num(nv.a) != null && num(nv.b)) return { v: Math.round((num(nv.a) / num(nv.b)) * 10000) / 100, src: 'Rumus' };
    const kp = k.komposit || {}, keys = Object.keys(kp); if (!keys.length || depth > 3) return { v: null, src: '' };
    let s = 0; for (const kd of keys) { const c = byKode(kd, y); const v = c && realSrc(c, y, depth + 1).v; if (v == null) return { v: null, src: '' }; s += v * num(kp[kd]); }
    return { v: Math.round(s * 100) / 100, src: 'Komposit' };
  };
  const real = (k, y) => realSrc(k, y).v;
  const cap = (k, y) => { const t = tgt(k, y), r = real(k, y); if (t == null || r == null || !t) return null; return k.polaritas < 0 ? (t / r) * 100 : (r / t) * 100; };
  const predikat = (c) => (c == null ? ['Belum diukur', '#9699A6'] : c > 90 ? ['Sangat Tinggi', '#00A35C'] : c > 75 ? ['Tinggi', '#00C875'] : c > 65 ? ['Sedang', '#FDAB3D'] : c > 50 ? ['Rendah', '#FF7A45'] : ['Sangat Rendah', '#E2445C']);
  const status = (c) => (c == null ? ['—', '#C4C4C4'] : c >= 100 ? ['Berhasil', '#00C875'] : ['Belum Berhasil', '#E2445C']);
  const years = () => { const ys = EP.years().map(Number); const a = []; for (let y = 2021; y <= Math.max(...ys, 2026); y++) a.push(String(y)); return a; };
  const renstraEnd = (k) => { const ks = Object.keys(k.target || {}).concat(Object.keys((indOf(k) || {}).targets || {})).filter((y) => tgt(k, y) != null).sort(); return ks.length ? ks[ks.length - 1] : null; };
  // sub kegiatan pendukung + anggaran (Renja/Renja-P) & realisasi (menu Realisasi)
  const subsOf = (k) => (k.sub_all ? EP.flat((n) => n.level === 'subkegiatan') : (k.sub_ids || []).map((id) => EP.model.byId.get(+id)).filter(Boolean));
  const lastR = (r) => { if (!r) return null; const ks = Object.keys(r).filter((x) => num(r[x]) != null).sort(); return ks.length ? num(r[ks[ks.length - 1]]) : null; };
  const sakipOf = (y, f) => K.sakip.find((s) => +s.tahun === +y && f(s));
  const pPer = (y) => String((EP.state.settings || {}).periode_p || '').split(',').map((x) => x.trim()).includes(String(y));
  const paguOf = (n, y) => (EP.renjaEff ? EP.renjaEff(n, pPer(y) ? y + 'P' : y) : 0);
  const reaRp = (n, y) => { const s = sakipOf(y, (x) => +x.node_id === n.id); return s ? lastR(s.r) : null; };
  const support = (k, y) => {
    const rows = subsOf(k).map((n) => { const p = paguOf(n, y), r = reaRp(n, y); return { n, p, r, pct: p ? ((r || 0) / p) * 100 : null }; });
    const P = rows.reduce((a, x) => a + (x.p || 0), 0), R = rows.reduce((a, x) => a + (x.r || 0), 0);
    const c = cap(k, y), ser = P ? (R / P) * 100 : null;
    return { rows, P, R, ser, eff: c != null && ser ? (c / ser) * 100 : null };
  };
  const outputs = (k, y) => subsOf(k).flatMap((n) => (n.inds || []).map((i) => { const t = num((i.targets || {})[y]); const s = sakipOf(y, (x) => +x.ind_id === i.id); const r = s ? lastR(s.r) : null; return { n, i, t, r, pct: t ? ((r || 0) / t) * 100 : null }; }));

  // pohon Program ▸ Kegiatan ▸ Sub Kegiatan pendukung IKU, dengan indikator, target, realisasi & anggaran
  const indReal = (i, y) => { const s = sakipOf(y, (x) => +x.ind_id === i.id); return s ? lastR(s.r) : null; };
  const progTree = (k, y) => {
    const subs = subsOf(k), P = new Map();
    subs.forEach((n) => {
      const kg = n.parent && n.parent.level === 'kegiatan' ? n.parent : null, pg = kg && kg.parent && kg.parent.level === 'program' ? kg.parent : (n.parent && n.parent.level === 'program' ? n.parent : null);
      if (!pg) return;
      if (!P.has(pg.id)) P.set(pg.id, { n: pg, keg: new Map() });
      const pe = P.get(pg.id), kk = kg ? kg.id : 0;
      if (!pe.keg.has(kk)) pe.keg.set(kk, { n: kg, subs: [] });
      pe.keg.get(kk).subs.push(n);
    });
    const money = (list) => { const p = list.reduce((a, n) => a + paguOf(n, y), 0), r = list.reduce((a, n) => a + (reaRp(n, y) || 0), 0); return { p, r, ser: p ? (r / p) * 100 : null }; };
    const byK = (a, b) => String(a.n ? a.n.kode : '').localeCompare(String(b.n ? b.n.kode : ''), 'id', { numeric: true });
    return [...P.values()].sort(byK).map((pe) => { const kegs = [...pe.keg.values()].sort(byK).map((ke) => Object.assign(ke, { m: money(ke.subs) })); return { n: pe.n, kegs, m: money(kegs.flatMap((x) => x.subs)) }; });
  };
  const indRows = (n, y, lv, m, ed) => {
    const inds = (n.inds || []).length ? n.inds : [null];
    return inds.map((i, ix) => {
      const t = i && num((i.targets || {})[y]), r = i && indReal(i, y), c = t && r != null ? (r / t) * 100 : null;
      return `<tr class="kp-${lv}">${ix === 0 ? `<td rowspan="${inds.length}" class="kp-u">${EP.pill(lv)} <span class="muted" style="font-size:11px">${esc(n.kode || '')}</span><div>${esc(n.nomenklatur || n.kinerja || '')}</div></td>` : ''}
        <td>${i ? esc(i.nama) : '<span class="muted">—</span>'}</td><td>${i ? esc(i.satuan || '') : ''}</td><td class="r">${nf(t)}</td>
        <td class="r">${nf(r)}</td><td class="r">${pf(c)}${i ? bar(c) : ''}</td>
        ${ix === 0 ? `<td rowspan="${inds.length}" class="r">${rp(m.p)}</td><td rowspan="${inds.length}" class="r">${rp(m.r)}</td><td rowspan="${inds.length}" class="r">${pf(m.ser)}</td>` : ''}${ed ? `<td class="c">${i ? `<button class="sp-ab" data-ei="${i.id}" title="Edit target & realisasi indikator">${EP.icon('edit')}</button>` : ''}</td>` : ''}</tr>`;
    }).join('');
  };
  const progTable = (k, y, ed, deep) => {
    const T = progTree(k, y);
    if (!T.length) return '<p class="muted" style="font-size:12.5px">Belum ada sub kegiatan pendukung — pilih lewat Edit IKU.</p>';
    const body = T.map((pe) => indRows(pe.n, y, 'program', pe.m, ed) + pe.kegs.map((ke) => (ke.n ? indRows(ke.n, y, 'kegiatan', ke.m, ed) : '') + (deep ? ke.subs.map((n) => indRows(n, y, 'subkegiatan', { p: paguOf(n, y), r: reaRp(n, y) || 0, ser: paguOf(n, y) ? ((reaRp(n, y) || 0) / paguOf(n, y)) * 100 : null }, ed)).join('') : '')).join('')).join('');
    return `<table class="kn-sm kn-pk"><thead><tr><th style="width:30%">Program / Kegiatan${deep ? ' / Sub Kegiatan' : ''}</th><th>Indikator (outcome/output)</th><th>Satuan</th><th class="r">Target</th><th class="r">Realisasi</th><th class="r">Capaian</th><th class="r">Anggaran (Rp)</th><th class="r">Realisasi (Rp)</th><th class="r">Serapan</th>${ed ? '<th></th>' : ''}</tr></thead><tbody>${body}</tbody></table>`;
  };
  // simpan realisasi indikator program/kegiatan/sub kegiatan ke data menu Realisasi (TW IV = akhir tahun)
  const saveInd = async (root, y) => {
    const ins = [...root.querySelectorAll('.kn-rin')]; let n = 0;
    for (const el of ins) {
      const id = +el.dataset.ind, v = num(el.value), s = sakipOf(y, (x) => +x.ind_id === id), cur = s ? lastR(s.r) : null;
      if (v === cur || (v == null && cur == null)) continue;
      const r = Object.assign({}, (s && s.r) || {}); if (v == null) delete r['4']; else r['4'] = String(v);
      if (s) await q(EP.sb.from('ep_sakip').update({ r }).eq('tahun', +y).eq('ind_id', id));
      else await q(EP.sb.from('ep_sakip').insert({ tahun: +y, ind_id: id, t: {}, r }));
      n++;
    }
    return n;
  };

  // edit per baris: target/realisasi/standar IKU satu tahun
  function editYear(k, t, after) {
    const val = (o) => ((k[o] || {})[t] != null ? String(k[o][t]).replace('.', ',') : '');
    const cas = (indOf(k) && num((indOf(k).targets || {})[t])) ?? null;
    EP.modal({
      title: `${k.kode} · ${k.indikator} · ${t}`, size: 'sm',
      body: `<div class="field"><label>Target ${esc(t)} (${esc(k.satuan)})</label><input class="input" id="ey-t" value="${val('target')}" inputmode="decimal" placeholder="${cas != null ? 'kosong = dari Cascading: ' + nf(cas) : ''}"></div>
        <div class="field"><label>Realisasi ${esc(t)}</label><input class="input" id="ey-r" value="${val('realisasi')}" inputmode="decimal" placeholder="${Object.keys(k.komposit || {}).length ? 'kosong = dihitung dari komponen' : ''}"></div>
        <div class="field"><label>Standar nasional ${esc(t)}</label><input class="input" id="ey-s" value="${val('standar')}" inputmode="decimal"></div><div class="err" id="ey-e"></div>`,
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ey-ok">Simpan</button>',
      onMount: (m) => {
        m.el.querySelector('#ey-ok').onclick = async () => {
          const set = (o, id) => { const v = num(m.el.querySelector(id).value), x = Object.assign({}, k[o] || {}); if (v == null) delete x[t]; else x[t] = v; return x; };
          try { await q(EP.sb.from('ep_iku').update({ target: set('target', '#ey-t'), realisasi: set('realisasi', '#ey-r'), standar: set('standar', '#ey-s'), updated_at: new Date().toISOString() }).eq('id', k.id)); m.close(); EP.toast('Tersimpan'); await loadK(); after && after(); }
          catch (e) { m.el.querySelector('#ey-e').textContent = e.message; }
        };
      }
    });
  }
  // edit per baris: target (Cascading) & realisasi (menu Realisasi, TW IV) indikator program/kegiatan/sub kegiatan
  function editInd(id, y, after) {
    const i = (EP.state.ind || []).find((x) => x.id === id); if (!i) return;
    const n = EP.model.byId.get(i.node_id), t = (i.targets || {})[y], r = indReal(i, y);
    EP.modal({
      title: `Indikator ${n ? EP.LEVEL_LABEL[n.level] : ''} · ${y}`, size: 'sm',
      body: `<p style="margin:0 0 10px;font-size:13px"><b>${esc(n ? n.nomenklatur || '' : '')}</b><br>${esc(i.nama)} (${esc(i.satuan || '')})</p>
        <div class="field"><label>Target ${esc(y)} <span class="muted">(disimpan ke Cascading)</span></label><input class="input" id="ei-t" value="${esc(t == null ? '' : t)}" inputmode="decimal"></div>
        <div class="field"><label>Realisasi ${esc(y)} <span class="muted">(disimpan ke menu Realisasi, TW IV)</span></label><input class="input" id="ei-r" value="${r == null ? '' : String(r).replace('.', ',')}" inputmode="decimal"></div><div class="err" id="ei-e"></div>`,
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ei-ok">Simpan</button>',
      onMount: (m) => {
        m.el.querySelector('#ei-ok').onclick = async () => {
          const b = m.el.querySelector('#ei-ok'); b.disabled = true;
          try {
            const tv = m.el.querySelector('#ei-t').value.trim(), rv = num(m.el.querySelector('#ei-r').value);
            if (tv !== String(t == null ? '' : t)) { const tg = Object.assign({}, i.targets || {}); if (tv) tg[y] = tv; else delete tg[y]; await q(EP.sb.from('ep_indikator').update({ targets: tg }).eq('id', i.id)); i.targets = tg; }
            if (rv !== r) {
              const s = sakipOf(y, (x) => +x.ind_id === i.id), rr = Object.assign({}, (s && s.r) || {}); if (rv == null) delete rr['4']; else rr['4'] = String(rv);
              if (s) await q(EP.sb.from('ep_sakip').update({ r: rr }).eq('tahun', +y).eq('ind_id', i.id)); else await q(EP.sb.from('ep_sakip').insert({ tahun: +y, ind_id: i.id, t: {}, r: rr }));
            }
            m.close(); EP.toast('Tersimpan'); await loadK(); after && after();
          } catch (e) { m.el.querySelector('#ei-e').textContent = e.message; b.disabled = false; }
        };
      }
    });
  }

  /* ---------- tampilan kecil ---------- */
  const lbl = (t, c) => `<span class="kn-st" style="background:${c}">${esc(t)}</span>`;
  const bar = (c) => { const w = c == null ? 0 : Math.min(100, Math.max(0, c)); const col = c == null ? '#C4C4C4' : c >= 100 ? '#00C875' : c >= 75 ? '#FDAB3D' : '#E2445C'; return `<div class="kn-bar"><span style="width:${w}%;background:${col}"></span></div>`; };
  const spark = (k, upto) => {
    const ys = years().filter((y) => +y <= +upto), pts = ys.map((y) => [y, tgt(k, y), real(k, y)]).filter((p) => p[1] != null || p[2] != null);
    if (pts.length < 2) return '<span class="muted" style="font-size:11px">—</span>';
    const vals = pts.flatMap((p) => [p[1], p[2]]).filter((v) => v != null), mn = Math.min(...vals), mx = Math.max(...vals), W = 92, H = 26;
    const X = (i) => 3 + (i * (W - 6)) / (pts.length - 1), Y = (v) => H - 3 - ((v - mn) / (mx - mn || 1)) * (H - 6);
    const line = (ix, col, dash) => { const s = pts.map((p, i) => (p[ix] == null ? null : `${X(i).toFixed(1)},${Y(p[ix]).toFixed(1)}`)).filter(Boolean); return s.length > 1 ? `<polyline points="${s.join(' ')}" fill="none" stroke="${col}" stroke-width="1.6"${dash ? ' stroke-dasharray="3 2"' : ''}/>` : ''; };
    const last = pts[pts.length - 1];
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-label="Tren target dan realisasi">${line(1, '#9699A6', 1)}${line(2, 'var(--primary)')}${last[2] != null ? `<circle cx="${X(pts.length - 1)}" cy="${Y(last[2])}" r="2.4" fill="var(--primary)"/>` : ''}</svg>`;
  };
  const chart = (k, upto) => {
    const ys = years().filter((y) => +y <= +upto && (tgt(k, y) != null || real(k, y) != null)); if (ys.length < 2) return '';
    const vals = ys.flatMap((y) => [tgt(k, y), real(k, y)]).filter((v) => v != null), mn = Math.min(...vals) * 0.95, mx = Math.max(...vals) * 1.05, W = 560, H = 170, L = 40, B = 24;
    const X = (i) => L + (i * (W - L - 16)) / (ys.length - 1), Y = (v) => H - B - ((v - mn) / (mx - mn || 1)) * (H - B - 12);
    const pl = (f, col, dash) => { const s = ys.map((y, i) => (f(y) == null ? null : `${X(i)},${Y(f(y))}`)).filter(Boolean); return s.length > 1 ? `<polyline points="${s.join(' ')}" fill="none" stroke="${col}" stroke-width="2.2"${dash ? ' stroke-dasharray="5 4"' : ''}/>` : ''; };
    const dots = (f, col) => ys.map((y, i) => (f(y) == null ? '' : `<circle cx="${X(i)}" cy="${Y(f(y))}" r="3.5" fill="${col}"><title>${y}: ${nf(f(y))}</title></circle><text x="${X(i)}" y="${Y(f(y)) - 7}" text-anchor="middle" font-size="10" fill="${col}">${nf(f(y))}</text>`)).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:640px;height:auto" role="img" aria-label="Grafik target dan realisasi per tahun">
      ${[0, 0.5, 1].map((t) => { const v = mn + t * (mx - mn); return `<line x1="${L}" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E6E9EF"/><text x="${L - 6}" y="${Y(v) + 3}" text-anchor="end" font-size="10" fill="#9699A6">${nf(v, 1)}</text>`; }).join('')}
      ${ys.map((y, i) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#676879">${y}</text>`).join('')}
      ${pl((y) => tgt(k, y), '#9699A6', 1)}${pl((y) => real(k, y), 'var(--primary)')}${dots((y) => tgt(k, y), '#9699A6')}${dots((y) => real(k, y), 'var(--primary)')}
      <g font-size="11"><line x1="${L}" x2="${L + 18}" y1="8" y2="8" stroke="#9699A6" stroke-dasharray="5 4" stroke-width="2"/><text x="${L + 22}" y="11" fill="#676879">Target</text><line x1="${L + 74}" x2="${L + 92}" y1="8" y2="8" stroke="var(--primary)" stroke-width="2.2"/><text x="${L + 96}" y="11" fill="#676879">Realisasi</text></g></svg>`;
  };

  const CSS = `<style>
  .kn-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px}
  .kn-kpi{background:#fff;border:1px solid var(--line-2);border-radius:8px;padding:12px 16px;border-left:6px solid var(--c,var(--primary))}
  .kn-kpi .l{font-size:12px;color:var(--muted)}.kn-kpi .v{font-size:24px;font-weight:600;margin-top:2px;color:var(--ink)}.kn-kpi .s{font-size:11.5px;color:var(--muted)}
  .kn-st{display:inline-block;min-width:96px;text-align:center;color:#fff;border-radius:4px;padding:3px 8px;font-size:12px;font-weight:500;white-space:nowrap}
  .kn-bar{height:6px;background:#E6E9EF;border-radius:3px;overflow:hidden;margin-top:4px}.kn-bar span{display:block;height:100%}
  .kn-tbl td,.kn-tbl th{padding:7px 10px;vertical-align:middle}.kn-tbl td.r,.kn-tbl th.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.kn-tbl td.c,.kn-tbl th.c{text-align:center}
  .kn-tbl tr.grp td{background:#F5F6F8 !important;font-weight:600;color:var(--primary-ink)}.kn-tbl tr.grp.tj td{background:var(--primary-soft) !important;color:var(--primary-ink);font-weight:700}.kn-tbl tr.grp:not(.tj) td{padding-left:22px}
  .kn-tbl .kd{font-weight:600;white-space:nowrap}.kn-tbl .ind b{font-weight:500}.kn-tbl .ind .m{font-size:11px;color:var(--muted);margin-top:2px}
  .kn-tbl tr[data-k]{cursor:default}
  .kn-sec{margin:18px 0 8px;font-size:15px;font-weight:600;color:var(--primary-ink)}
  .kn-sm{width:100%;border-collapse:separate;border-spacing:0;font-size:12.5px;border:1px solid var(--line-2);border-radius:8px;overflow:hidden}
  .kn-sm th{background:#F5F6F8;font-weight:500;color:var(--muted);text-align:left;padding:5px 10px;border-bottom:1px solid var(--line-2)}
  .kn-sm td{padding:3px 10px;line-height:1.35;border-bottom:1px solid var(--line-2);vertical-align:middle}.kn-sm .sp-ab{width:24px;height:24px;margin:0}.kn-sm .sp-ab svg{width:14px;height:14px}.kn-sm td.r,.kn-sm th.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .kn-sm tr:last-child td{border-bottom:0}.kn-sm tfoot td{font-weight:600;background:#FAFBFC}
  .kn-note{font-size:12.5px;color:var(--ink-2);background:var(--primary-tint);border-radius:8px;padding:10px 14px;line-height:1.55}
  .kn-yr{display:grid;grid-template-columns:110px repeat(var(--n),minmax(64px,1fr));gap:4px;align-items:center;font-size:12px;overflow-x:auto}
  .kn-yr .h{font-weight:600;text-align:center;color:var(--muted)}.kn-yr input{width:100%;padding:5px 6px;border:1px solid #C3C6D4;border-radius:4px;font:inherit;font-size:12px;text-align:right}
  .kn-pk td{vertical-align:top}.kn-pk tr.kp-program td{background:#F5F9FF}.kn-pk tr.kp-kegiatan td.kp-u{padding-left:22px}.kn-pk tr.kp-subkegiatan td.kp-u{padding-left:40px}.kn-pk .md-pill{font-size:10px;padding:0 6px}
  .kn-rin{width:90px;padding:3px 6px;border:1px solid #C3C6D4;border-radius:4px;font:inherit;font-size:12px;text-align:right}
  .kn-subs{max-height:200px;overflow:auto;border:1px solid var(--line-2);border-radius:6px;padding:6px 10px;font-size:12px;columns:2;column-gap:20px}
  .kn-subs label{display:flex;gap:6px;align-items:flex-start;padding:2px 0;break-inside:avoid}
  </style>`;

  /* ---------- pilihan tahun kanan atas (2021 s.d. tahun terakhir) ---------- */
  const defYear = () => { const ys = years(), cy = String(EP.state.year); const has = (y) => active(y).some((k) => real(k, y) != null); if (has(cy)) return cy; const w = ys.filter(has); return w.length ? w[w.length - 1] : cy; };
  document.addEventListener('change', (e) => { if (EP.state.route !== 'kinerja' || !e.target || e.target.id !== 'year-sel') return; e.stopImmediatePropagation(); V.y = e.target.value; V.sel = null; if (EP.years().includes(V.y)) EP.state.year = V.y; EP.route(); }, true);

  EP.views.kinerja = async function (view) {
    if (!K.ok) { view.innerHTML = '<div class="card card-b">Memuat data kinerja…</div>'; try { await loadK(); } catch (e) { view.innerHTML = `<div class="card card-b"><b>Data kinerja belum dapat dimuat.</b><div class="muted">${esc(e.message)}</div></div>`; return; } }
    if (!V.y || !years().includes(V.y)) V.y = defYear();
    const y = V.y, ed = EP.canEdit();
    const ys = document.getElementById('year-sel'); if (ys) { ys.innerHTML = years().map((t) => `<option${t === y ? ' selected' : ''}>${t}</option>`).join(''); ys.value = y; }
    const pa = document.getElementById('per-add'); if (pa) pa.classList.add('hidden');
    view.innerHTML = `${CSS}<div class="md-stack"><div id="kn-main"></div></div><div class="card isi-detail re-panel" id="kn-panel" style="display:none"></div>`;
    view.classList.add('re-layout');
    const main = view.querySelector('#kn-main');

    const draw = () => {
      const R = active(y), caps = R.filter((k) => k.jenis === 'sasaran' && k.kategori !== 'IKK').map((k) => cap(k, y)).filter((c) => c != null);
      const avg = caps.length ? caps.reduce((a, c) => a + c, 0) / caps.length : null, ok = caps.filter((c) => c >= 100).length;
      const tuj = R.find((k) => k.jenis === 'tujuan') || R.find((k) => /IKLH/.test(k.indikator || ''));
      const allSubs = EP.flat((n) => n.level === 'subkegiatan'), TP = allSubs.reduce((a, n) => a + paguOf(n, y), 0), TR = allSubs.reduce((a, n) => a + (reaRp(n, y) || 0), 0);
      const [pr, pc] = predikat(avg);
      const kpis = `<div class="kn-kpis">
        <div class="kn-kpi" style="--c:${pc}"><div class="l">Rata-rata capaian IKU sasaran</div><div class="v">${pf(avg)}</div><div class="s">Predikat: <b>${pr}</b></div></div>
        <div class="kn-kpi" style="--c:#00C875"><div class="l">IKU sasaran berhasil (≥ 100%)</div><div class="v">${ok} / ${caps.length}</div><div class="s">${caps.length - ok} belum berhasil</div></div>
        ${tuj ? `<div class="kn-kpi" style="--c:#A25DDC"><div class="l">${esc(tuj.indikator)}</div><div class="v">${nf(real(tuj, y))}</div><div class="s">Target ${nf(tgt(tuj, y))} · capaian ${pf(cap(tuj, y))}</div></div>` : ''}
        <div class="kn-kpi" style="--c:#FDAB3D"><div class="l">Serapan anggaran OPD ${esc(y)}${pPer(y) ? ' (Renja-P)' : ''}</div><div class="v">${TP ? pf((TR / TP) * 100) : '-'}</div><div class="s">Rp ${rp(TR)} dari Rp ${rp(TP)}</div></div></div>`;
      let rows = '', last = null;
      let lastT = null;
      R.filter((k) => k.kategori !== 'IKK').forEach((k) => {
        const tj = k.kategori === 'IKK' ? 'Indikator Kinerja Kunci (IKK)' : k.jenis === 'tujuan' ? null : k.tujuan ? 'Tujuan: ' + k.tujuan : null;
        if (tj && tj !== lastT) { rows += `<tr class="grp tj"><td colspan="10">${esc(tj)}</td></tr>`; lastT = tj; last = null; }
        const g = k.jenis === 'tujuan' ? 'Tujuan: ' + k.sasaran : (k.kategori === 'IKK' ? 'Mendukung: ' : 'Sasaran: ') + k.sasaran;
        if (g !== last) { rows += `<tr class="grp"><td colspan="10">${esc(g)}</td></tr>`; last = g; }
        const T = tgtSrc(k, y), Rl = realSrc(k, y), c = cap(k, y), [st, sc] = status(c), sn = num((k.standar || {})[y]);
        rows += `<tr data-k="${k.id}"><td class="kd">${esc(k.kode)}</td><td class="ind"><b>${esc(k.indikator)}</b><div class="m">${esc(k.satuan)}${k.polaritas < 0 ? ' · makin kecil makin baik' : ''}${T.src === 'Cascading' ? ' · target dari Cascading' : ''}${Rl.src === 'Komposit' ? ' · realisasi dihitung dari komponen' : ''}</div></td>
          <td class="r">${nf(T.v)}</td><td class="r"><b>${nf(Rl.v)}</b></td><td class="r" style="min-width:110px">${pf(c)}${bar(c)}</td><td class="c">${lbl(st, sc)}</td><td class="c">${spark(k, y)}</td><td class="r">${nf(sn)}</td>
          <td class="c" style="white-space:nowrap"><button class="sp-ab" data-an="${k.id}" title="Analisis capaian">${EP.icon('eye')}</button>${ed ? `<button class="sp-ab" data-ed="${k.id}" title="Edit IKU">${EP.icon('edit')}</button>` : ''}</td></tr>`;
      });
      main.innerHTML = `${kpis}<div class="md-card"><div class="sp-bar"><b style="font-size:16px">Pengukuran IKU Tahun ${esc(y)}</b><div class="grow" style="flex:1"></div>
          <button class="md-btn" id="kn-prt">${EP.icon('print')} Cetak</button>${ed ? `<button class="md-btn pri" id="kn-add">${EP.icon('plus')} IKU</button>` : ''}</div>
        <div class="sp-wrap" style="margin:0 20px 16px;max-height:none"><table class="sp-tbl kn-tbl"><thead><tr><th>Kode</th><th>Indikator Kinerja</th><th class="r">Target</th><th class="r">Realisasi</th><th class="r">Capaian</th><th class="c">Status</th><th class="c">Tren</th><th class="r">Std. Nasional</th><th></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="9" class="re-empty">Belum ada IKU. Klik “+ IKU”.</td></tr>'}</tbody></table></div>
        <p class="muted" style="font-size:12px;margin:-6px 20px 16px">Capaian = realisasi ÷ target × 100% (indikator “makin kecil makin baik”: target ÷ realisasi). Target kosong diambil dari indikator Cascading yang terhubung; anggaran dari Renja${pPer(y) ? '-P' : ''} dan realisasi dari menu Realisasi.</p></div><div id="kn-ikk"></div>`;
      if (EP.kinIkk) EP.kinIkk(main.querySelector('#kn-ikk'), y, ed, () => { draw(); if (V.sel) drawPanel(); }, (id) => { V.sel = id; drawPanel(); });
      main.querySelector('#kn-prt').onclick = () => EP.cetakPreview ? EP.cetakMenu(['pengukuran', 'sk_ukur', 'ikk', 'tabel31'], false, { title: 'Cetak — Kinerja' }) : null;
      const add = main.querySelector('#kn-add'); if (add) add.onclick = () => editIku(null);
      main.querySelector('tbody').addEventListener('click', (e) => { const a = e.target.closest('[data-an]'), b = e.target.closest('[data-ed]'); if (a) { V.sel = +a.dataset.an; drawPanel(); } if (b) editIku(K.rows.find((k) => k.id === +b.dataset.ed)); });
    };

    /* ---- panel analisis (format LKjIP) ---- */
    const drawPanel = () => {
      const panel = view.querySelector('#kn-panel'), k = K.rows.find((x) => x.id === V.sel);
      if (!k) { panel.style.display = 'none'; view.classList.remove('re-open'); return; }
      view.classList.add('re-open'); panel.style.display = '';
      const T = tgt(k, y), Rl = real(k, y), c = cap(k, y), [st, sc] = status(c), [pr] = predikat(c), sel = T != null && Rl != null ? Rl - T : null;
      const hist = years().filter((t) => +t <= +y && (tgt(k, t) != null || real(k, t) != null));
      const prev = hist.filter((t) => +t < +y && real(k, t) != null).pop();
      const re = renstraEnd(k), sn = num((k.standar || {})[y]);
      const sp = support(k, y), outs = outputs(k, y), an = (k.analisis || {})[y] || {};
      const ind = indOf(k);
      const sgn = (v) => (v == null ? '-' : (v >= 0 ? '▲ ' : '▼ ') + nf(Math.abs(v)));
      panel.innerHTML = `<div class="card-h"><h3 style="margin:0">${esc(k.kode)} · ${esc(k.indikator)} · ${esc(y)}</h3><div class="spacer"></div>
          <button class="btn sm green" id="kp-x">← Kembali</button></div>
        <div class="card-b" style="overflow:auto">
          <div class="kn-sec">a) Target dan realisasi kinerja tahun ${esc(y)}</div>
          <table class="kn-sm"><thead><tr><th>Indikator</th><th class="r">Target</th><th class="r">Realisasi</th><th class="r">Capaian</th><th>Status</th><th>Predikat</th>${ed ? '<th></th>' : ''}</tr></thead>
            <tbody><tr><td>${esc(k.indikator)} (${esc(k.satuan)})</td><td class="r">${nf(T)}</td><td class="r"><b>${nf(Rl)}</b></td><td class="r">${pf(c)}</td><td>${lbl(st, sc)}</td><td>${pr}</td>${ed ? `<td class="c" style="width:40px"><button class="sp-ab" data-ey="${esc(y)}" title="Edit target, realisasi & standar">${EP.icon('edit')}</button></td>` : ''}</tr></tbody></table>
          <div class="kn-sec">b) Perbandingan dengan target jangka menengah (Renstra)</div>
          <table class="kn-sm"><thead><tr><th>Target akhir Renstra${re ? ' ' + re : ''}</th><th class="r">Realisasi ${esc(y)}</th><th class="r">Selisih</th><th class="r">Capaian thd. target akhir</th>${ed ? '<th></th>' : ''}</tr></thead>
            <tbody><tr><td>${nf(re ? tgt(k, re) : null)}</td><td class="r">${nf(Rl)}</td><td class="r">${sgn(re && Rl != null ? Rl - tgt(k, re) : null)}</td><td class="r">${pf(re && Rl != null && tgt(k, re) ? (k.polaritas < 0 ? tgt(k, re) / Rl : Rl / tgt(k, re)) * 100 : null)}</td>${ed ? `<td class="c" style="width:40px"><button class="sp-ab" data-ey="${re || esc(y)}" title="Edit target, realisasi & standar">${EP.icon('edit')}</button></td>` : ''}</tr></tbody></table>
          <div class="kn-sec">c) Perbandingan dengan standar nasional</div>
          <table class="kn-sm"><thead><tr><th>Standar nasional ${esc(y)}</th><th class="r">Realisasi</th><th class="r">Selisih</th><th class="r">Capaian thd. standar</th>${ed ? '<th></th>' : ''}</tr></thead>
            <tbody><tr><td>${nf(sn)}</td><td class="r">${nf(Rl)}</td><td class="r">${sgn(sn != null && Rl != null ? Rl - sn : null)}</td><td class="r">${pf(sn && Rl != null ? (k.polaritas < 0 ? sn / Rl : Rl / sn) * 100 : null)}</td>${ed ? `<td class="c" style="width:40px"><button class="sp-ab" data-ey="${esc(y)}" title="Edit target, realisasi & standar">${EP.icon('edit')}</button></td>` : ''}</tr></tbody></table>
          <div class="err" id="kp-e"></div></div>`;
      const $ = (s) => panel.querySelector(s);
      $('#kp-x').onclick = () => { V.sel = null; drawPanel(); };
      if (!ed) return;
      panel.querySelector('.card-b').addEventListener('click', (e) => {
        const a = e.target.closest('[data-ey]'), b = e.target.closest('[data-ei]');
        if (a) editYear(k, a.dataset.ey, () => { draw(); drawPanel(); });
        if (b) editInd(+b.dataset.ei, y, () => { draw(); drawPanel(); });
      });
    };

    const editIku = (k) => ikuForm(k, () => { draw(); drawPanel(); }, { berlaku_dari: Math.min(+y, 2030), berlaku_sampai: +y <= 2025 ? 2025 : 2030 });
    draw(); drawPanel();
  };

    /* ---- form IKU: definisi, keterkaitan, target/realisasi/standar per tahun ---- */

  /* ---------- Target periodik (bulanan, triwulan, semester) diisi manual; peringatan bisa dilewati ---------- */
  const TP_SQL = "alter table public.ep_iku add column if not exists target_periode jsonb not null default '{}'::jsonb;";
  const TP_M = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tpKeys = () => TP_M.map((m, i) => ['b' + (i + 1), m]).concat([['tw1', 'TW I'], ['tw2', 'TW II'], ['tw3', 'TW III'], ['tw4', 'TW IV'], ['sm1', 'Sem I'], ['sm2', 'Sem II']]);
  // indikator berjenis nilai/persen/indeks tidak dijumlahkan: nilai akhir periode = nilai periode terakhir
  const isLevel = (sat) => /%|persen|indeks|nilai|skor|poin|predikat|rasio/i.test(String(sat || ''));
  // kembalikan daftar peringatan (kosong = sesuai)
  EP.tpWarn = function (sat, per, tahunan) {
    const w = [], v = (k) => num((per || {})[k]), has = (k) => v(k) != null, fx = (x) => nf(x, 2);
    const anyF = tpKeys().some(([k]) => has(k));
    if (!anyF) return w;
    if (tahunan == null) w.push('Target periodik terisi tetapi target tahunan masih kosong.');
    const mon = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push('b' + i); return r; };
    const grp = [['tw1', mon(1, 3), 'TW I'], ['tw2', mon(4, 6), 'TW II'], ['tw3', mon(7, 9), 'TW III'], ['tw4', mon(10, 12), 'TW IV'], ['sm1', mon(1, 6), 'Semester I'], ['sm2', mon(7, 12), 'Semester II']];
    const lvl = isLevel(sat);
    grp.forEach(([k, ms, lb]) => { if (!has(k)) return; const f = ms.filter(has); if (f.length !== ms.length) return; const ex = lvl ? v(ms[ms.length - 1]) : f.reduce((a, m) => a + v(m), 0); if (Math.abs(ex - v(k)) > 0.005) w.push(`${lb}: ${fx(v(k))} tidak sama dengan ${lvl ? 'nilai bulan terakhir' : 'jumlah bulan'} (${fx(ex)}).`); });
    if (tahunan != null) {
      const ms = mon(1, 12), f = ms.filter(has);
      if (f.length === 12) { const ex = lvl ? v('b12') : f.reduce((a, m) => a + v(m), 0); if (Math.abs(ex - tahunan) > 0.005) w.push(`Target tahunan ${fx(tahunan)} tidak sama dengan ${lvl ? 'nilai Desember' : 'jumlah 12 bulan'} (${fx(ex)}).`); }
      [['tw4', 'TW IV'], ['sm2', 'Semester II']].forEach(([k, lb]) => { if (has(k) && lvl && Math.abs(v(k) - tahunan) > 0.005) w.push(`${lb} (${fx(v(k))}) tidak sama dengan target tahunan (${fx(tahunan)}) untuk indikator berjenis nilai/persen.`); });
      if (!lvl && has('sm1') && has('sm2') && Math.abs(v('sm1') + v('sm2') - tahunan) > 0.005) w.push(`Semester I + II (${fx(v('sm1') + v('sm2'))}) tidak sama dengan target tahunan (${fx(tahunan)}).`);
      if (!lvl && ['tw1', 'tw2', 'tw3', 'tw4'].every(has) && Math.abs(['tw1', 'tw2', 'tw3', 'tw4'].reduce((a, k) => a + v(k), 0) - tahunan) > 0.005) w.push(`Jumlah TW I–IV tidak sama dengan target tahunan (${fx(tahunan)}).`);
    }
    return w;
  };
  function ikuForm(k, after, pre) {
    const isNew = !k, b = k || Object.assign({ kode: 'IKU.' + (K.rows.filter((x) => x.kategori !== 'IKK' && x.jenis === 'sasaran').length + 1), kategori: 'IKU', jenis: 'sasaran', polaritas: 1, berlaku_dari: 2026, berlaku_sampai: 2030, target: {}, realisasi: {}, standar: {}, komposit: {}, sub_ids: [] }, pre || {});
    const YS = years(), cas = EP.flat((n) => ['tujuan', 'sasaran', 'program'].includes(n.level)).flatMap((n) => (n.inds || []).map((i) => [i.id, `${EP.LEVEL_LABEL[n.level]} · ${i.nama}`]));
    const subs = EP.flat((n) => n.level === 'subkegiatan'), sel = new Set((b.sub_ids || []).map(Number));
    const kp = Object.entries(b.komposit || {}).map(([a, w]) => `${a}=${String(w).replace('.', ',')}`).join('; ');
    const grid = (key, lab) => `<div>${lab}</div>${YS.map((t) => `<input data-g="${key}" data-y="${t}" value="${(b[key] || {})[t] != null ? String((b[key] || {})[t]).replace('.', ',') : ''}" inputmode="decimal">`).join('')}`;
    EP.modal({
      title: isNew ? 'Tambah IKU/IKK' : 'Edit ' + (b.kategori || 'IKU') + ' ' + b.kode, size: 'lg',
      body: `<div class="grid3"><div class="field"><label>Kategori</label><select class="input" id="ki-kat"><option value="IKU">IKU — Indikator Kinerja Utama</option><option value="IKK"${b.kategori === 'IKK' ? ' selected' : ''}>IKK — Indikator Kinerja Kunci</option></select></div>
          <div class="field"><label>Berlaku dari tahun</label><input class="input" id="ki-bd" inputmode="numeric" value="${esc(b.berlaku_dari || '')}"></div><div class="field"><label>Berlaku sampai tahun</label><input class="input" id="ki-bs" inputmode="numeric" value="${esc(b.berlaku_sampai || '')}"></div></div>
        <div class="field"><label>Keterkaitan RPJMD (misi / tujuan / sasaran RPJMD yang relevan)</label><textarea class="input" id="ki-rp" rows="2">${esc(b.rpjmd || '')}</textarea></div>
        <div class="field"><label>Tujuan Renstra</label><textarea class="input" id="ki-tj" rows="2">${esc(b.tujuan || '')}</textarea></div>
        <div class="grid3"><div class="field"><label>Kode</label><input class="input" id="ki-kd" value="${esc(b.kode)}"></div>
          <div class="field"><label>Jenis</label><select class="input" id="ki-j"><option value="sasaran"${b.jenis === 'sasaran' ? ' selected' : ''}>IKU Sasaran</option><option value="tujuan"${b.jenis === 'tujuan' ? ' selected' : ''}>Indikator Tujuan</option></select></div>
          <div class="field"><label>Arah (polaritas)</label><select class="input" id="ki-p"><option value="1">Makin besar makin baik</option><option value="-1"${b.polaritas < 0 ? ' selected' : ''}>Makin kecil makin baik</option></select></div></div>
        <div class="grid3" id="ki-ikk"${b.kategori === 'IKK' ? '' : ' style="display:none"'}><div class="field"><label>Level IKK</label><select class="input" id="ki-lv"><option value="outcome">Outcome</option><option value="output"${b.ikk_level === 'output' ? ' selected' : ''}>Output</option></select></div>
          <div class="field"><label>Induk (kode outcome)</label><input class="input" id="ki-in" value="${esc(b.induk || '')}" placeholder="mis. IKK.2"></div><div class="field"><label>Uraian output (Tabel 10)</label><input class="input" id="ki-ok2" value="${esc(b.output_ket || '')}" placeholder="opsional, khusus outcome"></div></div>
        <div class="grid2" id="ki-ikk2"${b.kategori === 'IKK' ? '' : ' style="display:none"'}><div class="field"><label>Pembilang (a)</label><input class="input" id="ki-pb" value="${esc(b.pembilang || '')}"></div><div class="field"><label>Penyebut (b)</label><input class="input" id="ki-pn" value="${esc(b.penyebut || '')}"></div></div>
        <div class="field"><label>Sasaran strategis / tujuan</label><textarea class="input" id="ki-s" rows="2">${esc(b.sasaran || '')}</textarea></div>
        <div class="grid2"><div class="field"><label>Indikator kinerja</label><input class="input" id="ki-i" value="${esc(b.indikator || '')}"></div><div class="field"><label>Satuan</label><input class="input" id="ki-sat" value="${esc(b.satuan || '')}"></div></div>
        <div class="grid2"><div class="field"><label>Formulasi</label><input class="input" id="ki-f" value="${esc(b.formula || '')}"></div><div class="field"><label>Sumber data</label><input class="input" id="ki-src" value="${esc(b.sumber || '')}"></div></div>
        <div class="grid2"><div class="field"><label>Indikator Cascading (sumber target bila kosong)</label><select class="input" id="ki-ind"><option value="">— tidak dihubungkan —</option>${cas.map(([id, t]) => `<option value="${id}"${+b.ind_id === +id ? ' selected' : ''}>${esc(t.slice(0, 110))}</option>`).join('')}</select></div>
          <div class="field"><label>Komposit (realisasi dihitung otomatis)</label><input class="input" id="ki-kp" value="${esc(kp)}" placeholder="mis. IKU.1=0,376; IKU.2=0,405; IKU.4=0,219"></div></div>
        <div class="field"><label>Target, realisasi &amp; standar nasional per tahun</label><div class="kn-yr" style="--n:${YS.length}"><div></div>${YS.map((t) => `<div class="h">${t}</div>`).join('')}${grid('target', 'Target')}${grid('realisasi', 'Realisasi')}${grid('standar', 'Standar nasional')}</div></div>
         <div class="field" id="ki-tp"><label>Target periodik — bulanan, triwulan, semester (diisi manual; target di PK hanya tahunan)</label>${K.tpOk ? `<div style="display:flex;gap:10px;align-items:center;margin-bottom:6px"><select class="input" id="ki-tpy" style="width:110px">${YS.map((t) => `<option>${t}</option>`).join('')}</select><span class="muted" style="font-size:12px" id="ki-tpw"></span></div><div id="ki-tpg" style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px"></div>` : `<p class="muted" style="font-size:12.5px;margin:0">Kolom target periodik belum ada di database. Jalankan SQL ini sekali di Supabase → SQL Editor, lalu muat ulang: <code>${esc(TP_SQL)}</code></p>`}</div>
        <div class="field"><label><input type="checkbox" id="ki-all"${b.sub_all ? ' checked' : ''}> Didukung seluruh sub kegiatan OPD</label>
          <div class="kn-subs" id="ki-subs"${b.sub_all ? ' style="opacity:.45;pointer-events:none"' : ''}>${subs.map((n) => `<label><input type="checkbox" value="${n.id}"${sel.has(n.id) ? ' checked' : ''}> <span>${esc((n.kode || '').split('.').slice(-3).join('.'))} ${esc(n.nomenklatur || '')}</span></label>`).join('')}</div></div>
        <div class="err" id="ki-e"></div>`,
      foot: `${!isNew ? '<button class="btn danger" id="ki-del" style="margin-right:auto">Hapus</button>' : ''}<button class="btn" data-close>Batal</button><button class="btn primary" id="ki-ok">Simpan</button>`,
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        // target periodik: salinan kerja per tahun; peringatan tidak memblokir penyimpanan
        const TPS = JSON.parse(JSON.stringify(b.target_periode || {}));
        const tpGrid = $('#ki-tpg');
        const tpRead = () => { if (!tpGrid) return; const y0 = tpGrid.dataset.y; if (!y0) return; const o = {}; tpGrid.querySelectorAll('input').forEach((i) => { const v = num(i.value); if (v != null) o[i.dataset.k] = v; }); if (Object.keys(o).length) TPS[y0] = o; else delete TPS[y0]; };
        const tpTahunan = (y0) => { const i = [...m.el.querySelectorAll('[data-g="target"]')].find((x) => x.dataset.y === y0); return i ? num(i.value) : null; };
        const tpWarn = () => { const w = $('#ki-tpw'); if (!w || !tpGrid) return; tpRead(); const y0 = tpGrid.dataset.y, a = EP.tpWarn($('#ki-sat').value, TPS[y0], tpTahunan(y0)); w.textContent = a.length ? '⚠ ' + a.length + ' peringatan (tidak menghalangi simpan)' : ''; w.title = a.join('\n'); w.style.color = '#B45309'; };
        const tpDraw = () => { if (!tpGrid) return; const y0 = $('#ki-tpy').value; tpGrid.dataset.y = y0; const cur = TPS[y0] || {}; tpGrid.innerHTML = tpKeys().map(([k, lb]) => `<label style="font-size:11.5px;display:block">${lb}<input class="input" data-k="${k}" inputmode="decimal" style="height:30px;padding:2px 6px" value="${cur[k] != null ? String(cur[k]).replace('.', ',') : ''}"></label>`).join(''); tpWarn(); };
        if (tpGrid) { $('#ki-tpy').value = YS.includes('2026') ? '2026' : YS[0]; tpDraw(); $('#ki-tpy').onchange = () => { const y1 = tpGrid.dataset.y; const keep = $('#ki-tpy').value; $('#ki-tpy').value = y1; tpRead(); $('#ki-tpy').value = keep; tpDraw(); }; tpGrid.addEventListener('input', tpWarn); m.el.querySelectorAll('[data-g="target"]').forEach((i) => i.addEventListener('input', tpWarn)); $('#ki-sat').addEventListener('input', tpWarn); }
        $('#ki-kat').onchange = (e) => { const on = e.target.value === 'IKK'; $('#ki-ikk').style.display = on ? '' : 'none'; $('#ki-ikk2').style.display = on ? '' : 'none'; };
        $('#ki-all').onchange = (e) => { const s = $('#ki-subs'); s.style.opacity = e.target.checked ? '.45' : ''; s.style.pointerEvents = e.target.checked ? 'none' : ''; };
        $('#ki-ok').onclick = async () => {
          const bt = $('#ki-ok'); bt.disabled = true;
          try {
            const g = { target: {}, realisasi: {}, standar: {} };
            m.el.querySelectorAll('[data-g]').forEach((i) => { const v = num(i.value); if (v != null) g[i.dataset.g][i.dataset.y] = v; });
            const komp = {}; $('#ki-kp').value.split(/[;\n]/).forEach((s) => { const mm = s.match(/^\s*([^=]+?)\s*=\s*([\d.,]+)\s*$/); if (mm) komp[mm[1]] = num(mm[2]); });
            const bd = parseInt($('#ki-bd').value, 10) || 2021, bs = parseInt($('#ki-bs').value, 10) || 2030;
            if (bs < bd) throw new Error('Tahun berlaku sampai harus ≥ tahun berlaku dari.');
            const row = { kategori: $('#ki-kat').value, berlaku_dari: bd, berlaku_sampai: bs, rpjmd: $('#ki-rp').value.trim() || null, tujuan: $('#ki-tj').value.trim() || null, kode: $('#ki-kd').value.trim(), jenis: $('#ki-j').value, polaritas: +$('#ki-p').value, sasaran: $('#ki-s').value.trim(), indikator: $('#ki-i').value.trim(), satuan: $('#ki-sat').value.trim(),
              formula: $('#ki-f').value.trim() || null, sumber: $('#ki-src').value.trim() || null, ind_id: b.jenjang ? b.ind_id : ($('#ki-ind').value ? +$('#ki-ind').value : null), komposit: komp,
              sub_all: $('#ki-all').checked, sub_ids: [...m.el.querySelectorAll('#ki-subs input:checked')].map((i) => +i.value), target: g.target, realisasi: g.realisasi, standar: g.standar, updated_at: new Date().toISOString() };
            if (row.kategori === 'IKK') Object.assign(row, { ikk_level: $('#ki-lv').value, induk: $('#ki-in').value.trim() || null, pembilang: $('#ki-pb').value.trim() || null, penyebut: $('#ki-pn').value.trim() || null, output_ket: $('#ki-ok2').value.trim() || null });
            if (!row.indikator) throw new Error('Nama indikator wajib diisi.');
            if (K.tpOk && tpGrid) {
              tpRead(); row.target_periode = TPS;
              const wr = []; Object.keys(TPS).forEach((y0) => EP.tpWarn(row.satuan, TPS[y0], g.target[y0] != null ? g.target[y0] : null).forEach((t) => wr.push(y0 + ' · ' + t)));
              if (wr.length && !confirm('Peringatan validasi target periodik:\n\n' + wr.slice(0, 12).join('\n') + (wr.length > 12 ? '\n… dan ' + (wr.length - 12) + ' lainnya' : '') + '\n\nTetap simpan?')) { bt.disabled = false; return; }
            }
            if (isNew) { row.urutan = K.rows.length + 1; await q(EP.sb.from('ep_iku').insert(row)); } else await q(EP.sb.from('ep_iku').update(row).eq('id', b.id));
            m.close(); EP.toast('IKU/IKK tersimpan'); await loadK(); after && after();
          } catch (e) { $('#ki-e').textContent = e.message; bt.disabled = false; }
        };
        const del = $('#ki-del'); if (del) del.onclick = async () => {
          if (del.dataset.c !== '1') { del.dataset.c = '1'; del.textContent = 'Klik lagi untuk hapus'; return; }
          try { await q(EP.sb.from('ep_iku').delete().eq('id', b.id)); m.close(); V.sel = null; await loadK(); after && after(); EP.toast('IKU/IKK dihapus'); } catch (e) { $('#ki-e').textContent = e.message; }
        };
      }
    });
  }

  /* ---------- dokumen cetak: Pengukuran Kinerja (format LKjIP) ---------- */
  const progPrint = (k, y) => {
    const deep = !k.sub_all, rows = [];
    const add = (n, lv, m) => { const inds = (n.inds || []).length ? n.inds : [null]; inds.forEach((i, ix) => { const t = i && num((i.targets || {})[y]), r = i && indReal(i, y), c = t && r != null ? (r / t) * 100 : null; rows.push(`<tr${lv === 'program' ? ' style="font-weight:700"' : ''}>${ix === 0 ? `<td rowspan="${inds.length}" style="padding-left:${lv === 'program' ? 4 : lv === 'kegiatan' ? 14 : 24}px">${esc(n.kode || '')} ${esc(n.nomenklatur || '')}</td>` : ''}<td>${i ? esc(i.nama) : '-'}</td><td class="c">${i ? esc(i.satuan || '') : ''}</td><td class="r">${nf(t)}</td><td class="r">${nf(r)}</td><td class="r">${pf(c)}</td>${ix === 0 ? `<td rowspan="${inds.length}" class="r">${rp(m.p)}</td><td rowspan="${inds.length}" class="r">${rp(m.r)}</td><td rowspan="${inds.length}" class="r">${pf(m.ser)}</td>` : ''}</tr>`); }); };
    progTree(k, y).forEach((pe) => { add(pe.n, 'program', pe.m); pe.kegs.forEach((ke) => { if (ke.n) add(ke.n, 'kegiatan', ke.m); if (deep) ke.subs.forEach((n) => { const p = paguOf(n, y), r = reaRp(n, y) || 0; add(n, 'subkegiatan', { p, r, ser: p ? (r / p) * 100 : null }); }); }); });
    return rows.length ? `<table><thead><tr><th style="width:28%">Program / Kegiatan / Sub Kegiatan</th><th>Indikator</th><th style="width:7%">Satuan</th><th style="width:7%">Target</th><th style="width:7%">Realisasi</th><th style="width:7%">Capaian</th><th style="width:10%">Anggaran (Rp)</th><th style="width:10%">Realisasi (Rp)</th><th style="width:6%">Serapan</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '<p>-</p>';
  };
  function docPengukuran(y, auto, pj) {
    const st = EP.state.settings || {};
    const R = latestIku().filter((k) => !pj || !EP.ikuPjKeep || EP.ikuPjKeep(k.id, y, pj)); // isian sesuai pejabat (menu Kinerja)
    const body = R.map((k, i) => { const c = cap(k, y), [s] = status(c), sn = num((k.standar || {})[y]); return `<tr><td class="c">${i + 1}</td><td>${esc(k.jenis === 'tujuan' ? 'Tujuan: ' + k.sasaran : k.sasaran)}</td><td>${esc(k.kode)} ${esc(k.indikator)}</td><td class="c">${esc(k.satuan)}</td><td class="r">${nf(tgt(k, y))}</td><td class="r">${nf(real(k, y))}</td><td class="r"${c != null ? ` data-f="${k.polaritas < 0 ? 'IF({c-1}=0,0,{c-2}/{c-1})' : 'IF({c-2}=0,0,{c-1}/{c-2})'}" data-z="0.00%"` : ''}>${pf(c)}</td><td class="c">${s}</td><td class="r">${nf(sn)}</td></tr>`; }).join('');
    const eff = R.map((k) => { const sp = support(k, y), c = cap(k, y); return `<tr><td>${esc(k.kode)} ${esc(k.indikator)}</td><td class="r">${rp(sp.P)}</td><td class="r">${rp(sp.R)}</td><td class="r"${sp.ser != null ? ' data-f="IF({c-2}=0,0,{c-1}/{c-2})" data-z="0.00%"' : ''}>${pf(sp.ser)}</td><td class="r">${pf(c)}</td><td class="r"${sp.eff != null ? ' data-f="IF({c-2}=0,0,{c-1}/{c-2})" data-z="0.00%"' : ''}>${pf(sp.eff)}</td></tr>`; }).join('');
    const caps = R.filter((k) => k.jenis === 'sasaran' && k.kategori !== 'IKK').map((k) => cap(k, y)).filter((c) => c != null), avg = caps.length ? caps.reduce((a, c) => a + c, 0) / caps.length : null;
    const CSS = '@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;font-size:9.5pt;color:#000;margin:0}h3,h4{text-align:center;margin:0;line-height:1.25}h4:first-of-type{margin-bottom:4px}h4{font-weight:400}table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #000;padding:4px 6px;vertical-align:top}th{background:#eee}thead{display:table-header-group}.c{text-align:center}.r{text-align:right;white-space:nowrap}.ttd{margin:24px 0 0 64%;text-align:left;line-height:1.15;page-break-inside:avoid}p{margin:8px 0}';
    const titles = ['PENGUKURAN KINERJA TAHUN ' + y, st.nama_instansi || 'Dinas Lingkungan Hidup Kabupaten Bengkalis'];
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Pengukuran Kinerja ${esc(y)}</title><style>${CSS}</style></head><body>
      <h3>PENGUKURAN KINERJA TAHUN ${esc(y)}</h3><h4>${esc(st.nama_instansi || 'Dinas Lingkungan Hidup Kabupaten Bengkalis')}</h4>
      <table><thead><tr><th style="width:3%">No</th><th style="width:27%">Sasaran Strategis / Tujuan</th><th>Indikator Kinerja</th><th style="width:7%">Satuan</th><th style="width:8%">Target</th><th style="width:8%">Realisasi</th><th style="width:8%">Capaian</th><th style="width:9%">Status</th><th style="width:8%">Standar Nasional</th></tr></thead><tbody>${body}</tbody></table>
      <p>Rata-rata capaian IKU sasaran (tanpa IKK): <b>${pf(avg)}</b> (predikat <b>${predikat(avg)[0]}</b>).</p>
      <h4 style="text-align:left;font-weight:700;margin-top:14px">Efisiensi Penggunaan Sumber Daya (Anggaran)</h4>
      <table><thead><tr><th>Indikator</th><th style="width:15%">Anggaran (Rp)</th><th style="width:15%">Realisasi (Rp)</th><th style="width:9%">Serapan</th><th style="width:9%">Capaian</th><th style="width:9%">Efisiensi</th></tr></thead><tbody>${eff}</tbody></table>
      <h4 style="text-align:left;font-weight:700;margin-top:14px">Pengukuran Program dan Kegiatan Pendukung IKU</h4>
      ${R.map((k) => `<p style="margin:10px 0 0"><b>${esc(k.kode)} ${esc(k.indikator)}</b></p>${progPrint(k, y)}`).join('')}
      ${EP.ttdKadis ? EP.ttdKadis(y, { peg: pj, ml: '62%', fs: '9.5pt', gap: '48px' }) : ''}
      ${auto ? '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' : ''}</body></html>`;
    return { titles, html };
  }
  if (EP.cetakAdd) EP.cetakAdd('pengukuran', {
    label: 'Pengukuran Kinerja (LKjIP)', ket: 'Target, realisasi, capaian, status, standar nasional dan efisiensi anggaran setiap IKU.', group: 'SAKIP',
    fn: (y0, P, auto, ex) => docPengukuran(ex.th, auto, ex.pj),
    ex: () => [{ id: 'th', label: 'Tahun', def: K.ok ? defYear() : String(EP.state.year), opts: years().map((t) => [t, t]) }].concat(EP.pejabatEx ? [EP.pejabatEx()] : [])
  });

  /* ---------- Master IKU/IKK (menu Master) ---------- */
  const MV = { per: '', q: '', jj: '' };
  EP.views.iku = async function (view) {
    if (!K.ok) { view.innerHTML = '<div class="card card-b">Memuat master IKU/IKK…</div>'; try { await loadK(); } catch (e) { view.innerHTML = `<div class="card card-b">${esc(e.message)}</div>`; return; } }
    const ed = EP.canEdit();
    const yw = document.querySelector('.yr-w'); if (yw) yw.style.display = 'none';
    const pers = [...new Set(K.rows.map((k) => k.berlaku_dari + '–' + k.berlaku_sampai))].sort().reverse();
    if (!MV.per || (MV.per !== 'all' && !pers.includes(MV.per))) MV.per = pers[0] || 'all';
    const YS = ['2025', '2026', '2027', '2028', '2029', '2030'];
    const draw = () => {
      const qs = MV.q.trim().toLowerCase();
      const L = K.rows.filter((k) => (MV.per === 'all' || k.berlaku_dari + '–' + k.berlaku_sampai === MV.per) && (!qs || [k.kode, k.indikator, k.sasaran, k.tujuan].some((x) => x && String(x).toLowerCase().includes(qs))))
        .sort((a, b) => b.berlaku_dari - a.berlaku_dari || (a.kategori === b.kategori ? 0 : a.kategori === 'IKK' ? 1 : -1) || (a.urutan || 0) - (b.urutan || 0));
      let rows = '', lastT = null;
      (MV.jj === '3' || MV.jj === '4' ? [] : L).forEach((k) => {
        const grp = `${k.berlaku_dari}–${k.berlaku_sampai} · ${k.kategori === 'IKK' ? 'Indikator Kinerja Kunci (IKK)' : 'Tujuan: ' + (k.jenis === 'tujuan' ? k.sasaran : k.tujuan || '-')}`;
        if (grp !== lastT) { rows += `<tr class="grp tj"><td colspan="${6 + YS.length}">${esc(grp)}</td></tr>`; lastT = grp; }
        rows += `<tr><td class="kd">${esc(k.kode)}<div><span class="kn-st" style="min-width:0;background:${k.kategori === 'IKK' ? '#A25DDC' : 'var(--primary)'};font-size:10.5px;padding:1px 6px">${esc(k.kategori || 'IKU')}</span></div></td>
          <td class="ind"><b>${esc(k.indikator)}</b><div class="m">${esc(k.jenis === 'tujuan' ? 'Indikator tujuan' : 'Sasaran: ' + k.sasaran)}</div></td><td>${esc(k.satuan)}</td><td class="c" style="font-size:12px">${k.polaritas < 0 ? '↓ kecil' : '↑ besar'}</td>
          ${YS.map((t) => { const v = tgtSrc(k, t); return `<td class="r"${v.src === 'Cascading' ? ' title="dari Cascading" style="color:var(--muted)"' : ''}>${+t >= +k.berlaku_dari - 1 && +t <= +k.berlaku_sampai ? nf(v.v) : '<span class="muted">·</span>'}</td>`; }).join('')}
          <td class="c">${(k.sub_all ? 'Semua' : (k.sub_ids || []).length)} sub</td><td class="c">${ed ? `<button class="sp-ab" data-ed="${k.id}" title="Edit">${EP.icon('edit')}</button>` : ''}</td></tr>`;
      });
      // Eselon III (program) & IV (kegiatan/sub kegiatan): indikator & target dari Cascading
      const inPk = new Set(); (EP.state.pkSub || []).forEach((r) => { const n0 = EP.model && EP.model.byId.get(r.node_id); if (n0) EP.path(n0).forEach((x) => inPk.add(x.id)); });
      const imp = new Map((K.pkRows || []).map((r) => [+r.ind_id, r]));
      const nodeRows = (title, levels) => {
        const nodes = EP.model ? EP.flat((n) => levels.includes(n.level) && n.inds && n.inds.length) : [];
        let h = '', cnt = 0;
        nodes.forEach((n) => {
          const nmN = EP.hasNomenklatur && EP.hasNomenklatur(n.level) ? (n.nomenklatur || n.kinerja || '') : (n.kinerja || '');
          if (qs && ![n.kode, nmN, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(qs))) return;
          const kd = EP.kodeShort ? EP.kodeShort(n) : (n.kode || ''), lb = ({ program: 'Program', kegiatan: 'Kegiatan', subkegiatan: 'Sub Kegiatan' })[n.level] || '';
          n.inds.forEach((i0) => {
            cnt++;
            const mr = imp.get(i0.id), i = mr ? { id: i0.id, nama: mr.indikator, satuan: mr.satuan, polaritas: mr.polaritas, targets: mr.target || {} } : i0; // baris sudah di Master: tampilkan data Master
            h += `<tr><td class="kd">${esc(kd)}<div><span class="kn-st" style="min-width:0;background:#0EA5A4;font-size:10.5px;padding:1px 6px">${esc(lb)}</span></div></td>
              <td class="ind"><b>${esc(i.nama)}</b>${K.jjOk ? (imp.has(i.id) ? ` <span class="kn-st" style="min-width:0;background:#16A34A;font-size:10px;padding:1px 6px">di Master</span>${inPk.has(n.id) ? '' : ' <span class="kn-st" style="min-width:0;background:#F59E0B;font-size:10px;padding:1px 6px" title="Node ini belum dipilih di PK mana pun">belum terpakai di PK</span>'}` : ' <span class="kn-st" style="min-width:0;background:#94A3B8;font-size:10px;padding:1px 6px">belum di Master</span>') : ''}<div class="m">${esc(lb)}: ${esc(nmN)}</div></td><td>${esc(i.satuan || '')}</td><td class="c" style="font-size:12px">${i.polaritas < 0 ? '↓ kecil' : '↑ besar'}</td>
              ${YS.map((t) => `<td class="r"${mr ? '' : ' style="color:var(--muted)"'}>${nf(num((i.targets || {})[t]))}</td>`).join('')}
              <td class="c" style="font-size:12px">${esc(String(n.pj || '').split(/\r?\n/)[0] || '')}</td><td class="c">${ed ? `<button class="sp-ab" ${mr ? `data-ed="${mr.id}" title="Edit di Master"` : `data-node="${n.id}" title="Edit di Cascading"`}>${EP.icon('edit')}</button>` : ''}</td></tr>`;
          });
        });
        return h ? `<tr class="grp tj"><td colspan="${6 + YS.length}">${esc(title)} · ${cnt} indikator</td></tr>` + h : '';
      };
      if (!MV.jj || MV.jj === '3') rows += nodeRows('Eselon III — Indikator Program (Kepala Bidang / Sekretaris / UPT)', ['program']);
      if (!MV.jj || MV.jj === '4') rows += nodeRows('Eselon IV / Fungsional — Indikator Kegiatan & Sub Kegiatan (Kasubag / Kasi / JF)', ['kegiatan', 'subkegiatan']);
      view.innerHTML = `${CSS}<div class="md-card"><div class="sp-bar"><b style="font-size:16px">Master IKU / IKK</b>
          <input class="md-in" id="mi-q" placeholder="Cari kode / indikator / sasaran" value="${esc(MV.q)}" style="max-width:280px;font-size:12px;height:34px">
          <select class="md-in" id="mi-p" style="width:auto;height:34px">${pers.map((p) => `<option${p === MV.per ? ' selected' : ''}>${p}</option>`).join('')}<option value="all"${MV.per === 'all' ? ' selected' : ''}>Semua periode</option></select>
          <select class="md-in" id="mi-j" style="width:auto;height:34px"><option value="">Semua jenjang</option><option value="2"${MV.jj === '2' ? ' selected' : ''}>Eselon II (IKU/IKK)</option><option value="3"${MV.jj === '3' ? ' selected' : ''}>Eselon III (Program)</option><option value="4"${MV.jj === '4' ? ' selected' : ''}>Eselon IV / Fungsional (Kegiatan, Sub Kegiatan)</option></select>
          <div class="grow" style="flex:1"></div>${ed && K.jjOk ? `<button class="md-btn" id="mi-imp" title="Salin indikator Eselon III/IV dari Cascading ke Master (sekali; Cascading tidak diubah)">Impor dari Cascading</button>` : ''}${ed ? `<button class="md-btn pri" id="mi-add">${EP.icon('plus')} IKU/IKK</button>` : ''}</div>
        <div class="sp-wrap" style="margin:0 20px 16px"><table class="sp-tbl kn-tbl"><thead><tr><th>Kode</th><th>Indikator</th><th>Satuan</th><th class="c">Arah</th>${YS.map((t) => `<th class="r">${t}</th>`).join('')}<th class="c">Pendukung</th><th></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="${6 + YS.length}" class="re-empty">Belum ada IKU/IKK.</td></tr>`}</tbody></table></div>
        <p class="muted" style="font-size:12px;margin:-6px 20px 16px">IKU = Indikator Kinerja Utama (diukur & masuk rata-rata capaian di menu Kinerja); IKK = Indikator Kinerja Kunci (komponen/pendukung, mis. IKA, IKU udara, IKTL penyusun IKLH). Setiap indikator berlaku untuk satu periode Renstra. Angka abu-abu = target diambil dari Cascading. Baris Eselon III dan IV/Fungsional (Program, Kegiatan, Sub Kegiatan) bersumber dari Cascading; ubah lewat tombol edit.</p></div>`;
      const qi = view.querySelector('#mi-q'); let tq; qi.addEventListener('input', () => { clearTimeout(tq); tq = setTimeout(() => { MV.q = qi.value; draw(); const n = view.querySelector('#mi-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
      view.querySelector('#mi-j').onchange = (e) => { MV.jj = e.target.value; draw(); };
      view.querySelector('#mi-p').onchange = (e) => { MV.per = e.target.value; draw(); };
      const impB = view.querySelector('#mi-imp'); if (impB) impB.onclick = async () => {
        const have = new Set((K.pkRows || []).map((r) => +r.ind_id)), todo = [];
        EP.flat((n) => ['program', 'kegiatan', 'subkegiatan'].includes(n.level) && n.inds && n.inds.length).forEach((n) => n.inds.forEach((i) => { if (!have.has(i.id)) todo.push({ n, i }); }));
        if (!todo.length) return EP.toast('Semua indikator Eselon III/IV sudah ada di Master');
        if (impB.dataset.c !== '1') { impB.dataset.c = '1'; impB.textContent = 'Klik lagi: salin ' + todo.length + ' indikator (Cascading tidak diubah)'; setTimeout(() => { if (impB.isConnected) { impB.dataset.c = ''; impB.textContent = 'Impor dari Cascading'; } }, 8000); return; }
        impB.disabled = true;
        try {
          const rowsI = todo.map(({ n, i }, x) => ({ kategori: 'IKK', ikk_level: 'output', jenis: 'sasaran', kode: 'E' + (n.level === 'program' ? '3' : '4') + '.' + i.id, indikator: i.nama, satuan: i.satuan || '', polaritas: i.polaritas < 0 ? -1 : 1, target: Object.fromEntries(Object.entries(i.targets || {}).filter(([, v]) => v != null && v !== '')), berlaku_dari: 2026, berlaku_sampai: 2030, sub_ids: [], jenjang: n.level === 'program' ? '3' : '4', node_id: n.id, ind_id: i.id, urutan: 1000 + x }));
          for (let k = 0; k < rowsI.length; k += 100) await q(EP.sb.from('ep_iku').insert(rowsI.slice(k, k + 100)));
          await loadK(); EP.toast(rowsI.length + ' indikator disalin ke Master'); draw();
        } catch (e) { impB.disabled = false; alert('Impor gagal (tidak ada data yang berubah bila gagal pada batch pertama):\n' + e.message); }
      };
      const add = view.querySelector('#mi-add'); if (add) add.onclick = () => { const [a, b] = MV.per === 'all' ? [2026, 2030] : MV.per.split('–').map(Number); ikuForm(null, draw, { berlaku_dari: a, berlaku_sampai: b }); };
      view.querySelector('tbody').addEventListener('click', (e) => { const nb = e.target.closest('[data-node]'); if (nb && EP.model) { const nn = EP.model.byId.get(+nb.dataset.node); if (nn) return EP.views.editNode(nn); } const b = e.target.closest('[data-ed]'); if (b) ikuForm(K.rows.concat(K.pkRows || []).find((k) => k.id === +b.dataset.ed), draw); });
    };
    draw();
  };
  EP.kinerjaReady = () => K.ok;
  // indikator Eselon III/IV sebuah node dari Master (hasil impor); null bila belum ada di Master → pemanggil memakai Cascading
  EP.pkIndRow = (indId) => (K.pkRows || []).find((x) => +x.ind_id === +indId) || null; // baris Master untuk indikator Cascading tertentu
  EP.pkIndOf = (n) => { const r = (K.pkRows || []).filter((x) => +x.node_id === n.id).sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id); return r.length ? r.map((x) => ({ nama: x.indikator, satuan: x.satuan, targets: x.target || {}, polaritas: x.polaritas })) : null; };
  // Master IKU untuk dokumen lain (PK, Renstra, RKT, Capaian Sasaran): tujuan → sasaran → indikator
  // IKU periode terbaru (berlaku_dari paling akhir), dipakai seluruh dokumen Data SAKIP
  const latestIku = () => { const L = K.rows.filter((k) => k.kategori !== 'IKK'); if (!L.length) return []; const mx = Math.max(...L.map((k) => +k.berlaku_dari || 0)); return L.filter((k) => (+k.berlaku_dari || 0) === mx).sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id); };
  EP.ikuLatest = latestIku;
  EP.ikuSas = (y, opt) => {
    if (!K.ok) return [];
    let R = opt && opt.latest ? latestIku() : active(y).filter((k) => k.kategori !== 'IKK');
    if (opt && opt.pj && EP.ikuPjKeep) R = R.filter((k) => EP.ikuPjKeep(k.id, y, opt.pj)); // isian sesuai pejabat (menu Kinerja)
    if (!R.length) return [];
    const ind = (k) => { const t = tgt(k, y), r = real(k, y), ys = Object.keys(Object.assign({}, k.target || {}, (indOf(k) || {}).targets || {})).sort();
      const ka = String(+k.berlaku_dari - 1); return { kode: k.kode, nama: k.indikator, satuan: k.satuan || '', target: t, realisasi: r, capaian: cap(k, y), formula: k.formula || '', sumber: k.sumber || '', polaritas: k.polaritas,
        kondisiAwal: real(k, ka) != null ? real(k, ka) : tgt(k, ka), targets: Object.fromEntries(ys.map((t2) => [t2, tgt(k, t2)])), sub_ids: k.sub_ids || [], sub_all: !!k.sub_all, iku: k }; };
    const out = [];
    const tj = (txt) => { let o = out.find((x) => x.text === txt); if (!o) { o = { text: txt, inds: [], sas: [] }; out.push(o); } return o; };
    R.filter((k) => k.jenis === 'tujuan').forEach((k) => tj(k.sasaran).inds.push(ind(k)));
    R.filter((k) => k.jenis !== 'tujuan').forEach((k) => { const t = tj(k.tujuan || (out[0] && out[0].text) || ''); let sa = t.sas.find((x) => x.text === k.sasaran); if (!sa) { sa = { text: k.sasaran, inds: [] }; t.sas.push(sa); } sa.inds.push(ind(k)); });
    return out;
  };
  EP.kin = { K, q, num, nf, pf, rp, active, tgt, tgtSrc, real, realSrc, cap, status, predikat, lbl, bar, years, defYear, loadK, paguOf, reaRp, pPer, lastR, sakipOf, indOf, ikuForm };
})();
