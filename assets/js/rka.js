/* e-planner — RKA (Rencana Kerja dan Anggaran): Program ▸ Sub Kegiatan ▸ Rekening ▸ Rincian Belanja.
   Sumber data awal: RKA SIPD (dokumen per sub kegiatan). Tabel: ep_rka_sub, ep_rka_rek, ep_rka_item. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
  const D = { y: null, subs: [], reks: [], items: [], ok: false, err: '' };
  const V = { q: '', open: new Set(), initY: '', sel: null, scroll: 0 };
  const f2 = (v) => (+v || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pc = (r, p) => (p ? ((r / p) * 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0,00');
  const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || (a.urutan || 0) - (b.urutan || 0) || a.id - b.id;
  const byU = (a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id;
  const num = (s) => EP.parseNum(s);
  // koefisien "2 Orang x 3 Hari" → 6
  const kVal = (s) => { const m = String(s || '').match(/\d+(?:[.,]\d+)?/g); return m ? m.reduce((a, x) => a * parseFloat(x.replace(/\./g, '').replace(',', '.')), 1) : 0; };

  async function pageAll(build) { const out = []; let from = 0; for (;;) { const rows = await q(build().range(from, from + 999)); out.push(...rows); if (rows.length < 1000) break; from += 1000; } return out; }
  async function load(y) {
    D.y = y; D.err = '';
    try {
      D.subs = await pageAll(() => EP.sb.from('ep_rka_sub').select('*').eq('tahun', +y).order('id'));
      const ids = D.subs.map((s) => s.id);
      D.reks = ids.length ? await pageAll(() => EP.sb.from('ep_rka_rek').select('*').in('sub_id', ids).order('id')) : [];
      const rids = D.reks.map((r) => r.id); D.items = [];
      for (let i = 0; i < rids.length; i += 150) D.items.push(...await pageAll(() => EP.sb.from('ep_rka_item').select('*').in('rek_id', rids.slice(i, i + 150)).order('id')));
      D.ok = true;
    } catch (e) { D.ok = false; D.err = e.message; }
  }

  /* ---------- struktur ---------- */
  function build() {
    const itemsOf = new Map(), reksOf = new Map();
    D.items.forEach((it) => { (itemsOf.get(it.rek_id) || itemsOf.set(it.rek_id, []).get(it.rek_id)).push(it); });
    D.reks.forEach((r) => {
      r._items = (itemsOf.get(r.id) || []).sort(byU);
      r._pagu = r._items.reduce((a, i) => a + (+i.total || 0), 0);
      const gm = new Map(); r._items.forEach((i) => { const k = i.grp || ''; if (!gm.has(k)) gm.set(k, { nama: k, ket: i.ket, sumber: i.sumber, items: [] }); gm.get(k).items.push(i); });
      r._groups = [...gm.values()].map((g) => Object.assign(g, { total: g.items.reduce((a, i) => a + (+i.total || 0), 0) }));
      (reksOf.get(r.sub_id) || reksOf.set(r.sub_id, []).get(r.sub_id)).push(r);
    });
    const progs = new Map();
    D.subs.slice().sort(byK).forEach((s) => {
      s._reks = (reksOf.get(s.id) || []).sort((a, b) => byU(a, b));
      s._pagu = s._reks.reduce((a, r) => a + r._pagu, 0); s._rea = s._reks.reduce((a, r) => a + (+r.realisasi || 0), 0);
      const k = s.program_kode || '-';
      if (!progs.has(k)) progs.set(k, { kode: k, nama: s.program_nama || '', subs: [] });
      progs.get(k).subs.push(s);
    });
    const P = [...progs.values()].sort(byK);
    P.forEach((p) => { p._pagu = p.subs.reduce((a, s) => a + s._pagu, 0); p._rea = p.subs.reduce((a, s) => a + s._rea, 0); });
    return P;
  }


  /* ---------- tampilan (format sama dengan menu Renja) ---------- */
  const CSS = `<style>
  #rk-tbl th:nth-child(1){width:24%}#rk-tbl th.n{width:12%}#rk-tbl th:nth-child(6){width:6%}#rk-tbl td.n{font-size:12px}
  #rk-tbl td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:400}
  #rk-tbl tr.l-subkegiatan td.sp-u{font-weight:600}#rk-tbl tr.l-rek td.sp-u{font-weight:400}
  #rk-tbl .sm2{font-size:10.5px;color:#6b7280;font-weight:400;margin-top:2px}
  #rk-tbl tr.rk-x>td{padding:4px 10px 12px 10px;background:#FAFBFD}
  .rk-in{width:100%;border-collapse:separate;border-spacing:0;font-size:12px;background:#fff;border:1px solid var(--line);border-radius:10px;overflow:hidden}
  .rk-in th{background:#F6F8FB;font-weight:700;padding:8px 10px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap;position:static;font-size:12px}
  .rk-in td{padding:6px 10px;border-bottom:1px solid var(--line-2);vertical-align:top;background:#fff;font-weight:400}
  .rk-in th.n,.rk-in td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .rk-in tr.g td{background:#F8FAFC;font-weight:700}.rk-in tr.i td:first-child{padding-left:22px}
  .rk-in .sp{font-size:11px;color:var(--muted);margin-top:1px;font-weight:400}
  .rk-in .sp-ab{width:26px;height:26px;border-radius:7px;margin-left:3px}.rk-in .sp-ab svg{width:12px;height:12px}.rk-in .sp-act{white-space:nowrap;text-align:right;width:1%}
  .rk-f{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}.rk-f label{display:block;font-size:12.5px;font-weight:600;margin-bottom:4px}.rk-f .w{grid-column:1/-1}.rk-f .input{width:100%}
  .rk-meta{display:grid;grid-template-columns:150px 1fr;gap:4px 10px;font-size:12.5px;margin:12px 0 4px}.rk-meta div:nth-child(odd){color:#64748b}
  </style>`;
  const REK_C = '#0369A1';
  const pill = (lv) => (lv === 'rek' ? `<span class="md-pill" style="--c:${REK_C}">Rekening</span>` : EP.pill(lv));
  const lines = (d, more, own) => {
    let h = '';
    for (let k = 0; k < d; k++) {
      const x = 19 + k * 22;
      if (k < d - 1) { if (more[k + 1]) h += `<i class="tl v" style="left:${x}px"></i>`; }
      else h += `<i class="tl ${more[d] ? 'v' : 'vh'}" style="left:${x}px"></i><i class="tl h" style="left:${x}px"></i>`;
    }
    if (own) h += `<i class="tl vb" style="left:${19 + d * 22}px"></i>`;
    return h;
  };
  const fmt = (v) => (v ? Math.round(v).toLocaleString('id-ID') : '0');
  const shortK = (lv, k) => { const s = String(k || '').split('.'); return lv === 'program' ? s.slice(-1).join('.') : lv === 'subkegiatan' ? s.slice(-1).join('.') : s.slice(-2).join('.'); };

  EP.views.rka = async function (view) {
    const y = String(EP.state.year);
    if (!D.ok || D.y !== y) { view.innerHTML = '<div class="card" style="padding:24px">Memuat RKA…</div>'; await load(y); }
    if (!D.ok) { view.innerHTML = `<div class="card" style="padding:24px"><b>Data RKA belum dapat dimuat.</b><div class="muted">${esc(D.err)}</div></div>`; return; }
    const ed = EP.canEdit();
    view.innerHTML = `${CSS}<div class="md-stack">
      <div class="md-card">
        <div class="md-filter" style="align-items:center;flex-wrap:wrap;padding-bottom:16px">
          <div class="md-f grow" style="min-width:240px"><input class="md-in" id="rk-q" placeholder="Cari Sub Kegiatan, Bidang, PPTK" value="${esc(V.q)}" autocomplete="off" aria-label="Cari"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="md-btn ol" id="rk-reset" title="Kosongkan pencarian dan kembalikan tampilan semula">Reset</button>
          ${ed ? `<button class="md-btn pri" id="rk-add">${EP.icon('plus')} Program</button>` : ''}</div>
        </div>
      </div>
      <div class="md-card md-tbl-card">
        <div class="sp-wrap" id="rk-wrap" style="margin-top:10px"><table class="sp-tbl sp-mx" id="rk-tbl"></table></div>
        <div class="md-foot"><span id="rk-count"></span></div>
      </div></div>
      <div class="card isi-detail re-panel" id="rk-panel" style="display:none"></div>`;
    view.classList.add('re-layout');
    const wrap = view.querySelector('#rk-wrap'), tbl = view.querySelector('#rk-tbl');
    let P = [];
    const btn = (a, id, ic, t, cls) => `<button class="sp-ab${cls ? ' ' + cls : ''}" data-a="${a}" data-id="${esc(id)}" title="${t}">${EP.icon(ic)}</button>`;
    const nums = (p, r) => `<td class="n">${fmt(p)}</td><td class="n">${fmt(r)}</td><td class="n">${fmt(p - r)}</td><td class="n">${pc(r, p)}</td>`;
    const tg = (k, has) => (has ? `<button class="sp-tg" data-t="${esc(k)}" aria-label="Buka/tutup" title="${V.open.has(k) ? 'Tutup' : 'Buka'}">${V.open.has(k) ? '−' : '+'}</button>` : '<span class="sp-tgx"></span>');
    const row = (lv, key, sel, kode, nama, sub2, d, more, own, has, p, r) => `<tr class="l-${lv === 'rek' ? 'rek' : lv}${V.sel === sel ? ' sel' : ''}" data-sel="${esc(sel)}"><td class="sp-kd" style="padding-left:${10 + d * 22}px">${lines(d, more, own)}<div class="kd-w">${tg(key, has)}<div>${pill(lv)}<div class="kd-c" title="${esc(kode)}">${esc(shortK(lv, kode))}</div></div></div></td><td class="sp-u">${esc(nama)}${sub2 ? `<div class="sm2">${esc(sub2)}</div>` : ''}</td>${nums(p, r)}</tr>`;

    const inner = (r) => {
      const rows = r._groups.map((g, gi) => `<tr class="g"><td>${esc(g.nama || '-')}${g.ket && g.ket !== '-' ? `<div class="sp">${esc(g.ket)}</div>` : ''}${g.sumber ? `<div class="sp">Sumber Dana: ${esc(g.sumber)}</div>` : ''}</td><td></td><td></td><td></td><td class="n">${f2(g.total)}</td>
          <td class="sp-act">${ed ? btn('add-g', r.id + ':' + gi, 'plus', 'Tambah rincian pada kelompok ini') + btn('ed-g', r.id + ':' + gi, 'edit', 'Edit kelompok') + btn('del-g', r.id + ':' + gi, 'trash', 'Hapus kelompok', 'del') : ''}</td></tr>`
        + g.items.map((i) => `<tr class="i"><td>${esc(i.uraian)}<div class="sp">Spesifikasi: ${esc(i.spek || '-')}</div></td><td>${esc(i.koef || '')}</td><td>${esc(i.satuan || '')}</td><td class="n">${f2(i.harga)}${+i.ppn ? `<div class="sp">PPN ${esc(String(i.ppn).replace('.', ','))}%</div>` : ''}</td><td class="n">${f2(i.total)}</td>
          <td class="sp-act">${ed ? btn('ed-i', i.id, 'edit', 'Edit rincian') + btn('del-i', i.id, 'trash', 'Hapus rincian', 'del') : ''}</td></tr>`).join('')).join('');
      return `<table class="rk-in"><thead><tr><th>Rincian Belanja / Rincian Objek Belanja</th><th>Koefisien</th><th>Satuan</th><th class="n">Harga Satuan (Rp)</th><th class="n">Total (Rp)</th><th class="sp-act">${ed ? btn('add-r', r.id, 'plus', 'Tambah rincian') : ''}</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="muted" style="text-align:center;padding:12px">Belum ada rincian belanja.</td></tr>'}</tbody></table>`;
    };
    const draw = () => {
      P = build();
      const qs = V.q.trim().toLowerCase();
      const hit = (s) => !qs || [s.kode, s.nama, s.bidang, s.pptk, s.program_nama, s.kegiatan_nama].some((x) => x && String(x).toLowerCase().includes(qs));
      const out = []; let nS = 0, tp = 0, tr = 0;
      const PL = P.map((p) => ({ p, subs: p.subs.filter(hit) })).filter((x) => x.subs.length || !qs);
      PL.forEach(({ p, subs }, pi) => {
        tp += p._pagu; tr += p._rea;
        const pk = 'p' + p.kode, po = !!qs || V.open.has(pk), pm = [pi < PL.length - 1];
        out.push(row('program', pk, pk, p.kode, p.nama, '', 0, pm, po && subs.length > 0, subs.length > 0, p._pagu, p._rea));
        if (!po) return;
        subs.forEach((s, si) => {
          nS++;
          const sk = 's' + s.id, so = V.open.has(sk), sm = pm.concat(si < subs.length - 1);
          const sub2 = [s.bidang ? 'Bidang: ' + s.bidang : '', s.pptk ? 'PPTK: ' + s.pptk : ''].filter(Boolean).join(' · ');
          out.push(row('subkegiatan', sk, sk, s.kode, s.nama, sub2, 1, sm, so && s._reks.length > 0, s._reks.length > 0, s._pagu, s._rea));
          if (!so) return;
          s._reks.forEach((r, ri) => {
            const rk = 'r' + r.id, ro = V.open.has(rk), rm = sm.concat(ri < s._reks.length - 1);
            out.push(row('rek', rk, rk, r.kode, r.uraian, '', 2, rm, false, true, r._pagu, +r.realisasi || 0));
            if (ro) out.push(`<tr class="rk-x"><td colspan="6" style="padding-left:${10 + 3 * 22}px">${inner(r)}</td></tr>`);
          });
        });
      });
      tbl.innerHTML = `<thead><tr><th class="sp-kd">Kode</th><th>Program/Sub Kegiatan/Rekening</th><th class="n">Pagu (Rp)</th><th class="n">Realisasi SPJ (Rp)</th><th class="n">Sisa (Rp)</th><th class="n">%</th></tr></thead>`
        + `<tbody>${out.join('') || `<tr><td colspan="6" class="re-empty">${qs ? 'Tidak ada baris yang cocok dengan filter.' : `Belum ada RKA tahun ${esc(y)}.`}</td></tr>`}</tbody>`
        + (out.length ? `<tfoot><tr><td colspan="2">Jumlah</td>${nums(tp, tr)}</tr></tfoot>` : '');
      wrap.scrollTop = V.scroll || 0;
      view.querySelector('#rk-count').textContent = `${PL.length} program · ${nS || D.subs.length} sub kegiatan${qs ? ' (terfilter)' : ''}`;
    };
    if (V.initY !== y && D.subs.length) { V.initY = y; build().forEach((p) => V.open.add('p' + p.kode)); }
    draw();

    let tq; view.querySelector('#rk-q').addEventListener('input', (e) => { clearTimeout(tq); tq = setTimeout(() => { V.q = e.target.value; draw(); }, 180); });
    view.querySelector('#rk-reset').onclick = () => { V.q = ''; view.querySelector('#rk-q').value = ''; V.open.clear(); P.forEach((p) => V.open.add('p' + p.kode)); V.scroll = 0; draw(); };
    wrap.addEventListener('scroll', () => { V.scroll = wrap.scrollTop; });
    const reload = async () => { V.scroll = wrap.scrollTop; await load(y); draw(); drawPanel(); };
    const run = async (fn, okMsg) => { try { await fn(); if (okMsg) EP.toast(okMsg); await reload(); } catch (e) { EP.toast(e.message, true); } };
    const findRek = (id) => D.reks.find((r) => r.id === +id), findSub = (id) => D.subs.find((s) => s.id === +id), findItem = (id) => D.items.find((i) => i.id === +id);
    const grpOf = (key) => { const [rid, gi] = String(key).split(':'); const r = findRek(rid); return { r, g: r && r._groups[+gi] }; };

    const ask = (title, msg, fn) => EP.modal({ title, body: `<p style="margin:0">${msg}</p>`, foot: `<button class="btn" data-close>Batal</button><button class="btn danger-solid" id="rk-yes">Hapus</button>`,
      onMount: (m) => { m.el.querySelector('#rk-yes').onclick = async () => { m.close(); await run(fn, 'Terhapus'); }; } });
    const fieldsHtml = (fields) => `<div class="rk-f">${fields.map((f) => `<div class="${f.w ? 'w' : ''}"><label>${esc(f.l)}</label>${f.opts ? `<select class="input" data-k="${f.k}"${f.dis ? ' disabled' : ''}>${f.opts.map((o) => `<option value="${esc(o[0])}"${String(o[0]) === String(f.v ?? '') ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`
      : f.ta ? `<textarea class="input" rows="2" data-k="${f.k}"${f.dis ? ' disabled' : ''}>${esc(f.v ?? '')}</textarea>` : `<input class="input" data-k="${f.k}" value="${esc(f.v ?? '')}"${f.list ? ` list="${f.list}"` : ''}${f.ro || f.dis ? ' readonly' : ''}${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>`}</div>`).join('')}</div>`;
    const valOf = (root) => { const o = {}; root.querySelectorAll('[data-k]').forEach((el) => (o[el.dataset.k] = el.value.trim())); return o; };
    const form = (title, fields, onSave, extra) => EP.modal({
      title, size: 'lg', body: `${fieldsHtml(fields)}${extra || ''}<div class="err" id="rk-e"></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="rk-ok">Simpan</button>`,
      onMount: (m) => {
        m.el.querySelector('#rk-ok').onclick = async () => { const b = m.el.querySelector('#rk-ok'); b.disabled = true; try { await onSave(valOf(m.el), m); m.close(); EP.toast('Tersimpan'); await reload(); } catch (e) { m.el.querySelector('#rk-e').textContent = e.message; b.disabled = false; } };
        fields.forEach((f) => f.on && f.on(m));
      }
    });

    /* ---- pilihan & form ---- */
    const master = (lv) => (EP.state.master || []).filter((m) => m.level === lv).sort(byK);
    const dl = () => {
      const units = [...new Set((EP.state.pegawai || []).map((g) => g.sub_unit).concat(D.subs.map((x) => x.bidang)).filter(Boolean))];
      const peg = (EP.state.pegawai || []).filter((g) => g.aktif !== false).map((g) => g.nama);
      return `<datalist id="rk-dl-b">${units.map((u) => `<option value="${esc(u)}">`).join('')}</datalist><datalist id="rk-dl-p">${peg.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>`;
    };
    const addSub = (progKode) => {
      const progs = master('program'), subsM = master('subkegiatan');
      const pk = progKode || (progs[0] && progs[0].kode) || '';
      const subOpts = (p) => [['', '— pilih sub kegiatan —']].concat(subsM.filter((m) => String(m.kode).startsWith(p + '.') && !D.subs.some((x) => x.kode === m.kode)).map((m) => [m.kode, m.kode + ' ' + (m.nomenklatur || '')]));
      form(progKode ? 'Tambah Sub Kegiatan RKA' : 'Tambah Program RKA', [
        { k: 'program', l: 'Program', w: 1, v: pk, opts: progs.map((m) => [m.kode, m.kode + ' ' + (m.nomenklatur || '')]), on: (m) => { const ps = m.el.querySelector('[data-k=program]'), ss = m.el.querySelector('[data-k=sub]'); ps.onchange = () => { ss.innerHTML = subOpts(ps.value).map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join(''); }; } },
        { k: 'sub', l: 'Sub Kegiatan', w: 1, v: '', opts: subOpts(pk) },
        { k: 'bidang', l: 'Bidang', v: '', list: 'rk-dl-b' }, { k: 'pptk', l: 'PPTK', v: '', list: 'rk-dl-p' }
      ], async (v) => {
        if (!v.sub) throw new Error('Pilih sub kegiatan.');
        const mp = progs.find((m) => m.kode === v.program), ms = subsM.find((m) => m.kode === v.sub), kk = v.sub.split('.').slice(0, 5).join('.'), mk = master('kegiatan').find((m) => m.kode === kk);
        await q(EP.sb.from('ep_rka_sub').insert({ tahun: +y, kode: v.sub, nama: ms ? ms.nomenklatur : '', program_kode: v.program, program_nama: mp ? mp.nomenklatur : '', kegiatan_kode: kk, kegiatan_nama: mk ? mk.nomenklatur : '', bidang: v.bidang || null, pptk: v.pptk || null, urutan: D.subs.length }));
        V.open.add('p' + v.program);
      }, dl());
    };
    const addRek = (s) => form('Tambah Rekening Belanja', [
      { k: 'kode', l: 'Kode Rekening', v: '', ph: '5.1.02.01.001.00024' }, { k: 'realisasi', l: 'Realisasi SPJ (Rp)', v: '0' }, { k: 'uraian', l: 'Uraian Rekening', w: 1, v: '', ta: 1 }
    ], async (v) => {
      if (!/^5(\.\d+)+$/.test(v.kode)) throw new Error('Kode rekening tidak valid.');
      await q(EP.sb.from('ep_rka_rek').insert({ sub_id: s.id, kode: v.kode, uraian: v.uraian, realisasi: num(v.realisasi), urutan: s._reks.length })); V.open.add('s' + s.id);
    });
    const itemForm = (it, rek, g) => {
      const base = it || {}, grp = g || (it ? { nama: it.grp, ket: it.ket, sumber: it.sumber } : null);
      const sumbers = [...new Set(D.items.map((i) => i.sumber).filter(Boolean))];
      form(it ? 'Edit Rincian Belanja' : 'Tambah Rincian Belanja', [
        { k: 'grp', l: 'Kelompok Belanja', v: grp ? grp.nama : '', list: 'rk-dl-g', ph: 'mis. Belanja Alat Tulis Kantor' },
        { k: 'sumber', l: 'Sumber Dana', v: grp ? grp.sumber : (sumbers[0] || ''), list: 'rk-dl-s' },
        { k: 'uraian', l: 'Uraian Rincian', w: 1, v: base.uraian, ta: 1 },
        { k: 'spek', l: 'Spesifikasi', w: 1, v: base.spek },
        { k: 'koef', l: 'Koefisien', v: base.koef, ph: 'mis. 2 Orang x 3 Hari' },
        { k: 'satuan', l: 'Satuan', v: base.satuan, ph: 'mis. Orang Hari' },
        { k: 'harga', l: 'Harga Satuan (Rp)', v: it ? f2(it.harga) : '' },
        { k: 'ppn', l: 'PPN (%)', v: it ? String(+it.ppn || 0).replace('.', ',') : '0' },
        { k: 'total', l: 'Total (Rp)', w: 1, v: it ? f2(it.total) : '0,00', ro: 1,
          on: (m) => { const g2 = (k) => m.el.querySelector(`[data-k=${k}]`); const calc = () => { g2('total').value = f2(kVal(g2('koef').value) * num(g2('harga').value) * (1 + num(g2('ppn').value) / 100)); }; ['koef', 'harga', 'ppn'].forEach((k) => g2(k).addEventListener('input', calc)); } }
      ], async (v) => {
        if (!v.uraian) throw new Error('Uraian rincian wajib diisi.');
        const row2 = { grp: v.grp, sumber: v.sumber || null, uraian: v.uraian, spek: v.spek || null, koef: v.koef, satuan: v.satuan, harga: num(v.harga), ppn: num(v.ppn), total: Math.round(kVal(v.koef) * num(v.harga) * (1 + num(v.ppn) / 100) * 100) / 100 };
        if (it) await q(EP.sb.from('ep_rka_item').update(row2).eq('id', it.id));
        else { await q(EP.sb.from('ep_rka_item').insert(Object.assign(row2, { rek_id: rek.id, ket: grp ? grp.ket || null : null, urutan: rek._items.length }))); V.open.add('r' + rek.id); }
      }, `<datalist id="rk-dl-g">${[...new Set(D.items.map((i) => i.grp).filter(Boolean))].map((u) => `<option value="${esc(u)}">`).join('')}</datalist><datalist id="rk-dl-s">${sumbers.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>`);
    };
    const grpForm = (r, g) => form('Edit Kelompok Belanja', [
      { k: 'nama', l: 'Nama Kelompok', w: 1, v: g.nama }, { k: 'ket', l: 'Keterangan', w: 1, v: g.ket }, { k: 'sumber', l: 'Sumber Dana', w: 1, v: g.sumber }
    ], (v) => q(EP.sb.from('ep_rka_item').update({ grp: v.nama, ket: v.ket || null, sumber: v.sumber || null }).in('id', g.items.map((i) => i.id))));

    /* ---- panel edit (klik label level, seperti Renja) ---- */
    const closePanel = () => { V.sel = null; drawPanel(); draw(); };
    const drawPanel = () => {
      const panel = view.querySelector('#rk-panel'), k = V.sel || '', t = k[0], id = k.slice(1);
      const p = t === 'p' && P.find((x) => x.kode === id), s = t === 's' && findSub(id), r = t === 'r' && findRek(id);
      if (!p && !s && !r) { V.sel = null; panel.style.display = 'none'; view.classList.remove('re-open'); return; }
      view.classList.add('re-open'); panel.style.display = '';
      const lv = p ? 'program' : s ? 'subkegiatan' : 'rek', col = lv === 'rek' ? REK_C : EP.LEVEL_COLOR[lv], lab = lv === 'rek' ? 'Rekening Belanja' : EP.LEVEL_LABEL[lv];
      const pagu = p ? p._pagu : s ? s._pagu : r._pagu, rea = p ? p._rea : s ? s._rea : +r.realisasi || 0;
      let fl, body2 = '', addLbl = '';
      if (p) { fl = [{ k: 'kode', l: 'Kode Program', v: p.kode, ro: 1 }, { k: 'nama', l: 'Nama Program', w: 1, v: p.nama, ta: 1, dis: !ed }]; addLbl = 'Tambah Sub Kegiatan'; }
      if (s) {
        fl = [{ k: 'kode', l: 'Kode Sub Kegiatan', v: s.kode, ro: 1 }, { k: 'keg', l: 'Kegiatan', v: (s.kegiatan_kode || '') + ' ' + (s.kegiatan_nama || ''), ro: 1 }, { k: 'nama', l: 'Nama Sub Kegiatan', w: 1, v: s.nama, ta: 1, dis: !ed }, { k: 'bidang', l: 'Bidang', v: s.bidang, list: 'rk-dl-b', dis: !ed }, { k: 'pptk', l: 'PPTK', v: s.pptk, list: 'rk-dl-p', dis: !ed }];
        const m = s.meta || {}; const keys = Object.keys(m).filter((x) => m[x]);
        if (keys.length) body2 = `<div class="rk-meta">${keys.map((x) => `<div>${esc(x)}</div><div>${esc(m[x])}</div>`).join('')}</div>`;
        addLbl = 'Tambah Rekening';
      }
      if (r) { fl = [{ k: 'kode', l: 'Kode Rekening', v: r.kode, dis: !ed }, { k: 'realisasi', l: 'Realisasi SPJ (Rp)', v: Math.round(+r.realisasi || 0).toLocaleString('id-ID'), dis: !ed }, { k: 'uraian', l: 'Uraian Rekening', w: 1, v: r.uraian, ta: 1, dis: !ed }]; body2 = `<div style="margin-top:14px">${inner(r)}</div>`; addLbl = 'Tambah Rincian'; }
      const kode = p ? p.kode : s ? s.kode : r.kode, nama = p ? p.nama : s ? s.nama : r.uraian;
      panel.innerHTML = `<div class="card-h"><h3 style="font-size:16px;font-weight:700;color:${col};margin:0">${esc(lab)} · RKA ${esc(y)}</h3><div class="spacer"></div><button class="btn sm re-bt green" id="rkp-x">← Kembali</button>${ed ? `<button class="btn sm primary re-bt" id="rkp-add" style="margin-left:8px">${EP.icon('plus')} ${addLbl}</button><button class="btn sm primary" id="rkp-sv" style="margin-left:8px">Simpan</button><button class="btn sm danger" id="rkp-del" style="margin-left:8px">${EP.icon('trash')} Hapus</button>` : ''}</div>
        <div class="card-b" style="overflow:auto"><div class="ra-head"><b>${esc(kode)}</b> ${esc(nama)}</div>
          <div class="rk-meta" style="grid-template-columns:repeat(4,1fr);text-align:right;margin:8px 0 14px"><div style="text-align:left">Pagu</div><div>Realisasi SPJ</div><div>Sisa</div><div>%</div><div style="text-align:left;color:#111;font-weight:700">${fmt(pagu)}</div><div style="color:#111;font-weight:700">${fmt(rea)}</div><div style="color:#111;font-weight:700">${fmt(pagu - rea)}</div><div style="color:#111;font-weight:700">${pc(rea, pagu)}</div></div>
          <div id="rkp-f">${fieldsHtml(fl)}</div>${s ? dl() : ''}${body2}<div class="err" id="rkp-e"></div></div>`;
      const $ = (x) => panel.querySelector(x);
      $('#rkp-x').onclick = closePanel;
      if (!ed) return;
      $('#rkp-add').onclick = () => (p ? addSub(p.kode) : s ? addRek(s) : itemForm(null, r));
      $('#rkp-sv').onclick = async () => {
        const v = valOf($('#rkp-f')), b = $('#rkp-sv'); b.disabled = true;
        try {
          if (p) await q(EP.sb.from('ep_rka_sub').update({ program_nama: v.nama }).eq('tahun', +y).eq('program_kode', p.kode));
          if (s) await q(EP.sb.from('ep_rka_sub').update({ nama: v.nama, bidang: v.bidang || null, pptk: v.pptk || null, updated_at: new Date().toISOString() }).eq('id', s.id));
          if (r) { if (!/^5(\.\d+)+$/.test(v.kode)) throw new Error('Kode rekening tidak valid.'); await q(EP.sb.from('ep_rka_rek').update({ kode: v.kode, uraian: v.uraian, realisasi: num(v.realisasi) }).eq('id', r.id)); }
          EP.toast('Tersimpan'); await reload();
        } catch (e) { $('#rkp-e').textContent = e.message; b.disabled = false; }
      };
      $('#rkp-del').onclick = () => {
        if (p) ask('Hapus Program', `Hapus program <b>${esc(p.kode)}</b> beserta ${p.subs.length} sub kegiatan, rekening, dan rincian belanjanya dari RKA ${esc(y)}?`, async () => { await q(EP.sb.from('ep_rka_sub').delete().eq('tahun', +y).eq('program_kode', p.kode)); V.sel = null; });
        if (s) ask('Hapus Sub Kegiatan', `Hapus sub kegiatan <b>${esc(s.kode)}</b> beserta seluruh rekening dan rincian belanjanya?`, async () => { await q(EP.sb.from('ep_rka_sub').delete().eq('id', s.id)); V.sel = null; });
        if (r) ask('Hapus Rekening', `Hapus rekening <b>${esc(r.kode)}</b> beserta ${r._items.length} rincian belanjanya?`, async () => { await q(EP.sb.from('ep_rka_rek').delete().eq('id', r.id)); V.sel = null; });
      };
      panel.querySelectorAll('.rk-in').forEach((t2) => t2.addEventListener('click', onAct));
    };

    function onAct(e) {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, id = b.dataset.id;
      if (a === 'add-r') itemForm(null, findRek(id));
      else if (a === 'add-g') { const { r, g } = grpOf(id); itemForm(null, r, g); }
      else if (a === 'ed-g') { const { r, g } = grpOf(id); grpForm(r, g); }
      else if (a === 'del-g') { const { g } = grpOf(id); ask('Hapus Kelompok', `Hapus kelompok <b>${esc(g.nama || '-')}</b> beserta ${g.items.length} rincian belanjanya?`, () => q(EP.sb.from('ep_rka_item').delete().in('id', g.items.map((i) => i.id)))); }
      else if (a === 'ed-i') { const it = findItem(id); itemForm(it, findRek(it.rek_id)); }
      else if (a === 'del-i') { const it = findItem(id); ask('Hapus Rincian', `Hapus rincian <b>${esc(it.uraian)}</b>?`, () => q(EP.sb.from('ep_rka_item').delete().eq('id', it.id))); }
    }

    view.querySelector('#rk-add') && (view.querySelector('#rk-add').onclick = () => addSub(null));
    tbl.addEventListener('mouseover', (e) => { const tr = e.target.closest('tr[data-sel]'); tbl.querySelectorAll('tr.hv').forEach((x) => x.classList.remove('hv')); if (tr) tr.classList.add('hv'); });
    tbl.addEventListener('mouseleave', () => tbl.querySelectorAll('tr.hv').forEach((x) => x.classList.remove('hv')));
    tbl.addEventListener('click', (e) => {
      const t = e.target.closest('[data-t]');
      if (t) { const k = t.dataset.t; V.open.has(k) ? V.open.delete(k) : V.open.add(k); V.scroll = wrap.scrollTop; draw(); return; }
      if (e.target.closest('[data-a]')) return onAct(e);
      const pl = e.target.closest('.md-pill'), tr = pl && e.target.closest('tr[data-sel]');
      if (tr) { V.sel = tr.dataset.sel; V.scroll = wrap.scrollTop; draw(); drawPanel(); }
    });
    drawPanel();
  };
})();
