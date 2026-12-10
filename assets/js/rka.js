/* e-planner — RKA (Rencana Kerja dan Anggaran): Program ▸ Sub Kegiatan ▸ Rekening ▸ Rincian Belanja.
   Sumber data awal: RKA SIPD (dokumen per sub kegiatan). Tabel: ep_rka_sub, ep_rka_rek, ep_rka_item. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
  const D = { y: null, subs: [], reks: [], items: [], ok: false, err: '' };
  const V = { q: '', open: new Set(), initY: '' };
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

  /* ---------- tampilan ---------- */
  const CSS = `<style>
  #rka-t td{padding-top:8px;padding-bottom:8px}#rka-t th.n,#rka-t td.n{text-align:right}
  #rka-t .cv{display:inline-grid;place-items:center;width:20px;height:20px;border:0;background:none;cursor:pointer;color:#64748b;padding:0;margin-right:4px;vertical-align:middle;transition:transform .15s}
  #rka-t .cv svg{width:15px;height:15px}#rka-t .cv.o{transform:none}#rka-t .cv:not(.o){transform:rotate(-90deg)}
  #rka-t tr.rk-p td{background:#EEF4FF;font-weight:700}#rka-t td.u{min-width:280px}#rka-t tr.rk-s td{font-weight:600}#rka-t tr.rk-s td.u{padding-left:30px}
  #rka-t tr.rk-r td.u{padding-left:56px}#rka-t tr.rk-r td{font-size:13px}#rka-t tr.rk-r.op td{background:#FFFBEB}
  #rka-t .sm{font-size:11.5px;color:var(--muted);font-weight:400;margin-top:2px}
  #rka-t tr.rk-x>td{padding:0 14px 14px 40px;background:#FFFBEB}
  .rk-in{width:100%;border-collapse:separate;border-spacing:0;font-size:12.5px;background:#fff;border:1px solid var(--line);border-radius:10px;overflow:hidden}
  .rk-in th{background:#F6F8FB;font-weight:700;padding:8px 10px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap;position:static}
  .rk-in td{padding:6px 10px;border-bottom:1px solid var(--line-2);vertical-align:top;background:#fff}
  .rk-in th.n,.rk-in td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .rk-in tr.g td{background:#F8FAFC;font-weight:700}.rk-in tr.i td:first-child{padding-left:22px}
  .rk-in .sp{font-size:11.5px;color:var(--muted);margin-top:1px}.rk-in .sp-ab{width:26px;height:26px;border-radius:7px}.rk-in .sp-ab svg{width:12px;height:12px}
  #rka-t .sp-ab{width:28px;height:28px}
  .rk-f{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}.rk-f label{display:block;font-size:12.5px;font-weight:600;margin-bottom:4px}.rk-f .w{grid-column:1/-1}.rk-f .input{width:100%}
  </style>`;

  EP.views.rka = async function (view) {
    const y = String(EP.state.year);
    if (!D.ok || D.y !== y) { view.innerHTML = '<div class="card" style="padding:24px">Memuat RKA…</div>'; await load(y); }
    if (!D.ok) { view.innerHTML = `<div class="card" style="padding:24px"><b>Data RKA belum dapat dimuat.</b><div class="muted">${esc(D.err)}</div></div>`; return; }
    const ed = EP.canEdit();
    view.innerHTML = `${CSS}<div class="card"><div class="sp-bar"><div class="sp-search">${EP.icon('search')}<input id="rk-q" placeholder="Cari Sub Kegiatan, Bidang, PPTK" value="${esc(V.q)}"></div>
      <span class="muted" id="rk-n" style="font-size:12.5px"></span><div class="grow"></div>
      ${ed ? `<button class="sp-primary" id="rk-add">${EP.icon('plus')} Program</button>` : ''}</div>
      <div class="sp-wrap"><table class="sp-tbl" id="rka-t"><thead><tr><th class="sp-kd">Kode</th><th>Program / Sub Kegiatan / Rekening/Rincian Belanja</th><th class="n">Pagu (Rp)</th><th class="n">Realisasi SPJ (Rp)</th><th class="n">Sisa (Rp)</th><th class="n">%</th><th class="sp-act"></th></tr></thead>
      <tbody id="rk-b"></tbody><tfoot id="rk-f"></tfoot></table></div></div>`;
    const body = view.querySelector('#rk-b');
    let P = [];
    const btn = (a, id, ic, t, cls) => `<button class="sp-ab${cls ? ' ' + cls : ''}" data-a="${a}" data-id="${esc(id)}" title="${t}">${EP.icon(ic)}</button>`;
    const acts = (kind, id) => (ed ? btn('add-' + kind, id, 'plus', kind === 'p' ? 'Tambah sub kegiatan' : kind === 's' ? 'Tambah rekening' : 'Tambah rincian') + btn('ed-' + kind, id, 'edit', 'Edit') + btn('del-' + kind, id, 'trash', 'Hapus', 'del') : '');
    const nums = (p, r) => `<td class="n">${f2(p)}</td><td class="n">${f2(r)}</td><td class="n">${f2(p - r)}</td><td class="n">${pc(r, p)}</td>`;
    const cv = (k) => `<button class="cv${V.open.has(k) ? ' o' : ''}" data-t="${esc(k)}">${EP.icon('chev')}</button>`;

    const inner = (r) => {
      const rows = r._groups.map((g, gi) => `<tr class="g"><td>${esc(g.nama || '-')}${g.ket && g.ket !== '-' ? `<div class="sp" style="font-weight:400">${esc(g.ket)}</div>` : ''}${g.sumber ? `<div class="sp" style="font-weight:400">Sumber Dana: ${esc(g.sumber)}</div>` : ''}</td><td></td><td></td><td></td><td class="n">${f2(g.total)}</td>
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
      let html = '', nS = 0, tp = 0, tr = 0;
      P.forEach((p) => {
        const subs = p.subs.filter(hit); if (!subs.length && qs) return;
        tp += p._pagu; tr += p._rea;
        const po = qs || V.open.has('p' + p.kode);
        html += `<tr class="rk-p"><td class="sp-kd">${cv('p' + p.kode)}${esc(p.kode)}</td><td class="u">${esc(p.nama)}</td>${nums(p._pagu, p._rea)}<td class="sp-act">${acts('p', p.kode)}</td></tr>`;
        if (!po) return;
        subs.forEach((s) => {
          nS++;
          const so = V.open.has('s' + s.id);
          const sub2 = [s.bidang ? 'Bidang: ' + s.bidang : '', s.pptk ? 'PPTK: ' + s.pptk : ''].filter(Boolean).join(' · ');
          html += `<tr class="rk-s"><td class="sp-kd">${cv('s' + s.id)}${esc(s.kode)}</td><td class="u">${esc(s.nama)}${sub2 ? `<div class="sm">${esc(sub2)}</div>` : ''}</td>${nums(s._pagu, s._rea)}<td class="sp-act">${acts('s', s.id)}</td></tr>`;
          if (!so) return;
          s._reks.forEach((r) => {
            const ro = V.open.has('r' + r.id);
            html += `<tr class="rk-r${ro ? ' op' : ''}"><td class="sp-kd">${cv('r' + r.id)}<span class="mono">${esc(r.kode)}</span></td><td class="u">${esc(r.uraian)}</td>${nums(r._pagu, +r.realisasi || 0)}<td class="sp-act">${acts('r', r.id)}</td></tr>`;
            if (ro) html += `<tr class="rk-x"><td colspan="7">${inner(r)}</td></tr>`;
          });
          if (!s._reks.length) html += `<tr><td></td><td colspan="6" class="muted" style="padding-left:56px">Belum ada rekening belanja.</td></tr>`;
        });
      });
      body.innerHTML = html || `<tr><td colspan="7" class="re-empty">${qs ? 'Tidak ada yang cocok.' : `Belum ada RKA tahun ${esc(y)}.`}</td></tr>`;
      view.querySelector('#rk-f').innerHTML = html ? `<tr><td></td><td>Jumlah</td>${nums(tp, tr)}<td></td></tr>` : '';
      view.querySelector('#rk-n').textContent = `${nS || D.subs.length} sub kegiatan`;
    };
    if (V.initY !== y && D.subs.length) { V.initY = y; build().forEach((p) => V.open.add('p' + p.kode)); }
    draw();

    let tq; view.querySelector('#rk-q').addEventListener('input', (e) => { clearTimeout(tq); tq = setTimeout(() => { V.q = e.target.value; draw(); }, 180); });
    const reload = async () => { await load(y); draw(); };
    const run = async (fn, okMsg) => { try { await fn(); if (okMsg) EP.toast(okMsg); await reload(); } catch (e) { EP.toast(e.message, true); } };
    const findRek = (id) => D.reks.find((r) => r.id === +id), findSub = (id) => D.subs.find((s) => s.id === +id), findItem = (id) => D.items.find((i) => i.id === +id);
    const grpOf = (key) => { const [rid, gi] = String(key).split(':'); const r = findRek(rid); return { r, g: r && r._groups[+gi] }; };

    const ask = (title, msg, fn) => EP.modal({ title, body: `<p style="margin:0">${msg}</p>`, foot: `<button class="btn" data-close>Batal</button><button class="btn danger" id="rk-yes">Hapus</button>`,
      onMount: (m) => { m.el.querySelector('#rk-yes').onclick = async () => { m.close(); await run(fn, 'Terhapus'); }; } });
    const form = (title, fields, onSave, extra) => EP.modal({
      title, size: 'lg',
      body: `<div class="rk-f">${fields.map((f) => `<div class="${f.w ? 'w' : ''}"><label>${esc(f.l)}</label>${f.opts ? `<select class="input" data-k="${f.k}">${f.opts.map((o) => `<option value="${esc(o[0])}"${String(o[0]) === String(f.v ?? '') ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`
        : f.ta ? `<textarea class="input" rows="2" data-k="${f.k}">${esc(f.v ?? '')}</textarea>` : `<input class="input" data-k="${f.k}" value="${esc(f.v ?? '')}"${f.list ? ` list="${f.list}"` : ''}${f.ro ? ' readonly' : ''}${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>`}</div>`).join('')}</div>${extra || ''}<div class="err" id="rk-e"></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="rk-ok">Simpan</button>`,
      onMount: (m) => {
        const val = () => { const o = {}; m.el.querySelectorAll('[data-k]').forEach((el) => (o[el.dataset.k] = el.value.trim())); return o; };
        m.el.querySelector('#rk-ok').onclick = async () => { const b = m.el.querySelector('#rk-ok'); b.disabled = true; try { await onSave(val(), m); m.close(); EP.toast('Tersimpan'); await reload(); } catch (e) { m.el.querySelector('#rk-e').textContent = e.message; b.disabled = false; } };
        fields.forEach((f) => f.on && f.on(m));
      }
    });

    /* ---- program / sub kegiatan ---- */
    const master = (lv) => (EP.state.master || []).filter((m) => m.level === lv).sort(byK);
    const subForm = (s, progKode) => {
      const isNew = !s;
      const progs = master('program'), subsM = master('subkegiatan');
      const pk = s ? s.program_kode : progKode || (progs[0] && progs[0].kode) || '';
      const subOpts = (p) => [['', '— pilih sub kegiatan —']].concat(subsM.filter((m) => String(m.kode).startsWith(p + '.') && !D.subs.some((x) => x.kode === m.kode)).map((m) => [m.kode, m.kode + ' ' + (m.nomenklatur || '')]));
      const units = [...new Set((EP.state.pegawai || []).map((g) => g.sub_unit).concat(D.subs.map((x) => x.bidang)).filter(Boolean))];
      const peg = (EP.state.pegawai || []).filter((g) => g.aktif !== false).map((g) => g.nama);
      const extra = `<datalist id="rk-dl-b">${units.map((u) => `<option value="${esc(u)}">`).join('')}</datalist><datalist id="rk-dl-p">${peg.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>`;
      const fl = isNew ? [
        { k: 'program', l: 'Program', w: 1, v: pk, opts: progs.map((m) => [m.kode, m.kode + ' ' + (m.nomenklatur || '')]), on: (m) => { const ps = m.el.querySelector('[data-k=program]'), ss = m.el.querySelector('[data-k=sub]'); ps.onchange = () => { ss.innerHTML = subOpts(ps.value).map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join(''); }; } },
        { k: 'sub', l: 'Sub Kegiatan', w: 1, v: '', opts: subOpts(pk) }
      ] : [{ k: 'kode', l: 'Kode Sub Kegiatan', v: s.kode, ro: 1 }, { k: 'nama', l: 'Nama Sub Kegiatan', w: 1, v: s.nama, ta: 1 }];
      fl.push({ k: 'bidang', l: 'Bidang', v: s ? s.bidang : '', list: 'rk-dl-b' }, { k: 'pptk', l: 'PPTK', v: s ? s.pptk : '', list: 'rk-dl-p' });
      form(isNew ? 'Tambah Sub Kegiatan RKA' : 'Edit Sub Kegiatan', fl, async (v) => {
        if (!isNew) return q(EP.sb.from('ep_rka_sub').update({ nama: v.nama, bidang: v.bidang || null, pptk: v.pptk || null, updated_at: new Date().toISOString() }).eq('id', s.id));
        if (!v.sub) throw new Error('Pilih sub kegiatan.');
        const mp = progs.find((m) => m.kode === v.program), ms = subsM.find((m) => m.kode === v.sub), kk = v.sub.split('.').slice(0, 5).join('.'), mk = master('kegiatan').find((m) => m.kode === kk);
        await q(EP.sb.from('ep_rka_sub').insert({ tahun: +y, kode: v.sub, nama: ms ? ms.nomenklatur : '', program_kode: v.program, program_nama: mp ? mp.nomenklatur : '', kegiatan_kode: kk, kegiatan_nama: mk ? mk.nomenklatur : '', bidang: v.bidang || null, pptk: v.pptk || null, urutan: D.subs.length }));
        V.open.add('p' + v.program);
      }, extra);
    };
    const progEdit = (kode) => {
      const p = P.find((x) => x.kode === kode);
      form('Edit Program', [{ k: 'kode', l: 'Kode Program', v: kode, ro: 1 }, { k: 'nama', l: 'Nama Program', w: 1, v: p ? p.nama : '', ta: 1 }],
        (v) => q(EP.sb.from('ep_rka_sub').update({ program_nama: v.nama }).eq('tahun', +y).eq('program_kode', kode)));
    };

    /* ---- rekening ---- */
    const rekForm = (r, subId) => form(r ? 'Edit Rekening Belanja' : 'Tambah Rekening Belanja', [
      { k: 'kode', l: 'Kode Rekening', v: r ? r.kode : '', ph: '5.1.02.01.001.00024' },
      { k: 'realisasi', l: 'Realisasi SPJ (Rp)', v: r ? Math.round(+r.realisasi || 0).toLocaleString('id-ID') : '0' },
      { k: 'uraian', l: 'Uraian Rekening', w: 1, v: r ? r.uraian : '', ta: 1 }
    ], async (v) => {
      if (!/^5(\.\d+)+$/.test(v.kode)) throw new Error('Kode rekening tidak valid.');
      const row = { kode: v.kode, uraian: v.uraian, realisasi: num(v.realisasi) };
      if (r) await q(EP.sb.from('ep_rka_rek').update(row).eq('id', r.id));
      else { const s = findSub(subId); await q(EP.sb.from('ep_rka_rek').insert(Object.assign(row, { sub_id: s.id, urutan: s._reks.length }))); V.open.add('s' + s.id); }
    });

    /* ---- rincian ---- */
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
        const row = { grp: v.grp, sumber: v.sumber || null, uraian: v.uraian, spek: v.spek || null, koef: v.koef, satuan: v.satuan, harga: num(v.harga), ppn: num(v.ppn), total: Math.round(kVal(v.koef) * num(v.harga) * (1 + num(v.ppn) / 100) * 100) / 100 };
        if (it) await q(EP.sb.from('ep_rka_item').update(row).eq('id', it.id));
        else { await q(EP.sb.from('ep_rka_item').insert(Object.assign(row, { rek_id: rek.id, ket: grp ? grp.ket || null : null, urutan: rek._items.length }))); V.open.add('r' + rek.id); }
      }, `<datalist id="rk-dl-g">${[...new Set(D.items.map((i) => i.grp).filter(Boolean))].map((u) => `<option value="${esc(u)}">`).join('')}</datalist><datalist id="rk-dl-s">${sumbers.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>`);
    };
    const grpForm = (r, g) => form('Edit Kelompok Belanja', [
      { k: 'nama', l: 'Nama Kelompok', w: 1, v: g.nama }, { k: 'ket', l: 'Keterangan', w: 1, v: g.ket }, { k: 'sumber', l: 'Sumber Dana', w: 1, v: g.sumber }
    ], (v) => q(EP.sb.from('ep_rka_item').update({ grp: v.nama, ket: v.ket || null, sumber: v.sumber || null }).in('id', g.items.map((i) => i.id))));

    view.querySelector('#rk-add') && (view.querySelector('#rk-add').onclick = () => subForm(null));
    body.addEventListener('click', (e) => {
      const t = e.target.closest('[data-t]');
      if (t) { const k = t.dataset.t; V.open.has(k) ? V.open.delete(k) : V.open.add(k); draw(); return; }
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, id = b.dataset.id;
      if (a === 'add-p') subForm(null, id);
      else if (a === 'ed-p') progEdit(id);
      else if (a === 'del-p') { const p = P.find((x) => x.kode === id); ask('Hapus Program', `Hapus program <b>${esc(id)}</b> beserta ${p ? p.subs.length : 0} sub kegiatan, rekening, dan rincian belanjanya dari RKA ${esc(y)}?`, () => q(EP.sb.from('ep_rka_sub').delete().eq('tahun', +y).eq('program_kode', id))); }
      else if (a === 'add-s') rekForm(null, id);
      else if (a === 'ed-s') subForm(findSub(id));
      else if (a === 'del-s') { const s = findSub(id); ask('Hapus Sub Kegiatan', `Hapus sub kegiatan <b>${esc(s.kode)}</b> beserta seluruh rekening dan rincian belanjanya?`, () => q(EP.sb.from('ep_rka_sub').delete().eq('id', s.id))); }
      else if (a === 'add-r') itemForm(null, findRek(id));
      else if (a === 'ed-r') rekForm(findRek(id));
      else if (a === 'del-r') { const r = findRek(id); ask('Hapus Rekening', `Hapus rekening <b>${esc(r.kode)}</b> beserta ${r._items.length} rincian belanjanya?`, () => q(EP.sb.from('ep_rka_rek').delete().eq('id', r.id))); }
      else if (a === 'add-g') { const { r, g } = grpOf(id); itemForm(null, r, g); }
      else if (a === 'ed-g') { const { r, g } = grpOf(id); grpForm(r, g); }
      else if (a === 'del-g') { const { g } = grpOf(id); ask('Hapus Kelompok', `Hapus kelompok <b>${esc(g.nama || '-')}</b> beserta ${g.items.length} rincian belanjanya?`, () => q(EP.sb.from('ep_rka_item').delete().in('id', g.items.map((i) => i.id)))); }
      else if (a === 'ed-i') { const it = findItem(id); itemForm(it, findRek(it.rek_id)); }
      else if (a === 'del-i') { const it = findItem(id); ask('Hapus Rincian', `Hapus rincian <b>${esc(it.uraian)}</b>?`, () => q(EP.sb.from('ep_rka_item').delete().eq('id', it.id))); }
    });
  };
})();
