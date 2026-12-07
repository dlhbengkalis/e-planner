/* e-planner — Dashboard, Master Cascading, Uji Keselarasan, Cetak & Ekspor, Pengaturan */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;

  /* ===================== DASHBOARD ===================== */
  EP.views.dashboard = function (view) {
    const y = EP.state.year, years = EP.years();
    const all = EP.flat(), cnt = {};
    EP.LEVELS.forEach((lv) => (cnt[lv] = 0));
    all.forEach((n) => cnt[n.level]++);
    const nInd = all.reduce((s, n) => s + n.inds.length, 0);
    const subs = all.filter((n) => n.level === 'subkegiatan');
    const pagu = (yy) => subs.reduce((s, n) => s + (+(n.pagu && n.pagu[yy]) || 0), 0);
    const total = pagu(y), score = EP.score();
    const sevCount = { kritis: 0, peringatan: 0, saran: 0 };
    EP.issues.forEach((i) => sevCount[i.sev]++);
    const progs = all.filter((n) => n.level === 'program').map((n) => ({ n, v: n.paguTotal[y] || 0 })).sort((a, b) => b.v - a.v);
    const maxP = Math.max(1, ...progs.map((p) => p.v));
    const jenis = { impact: 0, outcome: 0, output: 0, '': 0 };
    all.forEach((n) => n.inds.forEach((i) => (jenis[i.jenis || ''] = (jenis[i.jenis || ''] || 0) + 1)));
    const trend = years.map((yy) => ({ y: yy, v: pagu(yy) })), maxT = Math.max(1, ...trend.map((t) => t.v));
    const scoreCol = score >= 85 ? 'var(--ok)' : score >= 60 ? 'var(--warn)' : 'var(--crit)';

    view.innerHTML = `
      <div class="kpis">
        ${['tujuan', 'sasaran', 'program', 'kegiatan', 'subkegiatan', 'pk', 'rencana_aksi'].map((lv) => `<div class="card kpi"><div class="lbl"><i class="dot" style="background:${EP.LEVEL_COLOR[lv]}"></i>${EP.LEVEL_LABEL[lv]}</div><div class="val mono">${cnt[lv]}</div></div>`).join('')}
        <div class="card kpi"><div class="lbl">Indikator kinerja</div><div class="val mono">${nInd}</div></div>
        <div class="card kpi"><div class="lbl">Pagu ${y}</div><div class="val mono" style="font-size:21px">${EP.rpShort(total)}</div><div class="sub">${subs.length} sub kegiatan</div></div>
      </div>
      <div class="dash-grid">
        <div class="card">
          <div class="card-h"><h3>Pagu per program · ${y}</h3><div class="spacer"></div><a href="#/master" class="btn sm ghost">Master ${EP.icon('open')}</a></div>
          <div class="card-b">
            ${progs.length ? progs.map((p) => `<div class="hbar" title="${esc(p.n.nomenklatur || p.n.kinerja)}"><div class="name"><span class="mono muted">${esc(p.n.kode || '')}</span> ${esc((p.n.nomenklatur || p.n.kinerja).replace(/^Program\s+/i, ''))}</div><div class="track"><div class="fill" style="width:${(p.v / maxP) * 100}%;background:${EP.LEVEL_COLOR.program}"></div></div><div class="mono" style="font-weight:600">${EP.rpShort(p.v)}</div></div>`).join('') : '<p class="muted">Belum ada program.</p>'}
          </div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Skor keselarasan · ${y}</h3><div class="spacer"></div><a href="#/keselarasan" class="btn sm ghost">Detail ${EP.icon('open')}</a></div>
          <div class="card-b">
            <div class="score-ring">
              <svg width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="40" fill="none" stroke="#EEF2F6" stroke-width="10"/><circle cx="48" cy="48" r="40" fill="none" stroke="${scoreCol}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(score / 100) * 251.3} 251.3" transform="rotate(-90 48 48)"/><text x="48" y="54" text-anchor="middle" font-size="22" font-weight="700" fill="#0F172A">${score}%</text></svg>
              <div style="font-size:13px;line-height:1.7">
                <div>Node tanpa catatan kritis/peringatan</div>
                <div><span class="sev kritis">${sevCount.kritis} kritis</span> <span class="sev peringatan">${sevCount.peringatan} peringatan</span> <span class="sev saran">${sevCount.saran} saran</span></div>
              </div>
            </div>
            <div class="sec-title" style="margin-top:16px">Prioritas perbaikan</div>
            <ul class="issue-list">${EP.issues.filter((i) => i.sev !== 'saran').slice(0, 5).map((i) => `<li><span class="sev ${i.sev}">${EP.SEV_LABEL[i.sev]}</span><span><a href="#" data-node="${i.nodeId}">${esc(EP.title(i.node).slice(0, 70))}</a><br><span class="muted">${esc(EP.RULES[i.rule].nama)}</span></span></li>`).join('') || '<li class="muted">Tidak ada catatan kritis/peringatan.</li>'}</ul>
          </div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Pagu sub kegiatan per tahun (${years[0]}–${years[years.length - 1]})</h3></div>
          <div class="card-b"><div class="cols">${trend.map((t) => `<div class="col"><div class="vl mono">${EP.rpShort(t.v).replace('Rp ', '')}</div><div class="bar ${t.y === y ? 'on' : ''}" style="height:${(t.v / maxT) * 120}px"></div><div class="yl">${t.y}</div></div>`).join('')}</div></div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Komposisi indikator</h3></div>
          <div class="card-b">
            <div class="stack">${[['impact', '#0B3D91'], ['outcome', '#006EFF'], ['output', '#7C5CFC'], ['', '#CBD5E1']].map(([k, c]) => jenis[k] ? `<div style="width:${(jenis[k] / Math.max(1, nInd)) * 100}%;background:${c}" title="${k || 'belum ditentukan'}"></div>` : '').join('')}</div>
            <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:12px;font-size:12.5px">
              ${[['impact', '#0B3D91', 'Dampak'], ['outcome', '#006EFF', 'Hasil'], ['output', '#7C5CFC', 'Keluaran'], ['', '#CBD5E1', 'Belum ditentukan']].map(([k, c, l]) => `<span style="display:inline-flex;gap:6px;align-items:center"><i class="dot" style="background:${c}"></i>${l}: <b>${jenis[k] || 0}</b></span>`).join('')}
            </div>
            <p class="muted" style="font-size:12px;margin:12px 0 0">Indikator tujuan/sasaran/program idealnya berupa hasil atau dampak; sub kegiatan berupa keluaran.</p>
          </div>
        </div>
      </div>`;
    view.querySelectorAll('[data-node]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); EP.openDrawer(EP.model.byId.get(+a.dataset.node)); }));
  };

  /* ===================== MASTER CASCADING ===================== */
  const M = { closed: new Set(), q: '', lv: '' };
  EP.views.master = function (view) {
    const y = EP.state.year;
    view.innerHTML = `
      <div class="toolbar">
        <div class="search">${EP.icon('search')}<input class="input" id="m-q" placeholder="Cari kode, uraian, indikator, PJ…" value="${esc(M.q)}"></div>
        <select class="input" id="m-lv"><option value="">Semua level</option>${EP.LEVELS.map((lv) => `<option value="${lv}" ${M.lv === lv ? 'selected' : ''}>${EP.LEVEL_LABEL[lv]}</option>`).join('')}</select>
        <button class="btn sm ghost" id="m-open">${EP.icon('expand')} Buka semua</button>
        <button class="btn sm ghost" id="m-close">${EP.icon('collapse')} Ciutkan ke program</button>
        <div class="spacer"></div>
        ${EP.canEdit() ? `<label class="btn" title="Impor PK & Rencana Aksi dari file RENAKSI (.xlsx)">${EP.icon('upload')} Impor RENAKSI<input type="file" id="m-imp" accept=".xlsx,.xls" hidden></label>` : ''}
        ${EP.canEdit() ? `<button class="btn primary" id="m-add">${EP.icon('plus')} Tambah node puncak</button>` : ''}
      </div>
      <div class="card"><div class="tbl-wrap" style="max-height:calc(100vh - 190px)">
        <table class="tbl" id="m-tbl"><thead><tr>
          <th style="min-width:360px">Uraian cascading</th><th style="min-width:300px">Indikator</th><th>Satuan</th>
          <th class="num">Target ${y}</th><th class="num">Pagu ${y}</th><th style="min-width:150px">Penanggung jawab</th><th></th>
        </tr></thead><tbody></tbody></table>
      </div></div>`;
    const body = EP.$('#m-tbl tbody');
    const draw = () => {
      const q = M.q.trim().toLowerCase(), rows = [];
      const matches = (n) => (!M.lv || n.level === M.lv) && (!q || [n.kode, n.nomenklatur, n.kinerja, n.pj, ...n.inds.map((i) => i.nama)].some((s) => s && String(s).toLowerCase().includes(q)));
      const filtering = !!(q || M.lv);
      const walk = (n) => {
        if (filtering) { if (matches(n)) rows.push(n); n.children.forEach(walk); return; }
        rows.push(n);
        if (!M.closed.has(n.id)) n.children.forEach(walk);
      };
      EP.model.roots.forEach(walk);
      body.innerHTML = rows.map((n) => {
        const iss = (EP.issuesByNode.get(n.id) || []).filter((i) => i.sev !== 'saran');
        const ind = n.inds.length ? n.inds : [null];
        const pad = filtering ? 0 : n.depth * 18;
        const nextLv = EP.LEVELS[EP.LEVELS.indexOf(n.level) + 1];
        return `<tr>
          <td><div class="tree-cell" style="padding-left:${pad}px">
            ${!filtering && n.children.length ? `<button class="caret ${M.closed.has(n.id) ? 'closed' : ''}" data-tog="${n.id}" aria-label="Buka/tutup">${EP.icon('chev')}</button>` : '<span style="width:20px;flex:none"></span>'}
            <div style="min-width:0">
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:3px">${EP.lvBadge(n.level)}${n.kode ? `<span class="tag mono">${esc(n.kode)}</span>` : ''}${iss.length ? `<span class="sev ${iss.some((i) => i.sev === 'kritis') ? 'kritis' : 'peringatan'}" title="${esc(iss.map((i) => EP.RULES[i.rule].nama).join('; '))}">${iss.length} catatan</span>` : ''}</div>
              ${EP.hasNomenklatur(n.level) && n.nomenklatur ? `<div style="font-weight:600">${esc(n.nomenklatur)}</div><div class="muted" style="font-size:12.5px">${esc(n.kinerja)}</div>` : `<div style="font-weight:600">${esc(n.kinerja)}</div>`}
            </div></div></td>
          <td><ul class="ind-list">${ind.map((i) => `<li>${i ? esc(i.nama) : '<span class="muted">–</span>'}</li>`).join('')}</ul></td>
          <td><ul class="ind-list">${ind.map((i) => `<li>${i ? esc(i.satuan || '–') : ''}</li>`).join('')}</ul></td>
          <td class="num"><ul class="ind-list">${ind.map((i) => `<li>${i ? esc((i.targets && i.targets[y]) || '–') : ''}</li>`).join('')}</ul></td>
          <td class="num">${EP.noPagu(n.level) ? '' : `<span style="${n.level === 'subkegiatan' ? 'font-weight:600' : 'color:var(--muted)'}">${EP.rp(n.paguTotal[y])}</span>`}</td>
          <td style="font-size:12.5px">${esc(n.pj || '–')}</td>
          <td><div class="row-actions">
            <button class="icon-btn" data-view="${n.id}" title="Detail">${EP.icon('open')}</button>
            ${EP.canEdit() ? `${nextLv ? `<button class="icon-btn" data-add="${n.id}" title="Tambah ${EP.LEVEL_LABEL[nextLv]}">${EP.icon('plus')}</button>` : ''}
            <button class="icon-btn" data-edit="${n.id}" title="Edit">${EP.icon('edit')}</button>
            <button class="icon-btn danger" data-del="${n.id}" title="Hapus">${EP.icon('trash')}</button>` : ''}
          </div></td></tr>`;
      }).join('') || `<tr><td colspan="7" class="muted" style="text-align:center;padding:30px">Tidak ada data.</td></tr>`;
    };
    draw();
    let t;
    EP.$('#m-q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { M.q = e.target.value; draw(); }, 200); };
    EP.$('#m-lv').onchange = (e) => { M.lv = e.target.value; draw(); };
    EP.$('#m-open').onclick = () => { M.closed.clear(); draw(); };
    EP.$('#m-close').onclick = () => { M.closed.clear(); EP.flat((n) => n.level === 'program').forEach((n) => M.closed.add(n.id)); draw(); };
    const add = EP.$('#m-add'); if (add) add.onclick = () => EP.views.editNode(null, null);
    const imp = EP.$('#m-imp'); if (imp) imp.onchange = (e) => { EP.importRenaksi(e.target.files[0]); e.target.value = ''; };
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const id = +(b.dataset.tog || b.dataset.view || b.dataset.add || b.dataset.edit || b.dataset.del);
      const n = EP.model.byId.get(id);
      if (b.dataset.tog) { M.closed.has(id) ? M.closed.delete(id) : M.closed.add(id); draw(); }
      else if (b.dataset.view) EP.openDrawer(n);
      else if (b.dataset.add) EP.views.editNode(null, n);
      else if (b.dataset.edit) EP.views.editNode(n);
      else if (b.dataset.del) {
        const desc = EP.flat().filter((x) => EP.path(x).includes(n)).length - 1;
        if (!confirm(`Hapus "${EP.title(n)}"${desc ? ` beserta ${desc} turunannya` : ''}? Tindakan ini tidak dapat dibatalkan.`)) return;
        try { await EP.api('node_delete', { id }); EP.toast('Node dihapus'); await EP.refresh(); } catch (err) { EP.toast(err.message, true); }
      }
    });
  };

  /* ---------- Editor node + indikator ---------- */
  EP.views.editNode = function (node, parent, opts) {
    opts = opts || {};
    const years = EP.years(), isNew = !node;
    const L = EP.LEVELS;
    let level = node ? node.level : parent ? L[L.indexOf(parent.level) + 1] : 'visi';
    const parentId = node ? node.parent_id : parent ? parent.id : null;
    let inds = node ? node.inds.map((i) => ({ ...i, targets: { ...i.targets } })) : [];
    const removed = [];

    const parentOpts = (lv) => {
      const li = L.indexOf(lv);
      const cands = EP.flat((n) => L.indexOf(n.level) === li - 1 && (!node || !EP.path(n).includes(node)));
      return `<option value="">— tanpa induk (puncak) —</option>` + cands.map((n) => `<option value="${n.id}" ${n.id === parentId ? 'selected' : ''}>${esc((n.kode ? n.kode + ' ' : '') + EP.title(n).slice(0, 90))}</option>`).join('');
    };
    const indHtml = (i, k) => `
      <div class="ind-edit" data-k="${k}">
        <div class="head"><input class="input" data-f="nama" placeholder="Nama indikator" value="${esc(i.nama || '')}">
          <button class="icon-btn danger" data-rm="${k}" title="Hapus indikator">${EP.icon('trash')}</button></div>
        <div class="grid3">
          <div class="field"><label>Satuan</label><input class="input" data-f="satuan" value="${esc(i.satuan || '')}" placeholder="%, indeks, dokumen…"></div>
          <div class="field"><label>Jenis</label><select class="input" data-f="jenis"><option value="">–</option>${Object.entries(EP.JENIS).map(([k2, v]) => `<option value="${k2}" ${i.jenis === k2 ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label>Baseline</label><input class="input" data-f="baseline" value="${esc(i.baseline || '')}"></div>
        </div>
        <div class="years">${years.map((yy) => `<div class="field"><label>Target ${yy}</label><input class="input mono" data-t="${yy}" value="${esc((i.targets && i.targets[yy]) || '')}"></div>`).join('')}</div>
        <div class="grid2" style="margin-top:10px">
          <div class="field"><label>Formula / cara ukur</label><input class="input" data-f="formula" value="${esc(i.formula || '')}"></div>
          <div class="field"><label>Sumber data</label><input class="input" data-f="sumber_data" value="${esc(i.sumber_data || '')}"></div>
        </div>
      </div>`;

    const body = `
      <div class="grid2">
        <div class="field"><label>Level</label><select class="input" id="f-level">${L.map((lv) => `<option value="${lv}" ${lv === level ? 'selected' : ''}>${EP.LEVEL_LABEL[lv]}</option>`).join('')}</select></div>
        <div class="field"><label>Induk</label><select class="input" id="f-parent">${parentOpts(level)}</select></div>
      </div>
      <div class="grid2" id="f-nomwrap">
        <div class="field"><label>Kode</label><input class="input mono" id="f-kode" value="${esc(node ? node.kode || '' : (parent && parent.kode ? parent.kode + '.' : ''))}" placeholder="mis. 2.11.11.1.01"></div>
        <div class="field"><label>Nomenklatur</label><input class="input" id="f-nom" value="${esc(node ? node.nomenklatur || '' : '')}" placeholder="Sesuai Kepmendagri/SIPD"></div>
      </div>
      <div class="field"><label>Pernyataan kinerja / uraian (visi, misi, tujuan, sasaran)</label><textarea class="input" id="f-kinerja" rows="2" placeholder="mis. Meningkatnya penanganan sampah rumah tangga">${esc(node ? node.kinerja : '')}</textarea><span class="hint">Rumuskan sebagai kondisi/hasil yang ingin dicapai.</span></div>
      <div class="grid2">
        <div class="field"><label>Penanggung jawab (jabatan)</label><input class="input" id="f-pj" value="${esc(node ? node.pj || '' : '')}"></div>
        <div class="field"><label>Urutan tampil</label><input class="input mono" id="f-urut" type="number" value="${node ? node.urutan : (parent ? parent.children.length + 1 : EP.model.roots.length + 1)}"></div>
      </div>
      <div id="f-paguwrap"><div class="sec-title">Pagu sub kegiatan (Rp)</div>
        <div class="years" style="margin-bottom:14px">${years.map((yy) => `<div class="field"><label>${yy}</label><input class="input mono" data-p="${yy}" inputmode="numeric" value="${node && node.pagu && node.pagu[yy] ? Math.round(node.pagu[yy]).toLocaleString('id-ID') : ''}"></div>`).join('')}</div>
      </div>
      <div class="field"><label>Catatan</label><textarea class="input" id="f-cat" rows="2">${esc(node ? node.catatan || '' : '')}</textarea></div>
      <div class="sec-title" style="margin-top:8px">Indikator kinerja <span class="muted" style="font-weight:400">(target per tahun periode ${years[0]}–${years[years.length - 1]})</span></div>
      <div id="f-inds"></div>
      <button class="btn sm" id="f-addind">${EP.icon('plus')} Tambah indikator</button>
      <div class="err" id="f-err" style="margin-top:12px"></div>`;

    const cfg = {
      title: isNew ? 'Tambah node cascading' : 'Edit ' + EP.LEVEL_LABEL[level],
      body,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="f-save">Simpan</button>`,
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        const sync = () => {
          const lv = $('#f-level').value;
          $('#f-nomwrap').style.display = EP.hasNomenklatur(lv) ? '' : 'none';
          $('#f-paguwrap').style.display = lv === 'subkegiatan' ? '' : 'none';
        };
        const readInds = () => {
          m.el.querySelectorAll('.ind-edit').forEach((el) => {
            const i = inds[+el.dataset.k];
            el.querySelectorAll('[data-f]').forEach((f) => (i[f.dataset.f] = f.value));
            el.querySelectorAll('[data-t]').forEach((f) => (i.targets[f.dataset.t] = f.value));
          });
        };
        const drawInds = () => {
          $('#f-inds').innerHTML = inds.map(indHtml).join('') || '<p class="muted" style="margin:0 0 10px">Belum ada indikator.</p>';
        };
        drawInds(); sync();
        $('#f-level').onchange = () => { $('#f-parent').innerHTML = parentOpts($('#f-level').value); sync(); };
        $('#f-addind').onclick = () => { readInds(); inds.push({ nama: '', satuan: '', jenis: '', baseline: '', targets: {}, urutan: inds.length + 1 }); drawInds(); };
        $('#f-inds').addEventListener('click', (e) => {
          const b = e.target.closest('[data-rm]'); if (!b) return;
          readInds(); const [x] = inds.splice(+b.dataset.rm, 1); if (x && x.id) removed.push(x.id); drawInds();
        });
        m.el.querySelectorAll('[data-p]').forEach((inp) => inp.addEventListener('blur', () => { const v = EP.parseNum(inp.value); inp.value = v ? Math.round(v).toLocaleString('id-ID') : ''; }));

        $('#f-save').onclick = async () => {
          readInds();
          const err = $('#f-err'); err.textContent = '';
          const lv = $('#f-level').value;
          const pagu = {};
          if (lv === 'subkegiatan') m.el.querySelectorAll('[data-p]').forEach((inp) => (pagu[inp.dataset.p] = EP.parseNum(inp.value)));
          const payload = {
            id: node ? node.id : undefined, level: lv, parent_id: $('#f-parent').value || null,
            kode: EP.hasNomenklatur(lv) ? $('#f-kode').value : '', nomenklatur: EP.hasNomenklatur(lv) ? $('#f-nom').value : '',
            kinerja: $('#f-kinerja').value, pj: $('#f-pj').value, urutan: +$('#f-urut').value || 0, catatan: $('#f-cat').value, pagu
          };
          if (!payload.kinerja.trim()) { err.textContent = 'Pernyataan kinerja wajib diisi.'; return; }
          if (inds.some((i) => !String(i.nama || '').trim())) { err.textContent = 'Nama indikator tidak boleh kosong (hapus baris yang tidak dipakai).'; return; }
          const btn = $('#f-save'); btn.disabled = true; btn.textContent = 'Menyimpan…';
          try {
            const r = await EP.api('node_save', payload);
            for (const id of removed) await EP.api('ind_delete', { id });
            for (let k = 0; k < inds.length; k++) await EP.api('ind_save', { ...inds[k], node_id: r.id, urutan: k + 1 });
            m.close(); EP.toast('Tersimpan'); if (opts.onSaved) opts.onSaved(r.id); await EP.refresh();
          } catch (e) { err.textContent = e.message; btn.disabled = false; btn.textContent = 'Simpan'; }
        };
      }
    };
    if (!opts.target) return EP.modal(cfg);
    // Mode isian langsung (panel Detail)
    const t = opts.target;
    t.innerHTML = `<div class="isi-form">${cfg.body}</div><div class="isi-foot">${opts.canEdit === false ? '' : `<button class="btn" data-close>${isNew ? 'Batal' : 'Kembalikan'}</button><button class="btn primary" id="f-save">Simpan</button>`}</div>`;
    const m = { el: t, close: () => { } };
    t.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => opts.onCancel && opts.onCancel()));
    cfg.onMount(m);
    if (opts.canEdit === false) t.querySelectorAll('input,select,textarea,button').forEach((x) => { x.disabled = true; });
    return m;
  };

  /* ===================== PENGISIAN CASCADING (pohon + detail) ===================== */
  const IS = { sel: null, add: null, q: '', open: new Set(), init: false };
  EP.views.isian = function (view) {
    const L = EP.LEVELS, canEdit = EP.canEdit();
    if (!IS.init) { IS.init = true; EP.flat((n) => L.indexOf(n.level) < L.indexOf('program')).forEach((n) => IS.open.add(n.id)); }
    if (IS.sel && !EP.model.byId.get(IS.sel)) IS.sel = null;
    if (!IS.sel && !IS.add && EP.model.roots[0]) IS.sel = EP.model.roots[0].id;
    view.innerHTML = `
      <div class="isian">
        <div class="card isi-tree">
          <div class="card-h"><h3>Pohon Kinerja</h3><div class="spacer"></div>
            <button class="icon-btn" id="is-open" title="Buka semua">${EP.icon('expand')}</button>
            <button class="icon-btn" id="is-close" title="Tutup semua">${EP.icon('collapse')}</button>
            ${canEdit ? `<button class="icon-btn" id="is-root" title="Tambah node puncak">${EP.icon('plus')}</button>` : ''}</div>
          <div class="isi-search"><div class="search">${EP.icon('search')}<input class="input" id="is-q" placeholder="Cari kode / uraian…" value="${esc(IS.q)}"></div></div>
          <div class="isi-list" id="is-list"></div>
        </div>
        <div class="card isi-detail">
          <div class="card-h" id="is-dh"></div>
          <div class="card-b" id="is-db"></div>
        </div>
      </div>`;
    const list = EP.$('#is-list');
    const drawTree = () => {
      const q = IS.q.trim().toLowerCase();
      const hit = (n) => !q || [n.kode, n.nomenklatur, n.kinerja, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q));
      const keep = new Set();
      if (q) EP.flat(hit).forEach((n) => EP.path(n).forEach((p) => keep.add(p.id)));
      const rows = [];
      const walk = (n, d) => {
        if (q && !keep.has(n.id)) return;
        const open = q ? true : IS.open.has(n.id);
        const iss = (EP.issuesByNode.get(n.id) || []).filter((i) => i.sev !== 'saran').length;
        rows.push(`<div class="isi-row ${IS.sel === n.id ? 'on' : ''}" data-id="${n.id}" style="padding-left:${8 + d * 16}px">
          ${n.children.length ? `<button class="caret ${open ? '' : 'closed'}" data-tog="${n.id}" aria-label="Buka/tutup">${EP.icon('chev')}</button>` : '<span class="caret-sp"></span>'}
          <span class="dot" style="background:${EP.LEVEL_COLOR[n.level]}" title="${EP.LEVEL_LABEL[n.level]}"></span>
          <span class="isi-t">${n.kode ? `<b class="mono">${esc(n.kode)}</b> ` : ''}${esc(EP.title(n))}</span>
          ${iss ? `<span class="isi-iss" title="${iss} catatan keselarasan">${iss}</span>` : ''}
          ${n.children.length ? `<span class="isi-n">${n.children.length}</span>` : ''}
        </div>`);
        if (open) n.children.forEach((c) => walk(c, d + 1));
      };
      EP.model.roots.forEach((r) => walk(r, 0));
      list.innerHTML = rows.join('') || '<p class="muted" style="padding:16px">Belum ada data. Klik + untuk menambah Visi.</p>';
    };
    const select = (id) => { IS.sel = id; IS.add = null; drawTree(); drawDetail(); };
    const drawDetail = () => {
      const dh = EP.$('#is-dh'), db = EP.$('#is-db');
      if (IS.add) {
        const par = IS.add.parent ? EP.model.byId.get(IS.add.parent) : null;
        const lv = par ? L[L.indexOf(par.level) + 1] : 'visi';
        dh.innerHTML = `<h3>Tambah ${EP.LEVEL_LABEL[lv]}</h3>`;
        db.innerHTML = `${par ? `<div class="crumbs">di bawah: ${EP.path(par).map((p) => esc(EP.title(p).slice(0, 60))).join(' › ')}</div>` : ''}<div id="is-form"></div>`;
        EP.views.editNode(null, par, { target: EP.$('#is-form'), onCancel: () => { IS.add = null; drawDetail(); }, onSaved: (id) => { IS.add = null; IS.sel = id; if (par) IS.open.add(par.id); } });
        return;
      }
      const n = IS.sel && EP.model.byId.get(IS.sel);
      if (!n) { dh.innerHTML = '<h3>Detail</h3>'; db.innerHTML = '<p class="muted">Pilih node di pohon kinerja.</p>'; return; }
      const next = L[L.indexOf(n.level) + 1];
      dh.innerHTML = `${EP.lvBadge(n.level)}<h3 style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${n.kode ? esc(n.kode) + ' · ' : ''}Detail</h3><div class="spacer"></div>
        <button class="btn sm" id="is-view" title="Lihat ringkasan">${EP.icon('open')} Ringkasan</button>
        ${canEdit && next ? `<button class="btn sm primary" id="is-add">${EP.icon('plus')} Tambah ${EP.LEVEL_LABEL[next]}</button>` : ''}
        ${canEdit ? `<button class="btn sm danger" id="is-del">${EP.icon('trash')} Hapus</button>` : ''}`;
      const iss = EP.issuesByNode.get(n.id) || [];
      db.innerHTML = `
        <div class="crumbs">${EP.path(n).map((p) => p === n ? `<b>${esc(EP.title(p).slice(0, 70))}</b>` : `<a href="#" data-go="${p.id}">${esc(EP.title(p).slice(0, 50))}</a>`).join(' › ')}</div>
        ${iss.length ? `<ul class="issue-list" style="margin-bottom:14px">${iss.map((i) => `<li><span class="sev ${i.sev}">${i.sev}</span><span>${esc(EP.RULES[i.rule].nama)}${i.detail ? ' — ' + esc(i.detail) : ''}</span></li>`).join('')}</ul>` : ''}
        <div id="is-form"></div>
        ${n.children.length ? `<div class="sec-title" style="margin-top:18px">Turunan (${n.children.length} ${EP.LEVEL_LABEL[n.children[0].level]})</div>
          <div class="isi-kids">${n.children.map((c) => `<a href="#" data-go="${c.id}"><span class="dot" style="background:${EP.LEVEL_COLOR[c.level]}"></span><span>${c.kode ? `<b class="mono">${esc(c.kode)}</b> ` : ''}${esc(EP.title(c))}</span><span class="muted">${c.inds.length} indikator</span></a>`).join('')}</div>` : ''}`;
      EP.views.editNode(n, null, { target: EP.$('#is-form'), canEdit, onCancel: () => drawDetail() });
      EP.$('#is-view').onclick = () => EP.openDrawer(n);
      const a = EP.$('#is-add'); if (a) a.onclick = () => { IS.add = { parent: n.id }; drawDetail(); };
      const dl = EP.$('#is-del'); if (dl) dl.onclick = async () => {
        const desc = EP.flat().filter((x) => EP.path(x).includes(n)).length - 1;
        if (!confirm(`Hapus "${EP.title(n)}"${desc ? ` beserta ${desc} turunannya` : ''}? Tindakan ini tidak dapat dibatalkan.`)) return;
        try { await EP.api('node_delete', { id: n.id }); IS.sel = n.parent ? n.parent.id : null; EP.toast('Node dihapus'); await EP.refresh(); } catch (err) { EP.toast(err.message, true); }
      };
    };
    drawTree(); drawDetail();
    const on = list.querySelector('.isi-row.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    list.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tog]');
      if (t) { const id = +t.dataset.tog; IS.open.has(id) ? IS.open.delete(id) : IS.open.add(id); drawTree(); return; }
      const r = e.target.closest('.isi-row'); if (r) select(+r.dataset.id);
    });
    EP.$('#is-db').addEventListener('click', (e) => {
      const g = e.target.closest('[data-go]'); if (!g) return;
      e.preventDefault(); const n = EP.model.byId.get(+g.dataset.go);
      EP.path(n).slice(0, -1).forEach((p) => IS.open.add(p.id)); select(n.id);
      const on2 = list.querySelector('.isi-row.on'); if (on2) on2.scrollIntoView({ block: 'nearest' });
    });
    let tm; EP.$('#is-q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { IS.q = e.target.value; drawTree(); }, 200); };
    EP.$('#is-open').onclick = () => { EP.flat().forEach((n) => IS.open.add(n.id)); drawTree(); };
    EP.$('#is-close').onclick = () => { IS.open.clear(); drawTree(); };
    const rt = EP.$('#is-root'); if (rt) rt.onclick = () => { IS.add = { parent: null }; drawDetail(); };
  };

  /* ===================== UJI KESELARASAN ===================== */
  const K = { sev: '', rule: '' };
  EP.views.keselarasan = function (view) {
    const y = EP.state.year, list = EP.issues.filter((i) => (!K.sev || i.sev === K.sev) && (!K.rule || i.rule === K.rule));
    const per = {};
    EP.issues.forEach((i) => (per[i.rule] = (per[i.rule] || 0) + 1));
    const sc = { kritis: 0, peringatan: 0, saran: 0 };
    EP.issues.forEach((i) => sc[i.sev]++);
    view.innerHTML = `
      <div class="kpis">
        <div class="card kpi"><div class="lbl">Skor keselarasan ${y}</div><div class="val mono">${EP.score()}%</div><div class="sub">node tanpa catatan kritis/peringatan</div></div>
        ${['kritis', 'peringatan', 'saran'].map((s) => `<div class="card kpi" style="cursor:pointer" data-sev="${s}"><div class="lbl"><span class="sev ${s}">${EP.SEV_LABEL[s]}</span></div><div class="val mono">${sc[s]}</div></div>`).join('')}
      </div>
      <div class="banner" style="background:#EEF5FF;border-color:#CFE0FF;color:#173B6C">
        <div>Pengujian otomatis ini <b>bersifat indikatif</b> (logika cascading, kelengkapan indikator/target/pagu, rumusan). Kesimpulan akhir tetap perlu divalidasi melalui reviu formal (Bappeda/Inspektorat) dan regulasi terkini — antara lain ketentuan perencanaan & evaluasi pembangunan daerah (Permendagri), penjenjangan kinerja dan evaluasi AKIP (PermenPANRB), serta kodefikasi nomenklatur (Kepmendagri). <b>Verifikasi versi regulasi yang berlaku.</b></div>
      </div>
      <div class="toolbar">
        <select class="input" id="k-sev"><option value="">Semua tingkat</option>${['kritis', 'peringatan', 'saran'].map((s) => `<option value="${s}" ${K.sev === s ? 'selected' : ''}>${EP.SEV_LABEL[s]}</option>`).join('')}</select>
        <select class="input" id="k-rule"><option value="">Semua aturan</option>${Object.entries(EP.RULES).map(([k, r]) => `<option value="${k}" ${K.rule === k ? 'selected' : ''}>${k} · ${r.nama} (${per[k] || 0})</option>`).join('')}</select>
        <div class="spacer"></div>
        <button class="btn sm" id="k-xls">${EP.icon('download')} Ekspor Excel</button>
      </div>
      <div class="card"><div class="tbl-wrap" style="max-height:calc(100vh - 330px)"><table class="tbl"><thead><tr><th>Tingkat</th><th>Node</th><th>Temuan</th><th style="min-width:280px">Rekomendasi</th><th></th></tr></thead><tbody>
        ${list.map((i) => `<tr>
          <td><span class="sev ${i.sev}">${EP.SEV_LABEL[i.sev]}</span></td>
          <td>${EP.lvBadge(i.node.level)} ${i.node.kode ? `<span class="tag mono">${esc(i.node.kode)}</span>` : ''}<div style="margin-top:4px;font-weight:600">${esc(EP.title(i.node))}</div></td>
          <td><b>${i.rule}</b> · ${esc(EP.RULES[i.rule].nama)}${i.detail ? `<div class="muted" style="font-size:12.5px">${esc(i.detail)}</div>` : ''}</td>
          <td style="font-size:12.5px">${esc(EP.RULES[i.rule].saran)}</td>
          <td><div class="row-actions"><button class="icon-btn" data-view="${i.nodeId}" title="Detail">${EP.icon('open')}</button>${EP.canEdit() ? `<button class="icon-btn" data-edit="${i.nodeId}" title="Perbaiki">${EP.icon('edit')}</button>` : ''}</div></td></tr>`).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:30px">Tidak ada temuan untuk filter ini. 🎉</td></tr>'}
      </tbody></table></div></div>`;
    EP.$('#k-sev').onchange = (e) => { K.sev = e.target.value; EP.views.keselarasan(view); };
    EP.$('#k-rule').onchange = (e) => { K.rule = e.target.value; EP.views.keselarasan(view); };
    view.querySelectorAll('[data-sev]').forEach((c) => (c.onclick = () => { K.sev = K.sev === c.dataset.sev ? '' : c.dataset.sev; EP.views.keselarasan(view); }));
    view.querySelector('tbody').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const n = EP.model.byId.get(+(b.dataset.view || b.dataset.edit));
      b.dataset.view ? EP.openDrawer(n) : EP.views.editNode(n);
    });
    EP.$('#k-xls').onclick = () => {
      const rows = list.map((i) => ({ Tingkat: EP.SEV_LABEL[i.sev], Aturan: i.rule, Temuan: EP.RULES[i.rule].nama, Detail: i.detail, Level: EP.LEVEL_LABEL[i.node.level], Kode: i.node.kode || '', Uraian: EP.title(i.node), Rekomendasi: EP.RULES[i.rule].saran }));
      xlsxOut([{ name: 'Uji Keselarasan ' + y, rows, widths: [12, 8, 40, 40, 14, 18, 60, 70] }], `uji-keselarasan_${y}_${EP.stamp()}.xlsx`);
    };
  };

  /* ===================== CETAK & EKSPOR ===================== */
  function matrixRows() {
    const years = EP.years(), rows = [];
    EP.flat().forEach((n) => {
      const base = {
        Level: EP.LEVEL_LABEL[n.level], Kode: n.kode || '', Nomenklatur: n.nomenklatur || '', 'Pernyataan Kinerja': n.kinerja,
        'Penanggung Jawab': n.pj || ''
      };
      const paguCols = {};
      years.forEach((y) => (paguCols['Pagu ' + y] = EP.noPagu(n.level) ? '' : Math.round(n.paguTotal[y] || 0)));
      (n.inds.length ? n.inds : [null]).forEach((i, k) => {
        const r = Object.assign({}, k === 0 ? base : { Level: '', Kode: '', Nomenklatur: '', 'Pernyataan Kinerja': '', 'Penanggung Jawab': '' });
        r.Indikator = i ? i.nama : ''; r.Jenis = i && i.jenis ? EP.JENIS[i.jenis] : ''; r.Satuan = i ? i.satuan || '' : ''; r.Baseline = i ? i.baseline || '' : '';
        years.forEach((y) => (r['Target ' + y] = i ? (i.targets && i.targets[y]) || '' : ''));
        Object.assign(r, k === 0 ? paguCols : Object.fromEntries(years.map((y) => ['Pagu ' + y, ''])));
        rows.push(r);
      });
    });
    return rows;
  }
  function xlsxOut(sheets, filename) {
    if (!window.XLSX) { EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true); return; }
    const wb = XLSX.utils.book_new();
    sheets.forEach((s) => {
      const ws = XLSX.utils.json_to_sheet(s.rows.length ? s.rows : [{ Info: 'Tidak ada data' }]);
      if (s.widths) ws['!cols'] = s.widths.map((w) => ({ wch: w }));
      if (s.rows.length) ws['!autofilter'] = { ref: ws['!ref'] };
      XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
    });
    XLSX.writeFile(wb, filename);
  }
  EP.xlsxOut = xlsxOut;

  EP.views.ekspor = function (view) {
    const y = EP.state.year, years = EP.years();
    const item = (id, ic, t, d) => `<div class="card" style="padding:18px;display:flex;gap:14px;align-items:flex-start"><div class="avatar" style="border-radius:12px;width:42px;height:42px">${EP.icon(ic)}</div><div style="flex:1"><h3 style="font-size:15px;margin-bottom:4px">${t}</h3><p class="muted" style="margin:0 0 12px;font-size:13px;line-height:1.5">${d}</p><button class="btn sm primary" id="${id}">${EP.icon('download')} Unduh / cetak</button></div></div>`;
    view.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
        ${item('x-matrix', 'table', 'Matriks cascading (Excel)', `Satu baris per indikator: level, kode, nomenklatur, pernyataan kinerja, jenis, satuan, baseline, target ${years[0]}–${years[years.length - 1]}, pagu per tahun, dan PJ.`)}
        ${item('x-pk', 'file', `Bahan Perjanjian Kinerja ${y} (Excel)`, `Sasaran, program, kegiatan, dan sub kegiatan dengan indikator & target tahun ${y} serta pagu — bahan penyusunan PK/Renja.`)}
        ${item('x-renaksi', 'table', `Rencana Aksi & PK ${y} (Excel)`, 'Format seperti file RENAKSI: sub kegiatan, pernyataan/indikator/target PK, nomor & uraian rencana aksi, indikator, target, DSSD.')}
        ${item('x-print', 'print', `Cetak matriks cascading ${y}`, 'Tabel siap cetak (A3 landscape) — gunakan “Simpan sebagai PDF” di dialog cetak browser.')}
        ${item('x-png', 'image', 'Gambar pohon kinerja (PNG)', 'Pohon sesuai tampilan terakhir di menu Pohon Kinerja (cabang terbuka/tertutup, indikator, pagu).')}
        ${item('x-svg', 'tree', 'Pohon kinerja vektor (SVG)', 'Tajam di semua ukuran; dapat dibuka di browser, Inkscape, atau disisipkan ke dokumen.')}
        ${EP.can('admin') ? item('x-json', 'download', 'Cadangan data (JSON)', 'Seluruh node dan indikator untuk arsip atau dipulihkan lewat Pengaturan → Impor.') : ''}
      </div>`;
    EP.$('#x-matrix').onclick = () => {
      xlsxOut([{ name: 'Matriks Cascading', rows: matrixRows(), widths: [14, 20, 45, 55, 30, 50, 16, 12, 10, ...years.map(() => 10), ...years.map(() => 16)] }], `matriks-cascading_${EP.stamp()}.xlsx`);
    };
    EP.$('#x-pk').onclick = () => {
      const rows = [];
      EP.flat((n) => ['sasaran', 'program', 'kegiatan', 'subkegiatan'].includes(n.level)).forEach((n) => {
        (n.inds.length ? n.inds : [null]).forEach((i, k) => rows.push({
          Level: k ? '' : EP.LEVEL_LABEL[n.level], Kode: k ? '' : n.kode || '', Uraian: k ? '' : EP.title(n), 'Pernyataan Kinerja': k ? '' : n.kinerja,
          Indikator: i ? i.nama : '', Satuan: i ? i.satuan || '' : '', ['Target ' + y]: i ? (i.targets && i.targets[y]) || '' : '',
          ['Pagu ' + y]: k || n.level === 'sasaran' ? '' : Math.round(n.paguTotal[y] || 0), 'Penanggung Jawab': k ? '' : n.pj || ''
        }));
      });
      xlsxOut([{ name: 'Bahan PK ' + y, rows, widths: [14, 20, 55, 50, 50, 12, 12, 18, 30] }], `bahan-pk_${y}_${EP.stamp()}.xlsx`);
    };
    EP.$('#x-renaksi').onclick = () => {
      const rows = []; let no = 0;
      EP.flat((n) => n.level === 'subkegiatan').forEach((s) => {
        no++;
        const pks = s.children.filter((c) => c.level === 'pk');
        const base = { No: no, 'Sub Kegiatan': EP.title(s), 'Indikator Sub Kegiatan': s.inds.map((i) => i.nama).join('; '), 'Kinerja Sub Kegiatan': s.nomenklatur && EP.normName(s.kinerja) !== EP.normName(s.nomenklatur) ? s.kinerja : '' };
        const blank = { No: '', 'Sub Kegiatan': '', 'Indikator Sub Kegiatan': '', 'Kinerja Sub Kegiatan': '' };
        let first = true;
        if (!pks.length) rows.push(Object.assign({}, base, { 'Pernyataan PK': '', 'Indikator PK': '', 'Target PK': '', 'No. RA': '', 'Rencana Aksi': '', 'Indikator Rencana Aksi': '', Target: '', DSSD: '' }));
        pks.forEach((pk) => {
          const pi = pk.inds[0];
          const ras = pk.children.filter((c) => c.level === 'rencana_aksi');
          (ras.length ? ras : [null]).forEach((ra, k) => {
            const ri = ra && ra.inds[0];
            rows.push(Object.assign({}, first ? base : blank, {
              'Pernyataan PK': k ? '' : pk.kinerja, 'Indikator PK': k ? '' : (pi ? pi.nama : ''), 'Target PK': k ? '' : (pi ? (pi.targets && pi.targets[y]) || '' : ''),
              'No. RA': ra ? ra.urutan : '', 'Rencana Aksi': ra ? ra.kinerja : '', 'Indikator Rencana Aksi': ri ? ri.nama : '', Target: ri ? (ri.targets && ri.targets[y]) || '' : '',
              DSSD: ra && ra.catatan ? ra.catatan.replace(/^DSSD:\s*/, '') : ''
            }));
            first = false;
          });
        });
      });
      xlsxOut([{ name: 'RENAKSI ' + y, rows, widths: [5, 40, 40, 30, 45, 45, 10, 7, 55, 45, 14, 14] }], `renaksi-pk_${y}_${EP.stamp()}.xlsx`);
    };
    EP.$('#x-print').onclick = () => {
      const s = EP.state.settings, pa = EP.$('#print-area');
      pa.innerHTML = `<h2>Matriks Cascading Kinerja — ${esc(s.nama_instansi)}</h2><div class="meta">${esc(s.dokumen || '')} · Tahun ${y} · dicetak ${new Date().toLocaleString('id-ID')}</div>
        <table><thead><tr><th>Level</th><th>Kode</th><th>Uraian / Pernyataan Kinerja</th><th>Indikator</th><th>Satuan</th><th>Target ${y}</th><th>Pagu ${y} (Rp)</th><th>Penanggung Jawab</th></tr></thead><tbody>
        ${EP.flat().map((n) => { const ii = n.inds.length ? n.inds : [null]; return ii.map((i, k) => `<tr>${k === 0 ? `<td rowspan="${ii.length}">${EP.LEVEL_LABEL[n.level]}</td><td rowspan="${ii.length}">${esc(n.kode || '')}</td><td rowspan="${ii.length}" style="padding-left:${6 + n.depth * 8}px"><b>${esc(EP.title(n))}</b>${EP.hasNomenklatur(n.level) && n.nomenklatur ? `<br><i>${esc(n.kinerja)}</i>` : ''}</td>` : ''}<td>${i ? esc(i.nama) : '–'}</td><td>${i ? esc(i.satuan || '') : ''}</td><td style="text-align:right">${i ? esc((i.targets && i.targets[y]) || '–') : ''}</td>${k === 0 ? `<td rowspan="${ii.length}" style="text-align:right">${EP.noPagu(n.level) ? '' : Math.round(n.paguTotal[y] || 0).toLocaleString('id-ID')}</td><td rowspan="${ii.length}">${esc(n.pj || '')}</td>` : ''}</tr>`).join(''); }).join('')}
        </tbody></table>`;
      setTimeout(() => { window.print(); setTimeout(() => (pa.innerHTML = ''), 1000); }, 50);
    };
    const needTree = (fn) => async () => {
      if (!EP.tree.layer) { EP.toast('Buka menu Pohon Kinerja sekali dulu, lalu ekspor dari sini atau dari toolbar pohon.'); location.hash = '#/pohon'; return; }
      fn();
    };
    EP.$('#x-png').onclick = needTree(EP.tree.exportPNG);
    EP.$('#x-svg').onclick = needTree(EP.tree.exportSVG);
    const xj = EP.$('#x-json');
    if (xj) xj.onclick = () => {
      const clean = EP.state.nodes.map(({ children, inds, parent, depth, paguTotal, ...r }) => r);
      EP.download(`eplanner-cadangan_${EP.stamp()}.json`, JSON.stringify({ app: 'e-planner', versi: 1, dibuat: new Date().toISOString(), settings: EP.state.settings, nodes: clean, indikator: EP.state.ind }, null, 1), 'application/json');
    };
  };

  /* ===================== PENGATURAN ===================== */
  EP.views.pengaturan = async function (view) {
    const s = EP.state.settings;
    view.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:16px;align-items:start">
        <div class="card"><div class="card-h"><h3>Identitas &amp; periode</h3></div><div class="card-b">
          <div class="field"><label>Nama perangkat daerah</label><input class="input" id="s-inst" value="${esc(s.nama_instansi)}"></div>
          <div class="field"><label>Pemerintah daerah</label><input class="input" id="s-pemda" value="${esc(s.nama_pemda)}"></div>
          <div class="field"><label>Dokumen acuan</label><input class="input" id="s-dok" value="${esc(s.dokumen)}"><span class="hint">Tercetak pada judul ekspor, mis. “Renstra DLH 2025–2029”.</span></div>
          <div class="grid3">
            <div class="field"><label>Periode awal</label><input class="input mono" id="s-pa" type="number" value="${esc(s.periode_awal)}"></div>
            <div class="field"><label>Periode akhir</label><input class="input mono" id="s-pz" type="number" value="${esc(s.periode_akhir)}"></div>
            <div class="field"><label>Tahun aktif</label><input class="input mono" id="s-ta" type="number" value="${esc(s.tahun_aktif)}"></div>
          </div>
          <div class="err" id="s-err"></div>
          <button class="btn primary" id="s-save">Simpan pengaturan</button>
        </div></div>

        <div class="card"><div class="card-h"><h3>Data</h3></div><div class="card-b">
          <p class="muted" style="margin-top:0;font-size:13px;line-height:1.55">Status: <b>${s.data_contoh === '1' ? 'masih DATA CONTOH' : 'data instansi'}</b>. Unduh cadangan JSON di menu Cetak &amp; Ekspor sebelum mengosongkan atau mengimpor.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn danger" id="d-empty">${EP.icon('trash')} Kosongkan semua data</button>
            <button class="btn" id="d-seed">Muat ulang data contoh</button>
            <label class="btn">${EP.icon('upload')} Impor cadangan JSON<input type="file" id="d-imp" accept=".json,application/json" hidden></label>
          </div>
        </div></div>

        <div class="card" style="grid-column:1/-1"><div class="card-h"><h3>Pengguna</h3><div class="spacer"></div><span class="muted" style="font-size:12.5px">Pengguna mendaftar sendiri lewat halaman masuk → admin mengaktifkan &amp; memberi peran di sini.</span></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Email</th><th>Nama</th><th>Jabatan</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th></th></tr></thead><tbody id="u-body"><tr><td colspan="7" class="muted">Memuat…</td></tr></tbody></table></div>
        </div>

        <div class="card" style="grid-column:1/-1"><div class="card-h"><h3>Log aktivitas (200 terakhir)</h3></div>
          <div class="tbl-wrap" style="max-height:340px"><table class="tbl"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Detail</th></tr></thead><tbody id="l-body"></tbody></table></div>
        </div>
      </div>`;

    EP.$('#s-save').onclick = async () => {
      const err = EP.$('#s-err'); err.textContent = '';
      try {
        const r = await EP.api('settings_save', { nama_instansi: EP.$('#s-inst').value, nama_pemda: EP.$('#s-pemda').value, dokumen: EP.$('#s-dok').value, periode_awal: EP.$('#s-pa').value, periode_akhir: EP.$('#s-pz').value, tahun_aktif: EP.$('#s-ta').value });
        EP.state.settings = r.settings; EP.state.year = String(r.settings.tahun_aktif);
        EP.toast('Pengaturan disimpan'); await EP.refresh();
      } catch (e) { err.textContent = e.message; }
    };
    const reset = async (mode, msg) => {
      if (!confirm(msg)) return;
      try { await EP.api('data_reset', { mode }); EP.tree.st.initDone = false; EP.toast('Selesai'); await EP.refresh(); } catch (e) { EP.toast(e.message, true); }
    };
    EP.$('#d-empty').onclick = () => reset('kosong', 'Hapus SELURUH node dan indikator? Tindakan ini tidak dapat dibatalkan.');
    EP.$('#d-seed').onclick = () => reset('contoh', 'Ganti seluruh data dengan DATA CONTOH? Data saat ini akan terhapus.');
    EP.$('#d-imp').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!confirm(`Impor ${j.nodes ? j.nodes.length : 0} node dan ${j.indikator ? j.indikator.length : 0} indikator? Data saat ini akan diganti.`)) return;
        const r = await EP.api('import', j); EP.tree.st.initDone = false;
        EP.toast(`${r.nodes} node diimpor`); await EP.refresh();
      } catch (err) { EP.toast(err.message || 'Berkas tidak valid', true); }
      e.target.value = '';
    };

    const userForm = (u) => EP.modal({
      title: u ? 'Edit pengguna' : 'Tambah pengguna', size: 'sm',
      body: `<div class="field"><label>Email</label><input class="input" id="u-un" value="${esc(u ? u.username : '')}" readonly></div>
        <div class="field"><label>Nama lengkap</label><input class="input" id="u-nm" value="${esc(u ? u.nama : '')}"></div>
        <div class="field"><label>Jabatan</label><input class="input" id="u-jb" value="${esc(u ? u.jabatan || '' : '')}"></div>
        <div class="grid2"><div class="field"><label>Peran</label><select class="input" id="u-rl">${Object.entries(EP.ROLE).map(([k, v]) => `<option value="${k}" ${u && u.role === k ? 'selected' : (!u && k === 'editor' ? 'selected' : '')}>${v}</option>`).join('')}</select></div>
        <div class="field"><label>Status</label><select class="input" id="u-ak"><option value="1">Aktif</option><option value="0" ${u && !+u.aktif ? 'selected' : ''}>Nonaktif</option></select></div></div>
        <div class="err" id="u-err"></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="u-save">Simpan</button>`,
      onMount: (m) => {
        m.el.querySelector('#u-save').onclick = async () => {
          try {
            await EP.api('user_save', { id: u ? u.id : 0, username: m.el.querySelector('#u-un').value, nama: m.el.querySelector('#u-nm').value, jabatan: m.el.querySelector('#u-jb').value, role: m.el.querySelector('#u-rl').value, aktif: m.el.querySelector('#u-ak').value === '1' });
            m.close(); EP.toast('Pengguna disimpan'); loadUsers();
          } catch (e) { m.el.querySelector('#u-err').textContent = e.message; }
        };
      }
    });
    let users = [];
    const loadUsers = async () => {
      try {
        users = (await EP.api('users')).users;
        EP.$('#u-body').innerHTML = users.map((u) => `<tr><td class="mono">${esc(u.username)}</td><td>${esc(u.nama)}</td><td>${esc(u.jabatan || '–')}</td><td>${EP.ROLE[u.role]}</td><td>${+u.aktif ? '<span class="tag" style="background:#E7F7EF;color:#0E7A4F">Aktif</span>' : '<span class="tag">Nonaktif</span>'}</td><td class="muted">${esc(u.last_login || '–')}</td>
          <td><div class="row-actions"><button class="icon-btn" data-ue="${u.id}">${EP.icon('edit')}</button>${u.id !== EP.state.user.id && +u.aktif ? `<button class="icon-btn danger" data-ud="${u.id}" title="Nonaktifkan">${EP.icon('x')}</button>` : ''}</div></td></tr>`).join('');
        const log = (await EP.api('log')).log;
        EP.$('#l-body').innerHTML = log.map((l) => `<tr><td class="mono muted" style="white-space:nowrap">${esc(l.at)}</td><td>${esc(l.username || '–')}</td><td>${esc(l.aksi)}</td><td class="muted">${esc(l.detail || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Belum ada aktivitas.</td></tr>';
      } catch (e) { EP.toast(e.message, true); }
    };
    EP.$('#u-body').addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const u = users.find((x) => String(x.id) === String(b.dataset.ue || b.dataset.ud));
      if (b.dataset.ue) userForm(u);
      else if (confirm(`Nonaktifkan pengguna ${u.username}?`)) { try { await EP.api('user_delete', { id: u.id }); loadUsers(); } catch (err) { EP.toast(err.message, true); } }
    });
    loadUsers();
  };

  EP.views.password = function () {
    EP.modal({
      title: 'Ganti kata sandi', size: 'sm',
      body: `<div class="field"><label>Kata sandi lama</label><input class="input" id="p-old" type="password" autocomplete="current-password"></div>
        <div class="field"><label>Kata sandi baru</label><input class="input" id="p-new" type="password" autocomplete="new-password"><span class="hint">Minimal 8 karakter.</span></div>
        <div class="field"><label>Ulangi kata sandi baru</label><input class="input" id="p-new2" type="password" autocomplete="new-password"></div><div class="err" id="p-err"></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="p-save">Simpan</button>`,
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        $('#p-save').onclick = async () => {
          if ($('#p-new').value !== $('#p-new2').value) { $('#p-err').textContent = 'Konfirmasi kata sandi tidak sama.'; return; }
          try { await EP.api('password', { lama: $('#p-old').value, baru: $('#p-new').value }); m.close(); EP.toast('Kata sandi diganti'); }
          catch (e) { $('#p-err').textContent = e.message; }
        };
      }
    });
  };

  /* ===================== IMPOR RENAKSI (.xlsx) ===================== */
  // Kolom: No | Sub Kegiatan | Indikator Sub Kegiatan | Kinerja Sub Kegiatan | Pernyataan PK | Indikator PK | Target PK | No. RA | Rencana Aksi | Indikator RA | Target | DSSD
  EP.parseRenaksi = function (wb) {
    const name = wb.SheetNames.find((n) => /renaksi/i.test(n)) || wb.SheetNames[0];
    const ws = wb.Sheets[name], ref = XLSX.utils.decode_range(ws['!ref']);
    const cell = (r, c) => { const x = ws[XLSX.utils.encode_cell({ r, c })]; return x ? String(x.w != null ? x.w : x.v).trim() : ''; };
    let head = -1;
    for (let r = ref.s.r; r <= Math.min(ref.e.r, 15) && head < 0; r++) if (/sub\s*kegiatan/i.test(cell(r, 1)) && /rencana\s*aksi/i.test(cell(r, 8))) head = r;
    if (head < 0) throw new Error('Header tidak dikenali. Pastikan kolom B = "Sub Kegiatan" dan kolom I = "Rencana Aksi" seperti format RENAKSI.');
    const subs = []; let cur = null, pk = null;
    for (let r = head + 1; r <= ref.e.r; r++) {
      const v = (c) => cell(r, c);
      if (v(1)) { cur = { nama: v(1), ind: v(2), kin: v(3), pks: [] }; subs.push(cur); pk = null; }
      if (!cur) continue;
      if (v(4)) { pk = { pernyataan: v(4), ind: v(5), target: v(6), ras: [] }; cur.pks.push(pk); }
      if (v(8) || v(9)) {
        if (!pk) { pk = { pernyataan: '', ind: v(5), target: v(6), ras: [] }; cur.pks.push(pk); }
        pk.ras.push({ no: v(7), ra: v(8), ind: v(9), target: v(10), dssd: v(11) });
      }
    }
    return { sheet: name, subs };
  };
  EP.importRenaksi = async function (file) {
    if (!file) return;
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const { sheet, subs } = EP.parseRenaksi(wb);
      const nPk = subs.reduce((a, s) => a + s.pks.length, 0), nRa = subs.reduce((a, s) => a + s.pks.reduce((b, p) => b + p.ras.length, 0), 0);
      const known = new Set(EP.flat((n) => n.level === 'subkegiatan').map((n) => EP.normName(EP.title(n))));
      const miss = subs.filter((s) => !known.has(EP.normName(s.nama)));
      EP.modal({
        title: 'Impor PK & Rencana Aksi', size: 'sm',
        body: `<p style="margin-top:0">Lembar <b>${esc(sheet)}</b>: <b>${subs.length}</b> sub kegiatan, <b>${nPk}</b> PK, <b>${nRa}</b> rencana aksi.</p>
          <div class="field"><label>Tahun target</label><select class="input" id="ri-y">${EP.years().map((y) => `<option ${y === EP.state.year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
          <p class="muted" style="font-size:13px;line-height:1.5">${subs.length - miss.length} sub kegiatan cocok dengan data e-planner; PK &amp; rencana aksi lamanya akan <b>diganti</b>.${miss.length ? ` <b>${miss.length}</b> tidak ditemukan di cascading dan <b>dilewati</b> — buat dulu sub kegiatannya di bawah kegiatan yang tepat (nama sama persis), lalu impor ulang.` : ''}</p>
          ${miss.length ? `<details style="font-size:12.5px"><summary>Lihat ${miss.length} sub kegiatan yang dilewati</summary><ul>${miss.map((m) => `<li>${esc(m.nama)}</li>`).join('')}</ul></details>` : ''}
          <div class="err" id="ri-err"></div>`,
        foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="ri-go">Impor</button>`,
        onMount: (m) => {
          m.el.querySelector('#ri-go').onclick = async (ev) => {
            ev.target.disabled = true; ev.target.textContent = 'Mengimpor…';
            try {
              const ok = subs.filter((x) => known.has(EP.normName(x.nama)));
              if (!ok.length) throw new Error('Tidak ada sub kegiatan yang cocok dengan cascading.');
              const r = await EP.api('import_renaksi', { tahun: m.el.querySelector('#ri-y').value, subs: ok });
              m.close(); EP.tree.st.initDone = false;
              EP.toast(`Impor selesai: ${r.matched} sub kegiatan, ${r.pk} PK, ${r.ra} rencana aksi${miss.length ? ` · ${miss.length} dilewati` : ''}`);
              await EP.refresh();
            } catch (e) { m.el.querySelector('#ri-err').textContent = e.message; ev.target.disabled = false; ev.target.textContent = 'Impor'; }
          };
        }
      });
    } catch (e) { EP.toast(e.message || 'Berkas tidak dapat dibaca.', true); }
  };
})();
