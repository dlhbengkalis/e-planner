/* e-planner — Dashboard, Pengisian Cascading, Uji Keselarasan, Cetak & Ekspor, Pengaturan */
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
        ${['tujuan', 'sasaran', 'program', 'kegiatan', 'subkegiatan', 'rencana_aksi'].map((lv) => `<div class="card kpi"><div class="lbl"><i class="dot" style="background:${EP.LEVEL_COLOR[lv]}"></i>${EP.LEVEL_LABEL[lv]}</div><div class="val mono">${cnt[lv]}</div></div>`).join('')}
        <div class="card kpi"><div class="lbl">Indikator kinerja</div><div class="val mono">${nInd}</div></div>
        <div class="card kpi"><div class="lbl">Pagu ${y}</div><div class="val mono" style="font-size:21px">${EP.rpShort(total)}</div><div class="sub">${subs.length} sub kegiatan</div></div>
      </div>
      <div class="dash-grid">
        <div class="card">
          <div class="card-h"><h3>Pagu per program · ${y}</h3><div class="spacer"></div><a href="#/matrik" class="btn sm ghost">Renstra ${EP.icon('open')}</a></div>
          <div class="card-b">
            ${progs.length ? progs.map((p) => `<div class="hbar" title="${esc(p.n.nomenklatur || p.n.kinerja)}"><div class="name"><span class="mono muted">${esc(p.n.kode || '')}</span> ${esc((p.n.nomenklatur || p.n.kinerja).replace(/^Program\s+/i, ''))}</div><div class="track"><div class="fill" style="width:${(p.v / maxP) * 100}%;background:${EP.LEVEL_COLOR.program}"></div></div><div class="mono" style="font-weight:600">${EP.rpShort(p.v)}</div></div>`).join('') : '<p class="muted">Belum ada program.</p>'}
          </div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Skor keselarasan · ${y}</h3></div>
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

  /* ---------- Rencana Aksi: baris uraian + volume + satuan (form Renstra/Renja & jendela Rencana Aksi) ---------- */
  EP.raEditor = function (box, sub, ed, after) {
    const ras = () => { const c = EP.model.byId.get(sub.id); return c ? c.children.filter((x) => x.level === 'rencana_aksi') : []; };
    const vfmt = (v) => (v == null || v === '' ? '' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 4 }));
    const VW = 'flex:none;width:96px;text-align:right', SW = 'flex:none;width:130px', ro = ed ? '' : ' readonly';
    const head = `<div style="display:flex;gap:8px;font-size:11.5px;color:#64748B;font-weight:600;margin:0 0 4px"><span style="width:22px"></span><span style="flex:1">Uraian</span><span style="${VW}">Volume</span><span style="${SW}">Satuan</span>${ed ? '<span style="width:30px"></span>' : ''}</div>`;
    box.className = 'ra-sec';
    box.innerHTML = `<div class="ra-sec-h">Rencana Aksi</div>${head}<div data-ra-list></div>` + (ed ? `<div class="ra-it" data-ra-new><span class="ra-no">+</span><textarea class="input" data-f="kinerja" placeholder="Tulis rencana aksi baru…"></textarea><input class="input mono" data-f="volume" inputmode="decimal" placeholder="0" style="${VW}"><input class="input" data-f="satuan" placeholder="dokumen, kegiatan…" style="${SW}"><button type="button" class="btn sm primary" data-ra-add title="Tambah rencana aksi" style="flex:none">${EP.icon('plus')}</button></div><div class="err" data-ra-err></div>` : '');
    const list = box.querySelector('[data-ra-list]'), err = box.querySelector('[data-ra-err]');
    const paint = () => {
      const a = ras();
      list.innerHTML = a.length ? a.map((r, k) => `<div class="ra-it" data-id="${r.id}"><span class="ra-no">${k + 1}.</span><textarea class="input" data-f="kinerja"${ro}>${esc(r.kinerja || '')}</textarea><input class="input mono" data-f="volume" inputmode="decimal" value="${esc(vfmt(r.volume))}" style="${VW}"${ro}><input class="input" data-f="satuan" value="${esc(r.satuan || '')}" style="${SW}"${ro}>${ed ? `<button type="button" class="icon-btn danger" data-rd="${r.id}" title="Hapus rencana aksi">${EP.icon('trash')}</button>` : ''}</div>`).join('') : '<p class="muted" style="font-size:13px;margin:0 0 8px">Belum ada rencana aksi.</p>';
    };
    const val = (row, f) => row.querySelector(`[data-f="${f}"]`).value.trim();
    const refresh = async () => { await (after ? after() : EP.load()); paint(); };
    paint();
    if (!ed) return { paint };
    list.addEventListener('change', async (e) => {
      const row = e.target.closest('.ra-it[data-id]'); if (!row) return;
      const r = EP.model.byId.get(+row.dataset.id); if (!r) return;
      const kin = val(row, 'kinerja'); if (!kin) { EP.toast('Uraian rencana aksi tidak boleh kosong.', true); return; }
      try { await EP.api('node_save', { id: r.id, level: 'rencana_aksi', parent_id: r.parent_id, kode: '', nomenklatur: '', kinerja: kin, pj: r.pj || '', pagu: r.pagu || {}, urutan: r.urutan, catatan: r.catatan || '', volume: val(row, 'volume'), satuan: val(row, 'satuan') }); EP.toast('Tersimpan'); await refresh(); } catch (er) { EP.toast(er.message, true); }
    });
    list.addEventListener('click', async (e) => { const b = e.target.closest('[data-rd]'); if (!b || !confirm('Hapus rencana aksi ini? Tidak dapat dibatalkan.')) return; try { await EP.api('node_delete', { id: +b.dataset.rd }); await refresh(); } catch (er) { EP.toast(er.message, true); } });
    box.querySelector('[data-ra-add]').onclick = async () => {
      const row = box.querySelector('[data-ra-new]'), kin = val(row, 'kinerja');
      if (!kin) { err.textContent = 'Isi uraian rencana aksi terlebih dahulu.'; return; }
      err.textContent = '';
      try {
        await EP.api('node_save', { level: 'rencana_aksi', parent_id: sub.id, kode: '', nomenklatur: '', kinerja: kin, pj: '', pagu: {}, urutan: ras().length + 1, catatan: '', volume: val(row, 'volume'), satuan: val(row, 'satuan') });
        row.querySelectorAll('[data-f]').forEach((x) => { x.value = ''; });
        await refresh();
      } catch (er) { err.textContent = er.message; }
    };
    return { paint };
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
    const sumT = (arr) => { let t = 0, ok = false; arr.forEach((v) => { const x = parseFloat(String(v == null ? '' : v).replace(/\./g, '').replace(',', '.')); if (!isNaN(x)) { t += x; ok = true; } }); return ok ? t.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : ''; };
    const indHtml = (i, k) => `
      <div class="ind-edit" data-k="${k}">
        <div class="head"><input class="input" data-f="nama" placeholder="Nama indikator" value="${esc(i.nama || '')}">
          <button class="icon-btn danger" data-rm="${k}" title="Hapus indikator">${EP.icon('trash')}</button></div>
        <div class="grid3">
          <div class="field"><label>Satuan</label><input class="input" data-f="satuan" value="${esc(i.satuan || '')}" placeholder="%, indeks, dokumen…"></div>
          <div class="field"><label>Jenis</label><select class="input" data-f="jenis"><option value="">–</option>${Object.entries(EP.JENIS).map(([k2, v]) => `<option value="${k2}" ${i.jenis === k2 ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label>Formula / cara ukur</label><input class="input" data-f="formula" value="${esc(i.formula || '')}"></div>
        </div>
        <div class="years" style="grid-template-columns:repeat(${years.length + 2},minmax(0,1fr))"><div class="field"><label>Baseline</label><input class="input mono" data-f="baseline" value="${esc(i.baseline || '')}"></div>${years.map((yy) => `<div class="field"><label>Target ${yy}</label><input class="input mono" data-t="${yy}" value="${esc((i.targets && i.targets[yy]) || '')}"></div>`).join('')}<div class="field"><label>Total target</label><input class="input mono tot" data-tot readonly tabindex="-1" value="${sumT(years.map((yy) => i.targets && i.targets[yy]))}"></div></div>
        ${EP.hasMetode() ? `<div class="field" style="margin-top:10px;max-width:260px"><label>Metode target akhir periode</label><select class="input" data-f="metode"><option value="">Otomatis (${esc(EP.metodeOf({ satuan: i.satuan }))})</option>${['Kumulatif', 'Akhir Periode'].map((v) => `<option ${i.metode === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>` : ''}
      </div>`;

    const hasNm = EP.hasNomenklatur(level);
    const par0 = parent || (node && node.parent), pk = par0 && par0.kode ? par0.kode + '.' : '';
    const mstList = hasNm ? (EP.state.master || []).filter((m) => m.level === level && (!pk || m.kode.startsWith(pk))) : [];
    const nom0 = node ? node.nomenklatur || '' : '', kode0v = node ? node.kode || '' : (parent && parent.kode ? parent.kode + '.' : '');
    const kn0 = kode0v && nom0 ? kode0v + ' – ' + nom0 : (nom0 || kode0v);
    const body = `
      <div class="field"><label>Induk</label><select id="f-parent" disabled style="display:none">${parentOpts(level)}</select><div class="input" style="height:auto;white-space:normal;line-height:1.45;background:#f8fafc;color:#475569;cursor:default">${parent || (node && node.parent) ? esc(((p0) => (p0.kode ? p0.kode + ' ' : '') + EP.title(p0))(parent || node.parent)) : '— tanpa induk (puncak) —'}</div></div>
      <div style="display:grid;grid-template-columns:${hasNm ? 'minmax(0,1fr) 130px' : '130px'};gap:12px">
        ${hasNm ? `<div class="field" id="f-nomfield"><label>Kode – Nomenklatur</label>${mstList.length ? `<select class="input" id="f-knsel"><option value="">— Pilih dari master —</option>${mstList.map((m, i) => `<option value="${i}"${m.kode === kode0v ? ' selected' : ''}>${esc(m.kode + ' – ' + m.nomenklatur)}</option>`).join('')}<option value="__m"${kn0 && !mstList.some((m) => m.kode === kode0v) && nom0 ? ' selected' : ''}>Lainnya (ketik manual)…</option></select>` : ''}<input class="input" id="f-kn" value="${esc(kn0)}" placeholder="mis. 2.11.02 – Nama program (Kepmendagri/SIPD)" autocomplete="off" style="${mstList.length && !(kn0 && !mstList.some((m) => m.kode === kode0v) && nom0) ? 'display:none;' : ''}${mstList.length ? 'margin-top:6px' : ''}">
        <input type="hidden" id="f-kode" value="${esc(node ? node.kode || '' : (parent && parent.kode ? parent.kode + '.' : ''))}"><input type="hidden" id="f-nom" value="${esc(nom0)}"></div>` : ''}
        <div class="field"><label>Urutan Tampil</label><input class="input mono" id="f-urut" type="number" value="${node ? node.urutan : (parent ? parent.children.length + 1 : EP.model.roots.length + 1)}"></div>
      </div>
      <div class="field"><label>Pernyataan Kinerja</label><textarea class="input" id="f-kinerja" rows="2" placeholder="mis. Meningkatnya penanganan sampah rumah tangga">${esc(node ? node.kinerja : '')}</textarea></div>
      <div class="sec-title" style="margin-top:8px">Indikator kinerja <span class="muted" style="font-weight:400">(target per tahun periode ${years[0]}–${years[years.length - 1]})</span></div>
      <div id="f-inds"></div>
      <button class="btn sm" id="f-addind">${EP.icon('plus')} Tambah indikator</button>
      <div id="f-paguwrap" style="${level === 'subkegiatan' ? '' : 'display:none'}"><div class="sec-title" style="margin-top:16px">Pagu Sub Kegiatan (Rp)</div>
        <div class="years" style="margin-bottom:14px;grid-template-columns:repeat(${years.length + 1},minmax(0,1fr))">${years.map((yy) => `<div class="field"><label>${yy}</label><input class="input mono num-r" data-p="${yy}" inputmode="numeric" value="${node && node.pagu && node.pagu[yy] ? Math.round(node.pagu[yy]).toLocaleString('id-ID') : ''}"></div>`).join('')}<div class="field"><label>Total</label><input class="input mono num-r tot" id="f-pagutot" readonly tabindex="-1"></div></div>
      </div>
      <div id="f-rawrap"></div>
      <div class="field" id="f-pjfield" style="margin-top:14px"><label>${hasNm ? 'Penanggung Jawab ' + EP.LEVEL_LABEL[level] : 'Pejabat Penanggung Jawab'}</label><div id="f-pj-list"></div><div><button type="button" class="btn sm" id="f-addpj">${EP.icon('plus')} Tambah penanggung jawab</button></div><span class="hint">Boleh lebih dari satu.</span></div>
      <div class="field" style="margin-top:14px"><label>Catatan</label><textarea class="input" id="f-cat" rows="2" placeholder="${esc(opts.noteHint || '')}">${esc(node ? node.catatan || '' : '')}</textarea></div>
      <div class="err" id="f-err" style="margin-top:12px"></div>`;

    const cfg = {
      title: isNew ? 'Tambah node cascading' : 'Edit ' + EP.LEVEL_LABEL[level],
      body,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="f-save">Simpan</button>`,
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        if (node && node.level === 'subkegiatan') EP.raEditor($('#f-rawrap'), node, opts.canEdit !== false, () => EP.load());
        const sync = () => {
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
        const mst = (EP.state.master || []);
        const lvm = mst.filter((x) => x.level === level);
        // Isi otomatis dari Master: indikator & penanggung jawab, hanya bila node belum punya isinya (yang sudah ada tidak ditimpa)
        const applyMaster = (mm) => {
          if (!mm || opts.canEdit === false) return;
          readInds(); let filled = false;
          if (!inds.some((i) => String(i.nama || '').trim()) && (mm.inds || []).length) {
            inds.forEach((i) => { if (i.id) removed.push(i.id); });
            inds = mm.inds.map((i, k) => ({ nama: i.nama, satuan: i.satuan || '', jenis: i.jenis || '', formula: i.formula || '', baseline: '', targets: {}, urutan: k + 1 }));
            drawInds(); filled = true;
          }
          if (mm.pj && !readPjs().some((x) => x.trim())) { pjs.length = 0; pjs.push(...String(mm.pj).split(/\r?\n/).map((x) => x.trim()).filter(Boolean)); drawPjs(); filled = true; }
          if (filled) { mark(); EP.toast('Indikator dan penanggung jawab diisi dari Master'); }
        };
        if ($('#f-knsel')) {
          $('#f-knsel').addEventListener('change', () => {
            const v = $('#f-knsel').value, kn = $('#f-kn');
            if (v === '__m') { kn.style.display = ''; kn.focus(); return; }
            kn.style.display = 'none';
            if (v === '') { $('#f-kode').value = ''; $('#f-nom').value = ''; kn.value = ''; }
            else { const m = mstList[+v]; $('#f-kode').value = m.kode; $('#f-nom').value = m.nomenklatur; kn.value = m.kode + ' – ' + m.nomenklatur; applyMaster(m); }
            mark();
          });
        }
        if ($('#f-kn')) {
          $('#f-kn').addEventListener('change', () => {
            const t = $('#f-kn').value.trim(); let k = '', n = '';
            const m1 = t.match(/^([0-9A-Za-z.]+)\s*[–—-]\s*(.+)$/);
            if (m1) { k = m1[1]; n = m1[2].trim(); }
            else if (/^[0-9.]+$/.test(t)) { k = t; const h = lvm.find((x) => x.kode === t); n = h ? h.nomenklatur : ''; }
            else { n = t; const h = lvm.filter((x) => x.nomenklatur === t && (!pk || x.kode.startsWith(pk))); k = h.length === 1 ? h[0].kode : $('#f-kode').value; }
            $('#f-kode').value = k; $('#f-nom').value = n;
            $('#f-kn').value = k && n ? k + ' – ' + n : (n || k);
            applyMaster(lvm.find((x) => x.kode === k));
            mark();
          });
        }
        const mark = () => {
          const lv = level, ro = opts.canEdit === false;
          const bad = (el, on) => { if (el) el.classList.toggle('bad', !ro && !!on); };
          if (EP.hasNomenklatur(lv)) { bad($('#f-knsel') && $('#f-kn').style.display === 'none' ? $('#f-knsel') : $('#f-kn'), !$('#f-kode').value.trim() || !$('#f-nom').value.trim()); }
          const needPj = !EP.isRpjmd(lv) && !EP.isRenaksi(lv);
          m.el.querySelectorAll('[data-pj]').forEach((i) => bad(i, needPj && !readPjs().some((x) => x.trim())));
          bad($('#f-addind'), inds.length === 0);
        };
        drawInds(); sync();
        const pjs = String(node ? node.pj || '' : '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        if (!pjs.length) pjs.push('');
        const readPjs = () => Array.from(m.el.querySelectorAll('[data-pj]')).map((i) => i.value);
        const drawPjs = () => {
          $('#f-pj-list').innerHTML = pjs.map((v, k) => `<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><input class="input" data-pj value="${esc(v)}" placeholder="mis. Kepala Bidang …"><button type="button" class="icon-btn danger" data-pjrm="${k}" title="Hapus baris ini">${EP.icon('trash')}</button></div>`).join('');
        };
        drawPjs();
        m.el.addEventListener('input', mark);
        mark();
        $('#f-addpj').onclick = () => { const v = readPjs(); pjs.length = 0; pjs.push(...v, ''); drawPjs(); mark(); const all = m.el.querySelectorAll('[data-pj]'); all[all.length - 1].focus(); };
        $('#f-pj-list').addEventListener('click', (e) => {
          const b = e.target.closest('[data-pjrm]'); if (!b) return;
          const v = readPjs(); v.splice(+b.dataset.pjrm, 1); pjs.length = 0; pjs.push(...(v.length ? v : [''])); drawPjs(); mark();
        });
        $('#f-addind').onclick = () => { readInds(); inds.push({ nama: '', satuan: '', jenis: '', baseline: '', targets: {}, urutan: inds.length + 1 }); drawInds(); mark(); };
        $('#f-inds').addEventListener('click', (e) => {
          const b = e.target.closest('[data-rm]'); if (!b) return;
          readInds(); const [x] = inds.splice(+b.dataset.rm, 1); if (x && x.id) removed.push(x.id); drawInds(); mark();
        });
        const paguTot = () => { let t = 0; m.el.querySelectorAll('[data-p]').forEach((x) => { t += Number(String(x.value).replace(/\D/g, '')) || 0; }); const o = $('#f-pagutot'); if (o) o.value = t ? t.toLocaleString('id-ID') : ''; };
        m.el.querySelectorAll('[data-p]').forEach((inp) => inp.addEventListener('input', () => { const d = String(inp.value).replace(/\D/g, ''); inp.value = d ? Number(d).toLocaleString('id-ID') : ''; paguTot(); }));
        paguTot();
        $('#f-inds').addEventListener('input', (e) => {
          if (!e.target.matches('[data-t]')) return;
          const box = e.target.closest('.ind-edit'), tot = box.querySelector('[data-tot]');
          if (tot) tot.value = sumT(Array.from(box.querySelectorAll('[data-t]')).map((x) => x.value));
        });

        const svBtn = $('#f-save'); // tidak ada pada mode baca-saja (Detail / peran pembaca)
        if (svBtn) svBtn.onclick = async () => {
          readInds();
          const err = $('#f-err'); err.textContent = '';
          const lv = level;
          const pagu = {};
          if (lv === 'subkegiatan') m.el.querySelectorAll('[data-p]').forEach((inp) => (pagu[inp.dataset.p] = EP.parseNum(inp.value)));
          const payload = {
            id: node ? node.id : undefined, level: lv, parent_id: $('#f-parent').value || null,
            kode: EP.hasNomenklatur(lv) ? $('#f-kode').value : '', nomenklatur: EP.hasNomenklatur(lv) ? $('#f-nom').value : '',
            kinerja: $('#f-kinerja').value, pj: readPjs().map((x) => x.trim()).filter(Boolean).join('\n'), urutan: +$('#f-urut').value || 0, catatan: $('#f-cat').value, pagu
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
    const footHtml = opts.canEdit === false ? '' : `<span style="flex:1"></span>${opts.onDelete ? `<button class="btn danger-solid" id="f-del">${EP.icon('trash')} Hapus</button>` : ''}${isNew ? '<button class="btn" data-close>Batal</button>' : ''}<button class="btn primary" id="f-save">Simpan</button>`;
    const ft = opts.footTarget;
    t.innerHTML = `<div class="isi-form">${cfg.body}</div>${ft ? '' : `<div class="isi-foot">${footHtml}</div>`}`;
    if (ft) ft.innerHTML = footHtml;
    const root = ft ? ft.closest('.isi-detail') || t : t;
    const m = { el: root, close: () => { } };
    root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => opts.onCancel && opts.onCancel()));
    cfg.onMount(m);
    const fd = root.querySelector('#f-del'); if (fd) fd.onclick = opts.onDelete;
    if (opts.canEdit === false) t.querySelectorAll('input,select,textarea,button').forEach((x) => { x.disabled = true; });
    return m;
  };

  /* ===================== PENGISIAN CASCADING (pohon + detail) ===================== */
  const IS = { sel: null, add: null, q: '', open: new Set(), init: false };
  EP.views.isianSelect = (id) => { IS.sel = id; IS.add = null; IS.q = ''; const n = EP.model.byId.get(id); if (n) EP.path(n).slice(0, -1).forEach((p) => IS.open.add(p.id)); };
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
            ${canEdit ? `<label class="icon-btn" title="Impor Rencana Aksi dari file RENAKSI (.xlsx)" style="cursor:pointer">${EP.icon('upload')}<input type="file" id="is-imp" accept=".xlsx,.xls" hidden></label>
            <button class="icon-btn" id="is-root" title="Tambah node puncak">${EP.icon('plus')}</button>` : ''}</div>
          <div class="isi-search"><div class="search">${EP.icon('search')}<input class="input" id="is-q" placeholder="Cari kode / uraian…" value="${esc(IS.q)}"></div></div>
          <div class="isi-list" id="is-list"></div>
        </div>
        <div class="card isi-detail">
          <div class="card-h" id="is-dh"></div>
          <div class="card-b" id="is-db"></div>
          <div class="isi-foot" id="is-ft"></div>
        </div>
      </div>`;
    const list = EP.$('#is-list');
    const drawTree = () => {
      const q = IS.q.trim().toLowerCase();
      const hit = (n) => !q || [n.kode, n.nomenklatur, n.kinerja, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q));
      const keep = new Set();
      if (q) EP.flat(hit).forEach((n) => EP.path(n).forEach((p) => keep.add(p.id)));
      const rows = [];
      // Nested Tree-Table: garis hubung (siku/vertikal) + kotak [+]/[−] untuk buka-tutup
      const walk = (n, d, lasts) => {
        const open = q ? true : IS.open.has(n.id);
        const kids = n.children.filter((c) => !q || keep.has(c.id));
        const iss = (EP.issuesByNode.get(n.id) || []).filter((i) => i.sev !== 'saran').length;
        let guides = '';
        for (let j = 0; j < d - 1; j++) guides += `<span class="tt-g${lasts[j + 1] ? '' : ' v'}"></span>`;
        if (d > 0) guides += `<span class="tt-g e ${lasts[d] ? 'last' : 'mid'}"></span>`;
        const hasKids = n.children.length > 0;
        const own = hasKids
          ? `<span class="tt-g own${d > 0 ? ' arm' : ''}${open ? ' s' : ''}"><button class="tt-box" data-tog="${n.id}" aria-label="${open ? 'Tutup' : 'Buka'}" title="${open ? 'Tutup' : 'Buka'} ${n.children.length} turunan">${open ? '−' : '+'}</button></span>`
          : `<span class="tt-g own${d > 0 ? ' arm' : ''} leaf"><i class="tt-dot" style="background:${EP.LEVEL_COLOR[n.level]}"></i></span>`;
        rows.push(`<div class="isi-row tt-row ${IS.sel === n.id ? 'on' : ''}" data-id="${n.id}"${canEdit && !q ? ' draggable="true"' : ''}>
          <div class="tt-main">${guides}${own}
            <span class="isi-lv" style="color:${EP.LEVEL_COLOR[n.level]};background:${EP.LEVEL_COLOR[n.level]}14">${EP.LEVEL_LABEL[n.level]}</span>
            <span class="isi-t" title="${esc(EP.title(n))}">${n.kode ? `<b class="mono">${esc(n.kode)}</b> ` : n.level === 'rencana_aksi' ? `<b class="mono">${n.urutan}.</b> ` : ''}${esc(EP.title(n))}</span>
            ${iss ? `<span class="isi-iss" title="${iss} catatan keselarasan">${iss}</span>` : ''}
          </div>
        </div>`);
        if (open) kids.forEach((c, i) => walk(c, d + 1, lasts.concat([i === kids.length - 1])));
      };
      const rts = EP.model.roots.filter((r) => !q || keep.has(r.id));
      rts.forEach((r, i) => walk(r, 0, [i === rts.length - 1]));
      list.innerHTML = rows.join('') || '<p class="muted" style="padding:16px">Belum ada data. Klik + untuk menambah Visi.</p>';
    };
    const select = (id) => { IS.sel = id; IS.add = null; drawTree(); drawDetail(); };
    const drawDetail = () => {
      const dh = EP.$('#is-dh'), db = EP.$('#is-db'); EP.$('#is-ft').innerHTML = '';
      if (IS.add) {
        const par = IS.add.parent ? EP.model.byId.get(IS.add.parent) : null;
        const lv = par ? L[L.indexOf(par.level) + 1] : 'visi';
        dh.innerHTML = `<h3>Tambah ${EP.LEVEL_LABEL[lv]}</h3>`;
        db.innerHTML = `<div id="is-form"></div>`;
        EP.views.editNode(null, par, { target: EP.$('#is-form'), footTarget: EP.$('#is-ft'), onCancel: () => { IS.add = null; drawDetail(); }, onSaved: (id) => { IS.add = null; IS.sel = id; if (par) IS.open.add(par.id); } });
        return;
      }
      const n = IS.sel && EP.model.byId.get(IS.sel);
      if (!n) { dh.innerHTML = '<h3>Detail</h3>'; db.innerHTML = '<p class="muted">Pilih node di pohon kinerja.</p>'; return; }
      const next = L[L.indexOf(n.level) + 1];
      dh.innerHTML = `<h3 style="font-size:16px;font-weight:700;color:${EP.LEVEL_COLOR[n.level]};margin:0">${EP.LEVEL_LABEL[n.level]}</h3><div class="spacer"></div>
        <button class="btn sm" id="is-view" title="Lihat ringkasan">${EP.icon('open')} Ringkasan</button>
        ${canEdit ? `<button class="btn sm" id="is-right" title="Tambah sejajar (ke samping)">${(EP.tree || {}).ARROW_R || '→'} Tambah ${EP.LEVEL_LABEL[n.level]}</button>` : ''}
        ${canEdit && next ? `<button class="btn sm" id="is-down" title="Tambah turunan (ke bawah)">${(EP.tree || {}).ARROW_D || '↓'} Tambah ${EP.LEVEL_LABEL[next]}</button>` : ''}`;
      db.innerHTML = `
        <div id="is-form"></div>
        ${n.children.length ? `<div class="sec-title" style="margin-top:18px">Turunan (${n.children.length} ${EP.LEVEL_LABEL[n.children[0].level]})</div>
          <div class="isi-kids">${n.children.map((c) => `<a href="#" data-go="${c.id}"><span class="dot" style="background:${EP.LEVEL_COLOR[c.level]}"></span><span>${c.kode ? `<b class="mono">${esc(c.kode)}</b> ` : ''}${esc(EP.title(c))}</span><span class="muted">${c.inds.length} indikator</span></a>`).join('')}</div>` : ''}`;
      const noKids = !n.children.length && next && EP.hasNomenklatur(next);
      const doDel = async () => {
        const desc = EP.flat().filter((x) => EP.path(x).includes(n)).length - 1;
        if (!confirm(`Hapus "${EP.title(n)}"${desc ? ` beserta ${desc} turunannya` : ''}? Tindakan ini tidak dapat dibatalkan.`)) return;
        try { await EP.api('node_delete', { id: n.id }); IS.sel = n.parent ? n.parent.id : null; EP.toast('Node dihapus'); await EP.refresh(); } catch (err) { EP.toast(err.message, true); }
      };
      EP.views.editNode(n, null, { target: EP.$('#is-form'), footTarget: EP.$('#is-ft'), canEdit, onCancel: () => drawDetail(), onDelete: canEdit ? doDel : null, noteHint: noKids ? `Kinerja belum diturunkan (cascading terputus) — belum ada ${EP.LEVEL_LABEL[next]}.` : '' });
      EP.$('#is-view').onclick = () => EP.openDrawer(n);
      const ad = EP.$('#is-down'); if (ad) ad.onclick = () => { IS.add = { parent: n.id }; drawDetail(); };
      const ar = EP.$('#is-right'); if (ar) ar.onclick = () => { IS.add = { parent: n.parent ? n.parent.id : null }; drawDetail(); };
    };
    // Drag & drop: pindah/urutkan node langsung di pohon
    let dragId = null;
    const dropInfo = (e) => {
      const row = e.target.closest('.isi-row'); if (!row || dragId == null) return null;
      const D = EP.model.byId.get(dragId), T = EP.model.byId.get(+row.dataset.id);
      if (!D || !T || D === T || EP.path(T).includes(D)) return null;
      const r = row.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
      let pos = y < 0.3 ? 'before' : y > 0.7 ? 'after' : 'in';
      const li = (x) => L.indexOf(x.level);
      if (pos === 'in' && li(T) + 1 !== li(D)) pos = y < 0.5 ? 'before' : 'after';
      if (pos !== 'in' && T.level !== D.level) return null;
      return { row, D, T, pos };
    };
    const clearDnd = () => list.querySelectorAll('.dnd-before,.dnd-after,.dnd-in,.dragging').forEach((x) => x.classList.remove('dnd-before', 'dnd-after', 'dnd-in', 'dragging'));
    list.addEventListener('dragstart', (e) => { const r = e.target.closest('.isi-row'); if (!r) return; dragId = +r.dataset.id; r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(dragId)); } catch (x) { } });
    list.addEventListener('dragend', () => { dragId = null; clearDnd(); });
    list.addEventListener('dragover', (e) => {
      const d = dropInfo(e); list.querySelectorAll('.dnd-before,.dnd-after,.dnd-in').forEach((x) => x.classList.remove('dnd-before', 'dnd-after', 'dnd-in'));
      if (!d) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; d.row.classList.add('dnd-' + d.pos);
    });
    list.addEventListener('drop', async (e) => {
      const d = dropInfo(e); clearDnd(); if (!d) return; e.preventDefault(); dragId = null;
      const { D, T, pos } = d;
      const newPar = pos === 'in' ? T : T.parent;
      const sibs = (newPar ? newPar.children : EP.model.roots).filter((x) => x !== D);
      const at = pos === 'in' ? sibs.length : sibs.indexOf(T) + (pos === 'after' ? 1 : 0);
      sibs.splice(at, 0, D);
      try {
        for (let i = 0; i < sibs.length; i++) {
          const x = sibs[i], pid = newPar ? newPar.id : null;
          if (x === D || x.urutan !== i + 1 || (x.parent ? x.parent.id : null) !== pid)
            await EP.api('node_save', { id: x.id, level: x.level, parent_id: pid, kode: x.kode, nomenklatur: x.nomenklatur, kinerja: x.kinerja, pj: x.pj, pagu: x.pagu, urutan: i + 1, catatan: x.catatan });
        }
        if (newPar) IS.open.add(newPar.id);
        IS.sel = D.id; EP.toast('Node dipindahkan'); await EP.refresh();
      } catch (err) { EP.toast(err.message, true); }
    });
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
    const im = EP.$('#is-imp'); if (im) im.onchange = (e) => { EP.importRenaksi(e.target.files[0]); e.target.value = ''; };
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
        'Penanggung Jawab': (n.pj || '').split('\n').join('; ')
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
        ${item('x-renaksi', 'table', `Rencana Aksi ${y} (Excel)`, 'Per sub kegiatan: indikator sub kegiatan, nomor & uraian rencana aksi, indikator, target, DSSD.')}
        ${item('x-print', 'print', `Cetak matriks cascading ${y}`, 'Tabel siap cetak (A3 landscape) — gunakan “Simpan sebagai PDF” di dialog cetak browser.')}
        ${item('x-png', 'image', 'Gambar pohon kinerja (PNG)', 'Pohon sesuai tampilan terakhir di menu Pohon Kinerja (cabang terbuka/tertutup, indikator, pagu).')}
        ${item('x-svg', 'tree', 'Pohon kinerja vektor (SVG)', 'Tajam di semua ukuran; dapat dibuka di browser, Inkscape, atau disisipkan ke dokumen.')}
        ${EP.can('admin') ? item('x-json', 'download', 'Cadangan data (JSON)', 'Seluruh node dan indikator untuk arsip atau dipulihkan lewat Pengaturan → Impor.') : ''}
      </div>`;
    EP.$('#x-matrix').onclick = () => {
      xlsxOut([{ name: 'Matriks Cascading', rows: matrixRows(), widths: [14, 20, 45, 55, 30, 50, 16, 12, 10, ...years.map(() => 10), ...years.map(() => 16)] }], `matriks-cascading_${EP.stamp()}.xlsx`);
    };
    EP.$('#x-renaksi').onclick = () => {
      const rows = []; let no = 0;
      EP.flat((n) => n.level === 'subkegiatan').forEach((s) => {
        no++;
        const ras = s.children.filter((c) => c.level === 'rencana_aksi');
        (ras.length ? ras : [null]).forEach((ra, k) => {
          const ri = ra && ra.inds[0];
          rows.push({
            No: k ? '' : no, 'Sub Kegiatan': k ? '' : EP.title(s), 'Indikator Sub Kegiatan': k ? '' : s.inds.map((i) => i.nama).join('; '),
            'No. RA': ra ? ra.urutan : '', 'Rencana Aksi': ra ? ra.kinerja : '', Volume: ra && ra.volume != null ? +ra.volume : '', Satuan: ra ? ra.satuan || '' : '', 'Indikator Rencana Aksi': ri ? ri.nama : '',
            Target: ri ? [(ri.targets && ri.targets[y]) || '', ri.satuan || ''].join(' ').trim() : '', DSSD: ra && ra.catatan ? ra.catatan.replace(/^DSSD:\s*/, '') : ''
          });
        });
      });
      xlsxOut([{ name: 'Rencana Aksi ' + y, rows, widths: [5, 45, 45, 7, 60, 10, 14, 50, 16, 16] }], `rencana-aksi_${y}_${EP.stamp()}.xlsx`);
    };
    EP.$('#x-print').onclick = () => {
      const s = EP.state.settings, pa = EP.$('#print-area');
      pa.innerHTML = `<h2>Matriks Cascading Kinerja — ${esc(s.nama_instansi)}</h2><div class="meta">${esc(s.dokumen || '')} · Tahun ${y} · dicetak ${new Date().toLocaleString('id-ID')}</div>
        <table><thead><tr><th>Level</th><th>Kode</th><th>Uraian / Pernyataan Kinerja</th><th>Indikator</th><th>Satuan</th><th>Target ${y}</th><th>Pagu ${y} (Rp)</th><th>Penanggung Jawab</th></tr></thead><tbody>
        ${EP.flat().map((n) => { const ii = n.inds.length ? n.inds : [null]; return ii.map((i, k) => `<tr>${k === 0 ? `<td rowspan="${ii.length}">${EP.LEVEL_LABEL[n.level]}</td><td rowspan="${ii.length}">${esc(n.kode || '')}</td><td rowspan="${ii.length}" style="padding-left:${6 + n.depth * 8}px"><b>${esc(EP.title(n))}</b>${EP.hasNomenklatur(n.level) && n.nomenklatur ? `<br><i>${esc(n.kinerja)}</i>` : ''}</td>` : ''}<td>${i ? esc(i.nama) : '–'}</td><td>${i ? esc(i.satuan || '') : ''}</td><td style="text-align:right">${i ? esc((i.targets && i.targets[y]) || '–') : ''}</td>${k === 0 ? `<td rowspan="${ii.length}" style="text-align:right">${EP.noPagu(n.level) ? '' : Math.round(n.paguTotal[y] || 0).toLocaleString('id-ID')}</td><td rowspan="${ii.length}">${esc(n.pj || '').replace(/\n/g, '<br>')}</td>` : ''}</tr>`).join(''); }).join('')}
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
  };

  /* ===================== KELOLA PENGGUNA ===================== */
  EP.views.pengguna = async function (view) {
    view.innerHTML = `
      <div style="display:grid;gap:16px">
        <div class="card"><div class="card-h"><h3>Pengguna</h3><div class="spacer"></div><span class="muted" style="font-size:12.5px">Pengguna mendaftar sendiri lewat halaman masuk → admin mengaktifkan &amp; memberi peran di sini.</span></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Email</th><th>Nama</th><th>Jabatan</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th></th></tr></thead><tbody id="u-body"><tr><td colspan="7" class="muted">Memuat…</td></tr></tbody></table></div>
        </div>

        <div class="card"><div class="card-h"><h3>Log aktivitas (200 terakhir)</h3></div>
          <div class="tbl-wrap" style="max-height:340px"><table class="tbl"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Detail</th></tr></thead><tbody id="l-body"></tbody></table></div>
        </div>
      </div>`;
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
  // Kolom: No | Sub Kegiatan | Indikator Sub Kegiatan | Kinerja Sub Kegiatan | (kolom E–G diabaikan) | No. RA | Rencana Aksi | Indikator RA | Target | DSSD
  EP.parseRenaksi = function (wb) {
    const name = wb.SheetNames.find((n) => /renaksi/i.test(n)) || wb.SheetNames[0];
    const ws = wb.Sheets[name], ref = XLSX.utils.decode_range(ws['!ref']);
    const cell = (r, c) => { const x = ws[XLSX.utils.encode_cell({ r, c })]; return x ? String(x.w != null ? x.w : x.v).trim() : ''; };
    let head = -1;
    for (let r = ref.s.r; r <= Math.min(ref.e.r, 15) && head < 0; r++) if (/sub\s*kegiatan/i.test(cell(r, 1)) && /rencana\s*aksi/i.test(cell(r, 8))) head = r;
    if (head < 0) throw new Error('Header tidak dikenali. Pastikan kolom B = "Sub Kegiatan" dan kolom I = "Rencana Aksi" seperti format RENAKSI.');
    const subs = []; let cur = null;
    for (let r = head + 1; r <= ref.e.r; r++) {
      const v = (c) => cell(r, c);
      if (v(1)) { cur = { nama: v(1), ind: v(2), kin: v(3), ras: [] }; subs.push(cur); }
      if (!cur) continue;
      if (v(8) || v(9)) cur.ras.push({ no: v(7), ra: v(8), ind: v(9), target: v(10), dssd: v(11) });
    }
    return { sheet: name, subs };
  };
  EP.importRenaksi = async function (file) {
    if (!file) return;
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const { sheet, subs } = EP.parseRenaksi(wb);
      const nRa = subs.reduce((a, s) => a + s.ras.length, 0);
      const N = EP.normName;
      const subMap = new Map(); EP.flat((n) => n.level === 'subkegiatan').forEach((n) => subMap.set(N(n.nomenklatur || EP.title(n)), n));
      const keg = EP.flat((n) => n.level === 'kegiatan');
      const mst = EP.state.master || [];
      subs.forEach((x) => {
        x.node = subMap.get(N(x.nama)) || null; x.kode = null; x.parent = null;
        const mm = mst.find((m) => m.level === 'subkegiatan' && N(m.nomenklatur) === N(x.nama));
        if (mm) { x.kode = mm.kode; const pk = mm.kode.split('.').slice(0, 5).join('.'); const kg = keg.find((k) => k.kode === pk); if (kg) x.parent = kg.id; }
      });
      const fresh = subs.filter((x) => !x.node), matched = subs.length - fresh.length;
      const opts = (sel) => `<option value="">— pilih kegiatan induk —</option>${keg.map((k) => `<option value="${k.id}"${sel === k.id ? ' selected' : ''}>${esc((k.kode || '') + ' – ' + (k.nomenklatur || ''))}</option>`).join('')}`;
      EP.modal({
        title: 'Impor RENAKSI (sub kegiatan, indikator, kinerja, rencana aksi)',
        body: `<p style="margin-top:0">Lembar <b>${esc(sheet)}</b>: <b>${subs.length}</b> sub kegiatan, <b>${nRa}</b> rencana aksi.</p>
          <div class="field"><label>Tahun target</label><select class="input" id="ri-y" style="max-width:160px">${EP.years().map((y) => `<option ${y === EP.state.year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
          <p class="muted" style="font-size:13px;line-height:1.5"><b>${matched}</b> sub kegiatan sudah ada: kinerja dan indikator sub kegiatan diperbarui, rencana aksi lamanya <b>diganti</b> dengan isi file.${fresh.length ? ` <b>${fresh.length}</b> belum ada: pilih kegiatan induknya di bawah (yang dikosongkan dilewati).` : ''}</p>
          ${fresh.length ? `<div style="max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table class="tbl" style="font-size:12.5px"><thead><tr><th>Sub kegiatan baru</th><th style="min-width:300px">Kegiatan induk</th></tr></thead><tbody>${fresh.map((x, i) => `<tr><td>${esc(x.nama)}${x.kode ? `<div class="muted">${esc(x.kode)}</div>` : ''}</td><td><select class="input ri-par" data-i="${i}">${opts(x.parent)}</select></td></tr>`).join('')}</tbody></table></div>` : ''}
          <div class="err" id="ri-err"></div>`,
        foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="ri-go">Impor</button>`,
        onMount: (m) => {
          m.el.querySelectorAll('.ri-par').forEach((sel) => sel.addEventListener('change', () => { fresh[+sel.dataset.i].parent = sel.value ? +sel.value : null; }));
          m.el.querySelector('#ri-go').onclick = async (ev) => {
            const btn = ev.target, tahun = m.el.querySelector('#ri-y').value;
            btn.disabled = true;
            try {
              const todo = subs.filter((x) => x.node || x.parent), skipped = subs.length - todo.length;
              if (!todo.length) throw new Error('Tidak ada sub kegiatan yang dapat diimpor. Pilih kegiatan induk untuk yang baru.');
              let i = 0; const items = [];
              for (const x of todo) {
                btn.textContent = `Menyimpan sub kegiatan ${++i}/${todo.length}…`;
                let node = x.node, id;
                if (node) {
                  id = node.id;
                  if (x.kin && x.kin !== node.kinerja) await EP.api('node_save', { id, level: node.level, parent_id: node.parent_id, kode: node.kode, nomenklatur: node.nomenklatur, kinerja: x.kin, pj: node.pj, pagu: node.pagu, urutan: node.urutan, catatan: node.catatan });
                } else {
                  const par = EP.model.byId.get(x.parent);
                  const r = await EP.api('node_save', { level: 'subkegiatan', parent_id: x.parent, kode: x.kode || '', nomenklatur: x.nama, kinerja: x.kin || x.nama, pagu: {}, urutan: par ? par.children.length + 1 : 1 });
                  id = r.id;
                }
                if (x.ind) {
                  const ex = node && node.inds.find((q) => N(q.nama) === N(x.ind));
                  if (ex) { if (ex.nama !== x.ind) await EP.api('ind_save', { id: ex.id, node_id: id, nama: x.ind, satuan: ex.satuan, jenis: ex.jenis, baseline: ex.baseline, targets: ex.targets || {}, formula: ex.formula, sumber_data: ex.sumber_data, urutan: ex.urutan }); }
                  else await EP.api('ind_save', { node_id: id, nama: x.ind, jenis: 'output', targets: {}, urutan: node ? node.inds.length + 1 : 1 });
                }
                items.push(Object.assign({}, x, { sid: id }));
              }
              btn.textContent = 'Menyimpan rencana aksi…';
              const r = await EP.api('import_renaksi', { tahun, subs: items.map((x) => Object.assign({}, x, { node: undefined })), ids: items.map((x) => x.sid) });
              m.close(); EP.tree.st.initDone = false;
              EP.toast(`Impor selesai: ${r.matched} sub kegiatan, ${r.ra} rencana aksi${skipped ? ` · ${skipped} dilewati` : ''}`);
              await EP.refresh();
            } catch (e) { m.el.querySelector('#ri-err').textContent = e.message; btn.disabled = false; btn.textContent = 'Impor'; await EP.refresh(); }
          };
        }
      });
    } catch (e) { EP.toast(e.message || 'Berkas tidak dapat dibaca.', true); }
  };
})();
