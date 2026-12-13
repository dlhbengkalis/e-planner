/* e-planner — menu Kinerja (Evaluasi): penanggung jawab setiap IKU per tahun.
   Dipakai untuk menyaring isian RKT, Pengukuran Kinerja (LKjIP) dan dokumen Data SAKIP berbasis IKU
   sesuai pejabat yang dipilih saat cetak (Kepala Dinas: semua IKU). Tabel ep_iku_pj. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const G = (EP.state.ikuPj = EP.state.ikuPj || { map: new Map(), ok: false });
  async function loadPj() {
    try {
      const { data, error } = await EP.sb.from('ep_iku_pj').select('tahun,iku_id,pegawai_ids'); if (error) throw error;
      G.map = new Map((data || []).map((r) => [r.tahun + '|' + r.iku_id, (r.pegawai_ids || []).map(String)])); G.ok = true;
    } catch (_) { G.ok = false; }
  }
  if (EP.load && !EP.load._kinpj) { const base = EP.load; EP.load = async function () { const r = await base.apply(this, arguments); if (EP.sb) await loadPj(); return r; }; EP.load._kinpj = true; }
  const pegs = () => (EP.state.pegawai || []).filter((p) => p.aktif !== false && p.nama);
  const pjIds = (ikuId, y) => G.map.get(String(y) + '|' + ikuId) || [];
  // apakah IKU ditampilkan untuk pejabat ini (tanpa pejabat / Kepala Dinas: semua)
  EP.ikuPjKeep = (ikuId, y, pegId) => {
    if (!pegId) return true; const I = EP.pjInfo ? EP.pjInfo(pegId) : null; if (!I || I.kadis) return true;
    if (G.map.has(String(y) + '|' + ikuId)) return pjIds(ikuId, y).includes(String(pegId));
    // belum diatur di menu Kinerja: ikuti penanggung jawab sasaran/tujuan terkait di Cascading
    const k = EP.kin && EP.kin.K && (EP.kin.K.rows || []).find((x) => String(x.id) === String(ikuId)); if (!k || !EP.pjMatch) return false;
    const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const ind = EP.kin.indOf ? EP.kin.indOf(k) : null, byInd = ind && EP.model && EP.model.byId ? EP.model.byId.get(ind.node_id) : null;
    const nodes = byInd ? [byInd] : EP.flat((n) => ['sasaran', 'tujuan'].includes(n.level) && norm(EP.title(n)) === norm(k.sasaran));
    return nodes.some((n) => EP.path(n).some((x) => EP.pjMatch(x, pegId, y)));
  };

  const V = { q: '', jj: '' };
  const JJ = [['', 'Semua jenjang'], ['2', 'Eselon II (Kepala Dinas)'], ['3', 'Eselon III (Sekretaris / Kepala Bidang / UPT)'], ['4', 'Eselon IV (Kasubag / Kasi / lainnya)'], ['0', 'Belum ditentukan']];
  const CSS = `<style>
    .kp-wrap{max-height:calc(100vh - 220px);overflow:auto;border:1px solid #E5E7EB;border-radius:10px}
    table.kp-t{border-collapse:collapse;width:100%;font-size:13px}
    .kp-t th{position:sticky;top:0;z-index:2;background:#F9FAFB;color:#475569;font-weight:600;font-size:12.5px;text-align:left;padding:5px 8px;border:1px solid #E5E7EB}
    .kp-t td{border:1px solid #E5E7EB;padding:4px 8px;vertical-align:top;background:#fff}
    .kp-t tr.g td{background:#F3F7EC;font-weight:600;color:#365314}
    .kp-t td.c{text-align:center;white-space:nowrap}.kp-t td.k{white-space:nowrap;color:#475569}
    .kp-pj{display:flex;flex-wrap:wrap;gap:4px;align-items:center;min-height:22px}
    .kp-chip{background:#EEF4FF;color:#1D4ED8;border-radius:999px;padding:1px 9px;font-size:12px}
    .kp-none{color:#B45309;font-size:12px}.kp-ed{cursor:pointer}.kp-ed:hover{background:#F8FBFF}
    .kp-ls{max-height:52vh;overflow:auto;border:1px solid #E5E7EB;border-radius:8px;margin-top:8px}
    .kp-ls label{display:flex;gap:8px;align-items:flex-start;padding:6px 10px;border-bottom:1px solid #F1F5F9;font-size:13px;cursor:pointer}.kp-ls label:hover{background:#F8FAFC}
    .kp-ls small{display:block;color:#64748B;font-size:11.5px}
  </style>`;

  EP.views.kinpj = async function (view) {
    const ed = EP.canEdit(), y = String(EP.state.year);
    if (!G.ok) await loadPj();
    if (EP.kin && !EP.kin.K.ok) { view.innerHTML = '<div class="card card-b">Memuat IKU…</div>'; try { await EP.kin.loadK(); } catch (e) { view.innerHTML = `<div class="card card-b">${esc(e.message)}</div>`; return; } }
    const R = EP.ikuLatest ? EP.ikuLatest() : [];
    const tgt = (k) => (EP.kin && EP.kin.tgt ? EP.kin.tgt(k, y) : (k.target || {})[y]);
    const fmt = (v) => (v == null || v === '' ? '' : (EP.kin && EP.kin.nf ? EP.kin.nf(v) : String(v)));
    const P = pegs(), byId = new Map(P.map((p) => [String(p.id), p]));
    const qq = V.q.trim().toLowerCase();
    let body = '', grp = null, no = 0;
    const SEC = (t, n) => `<tr><td colspan="5" style="background:#5EBE92;color:#fff;font-weight:700;padding:6px 10px">${esc(t)} <span style="font-weight:400;opacity:.85">· ${n} indikator</span></td></tr>`;
    let ikuRows = '', nIku = 0;
    R.forEach((k) => {
      if (V.jj === '3' || V.jj === '4') return;
      if (V.jj) {
        const as = pjIds(k.id, y), js = as.map((i) => (EP.pjInfo ? (EP.pjInfo(i) || {}).jj : '')).filter(Boolean);
        let ok;
        if (V.jj === '0') ok = !js.length && !as.length;
        else if (as.length) ok = js.includes(V.jj);
        else ok = P.some((p) => { const I = EP.pjInfo ? EP.pjInfo(p.id) : null; return I && I.jj === V.jj && EP.ikuPjKeep && EP.ikuPjKeep(k.id, y, p.id); }); // belum diatur: ikuti Cascading
        if (!ok) return;
      }
      if (qq && ![k.kode, k.indikator, k.sasaran].some((x) => String(x || '').toLowerCase().includes(qq))) return;
      const g = (k.jenis === 'tujuan' ? 'Tujuan: ' : 'Sasaran: ') + (k.sasaran || '');
      if (g !== grp) { grp = g; body += `<tr class="g"><td colspan="5">${esc(g)}</td></tr>`; }
      no++;
      const ids = pjIds(k.id, y), chips = ids.map((i) => byId.get(i)).filter(Boolean).map((p) => `<span class="kp-chip" title="${esc(p.jabatan || '')}">${esc(p.nama)}${p.jabatan ? ` <small style="opacity:.7">· ${esc(p.jabatan)}</small>` : ''}</span>`).join('');
      body += `<tr><td class="k">${esc(k.kode || no + '.')}</td><td>${esc(k.indikator)}</td><td class="c">${esc(k.satuan || '')}</td><td class="c">${esc(fmt(tgt(k)))}</td>
        <td class="${ed ? 'kp-ed' : ''}" ${ed ? `data-pj="${k.id}" title="Klik untuk memilih penanggung jawab"` : ''}><div class="kp-pj">${chips || `<span class="kp-none">${ed ? 'belum ditentukan — klik untuk memilih' : '—'}</span>`}</div></td></tr>`;
    });
    if (body && !V.jj) body = SEC('Eselon II — Indikator Kinerja Utama (Tujuan / Sasaran)', no) + body;
    // Eselon III = Program (outcome); Eselon IV = Kegiatan & Sub Kegiatan — dari Cascading
    const nodeSec = (title, levels) => {
      const nodes = (EP.model ? EP.flat((n) => levels.includes(n.level) && n.inds && n.inds.length) : []);
      let h = '', cnt = 0;
      nodes.forEach((n) => {
        const nmN = EP.hasNomenklatur && EP.hasNomenklatur(n.level) ? (n.nomenklatur || n.kinerja || '') : (n.kinerja || '');
        const pgS = n.level === 'subkegiatan' && EP.raPJPeg ? EP.raPJPeg(n, y) : null;
        const pj = pgS ? [pgS.nama] : String(n.pj || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        if (V.jj === '0' && pj.length) return;
        if (qq && ![n.kode, nmN, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(qq))) return;
        const kd = EP.kodeShort ? EP.kodeShort(n) : (n.kode || '');
        h += `<tr class="g"><td colspan="5">${esc(({ program: 'Program', kegiatan: 'Kegiatan', subkegiatan: 'Sub Kegiatan' })[n.level] || '')}: <span class="muted">${esc(kd)}</span> ${esc(nmN)}</td></tr>`;
        n.inds.forEach((i) => {
          cnt++;
          h += `<tr><td class="k">${esc(kd)}</td><td>${esc(i.nama)}</td><td class="c">${esc(i.satuan || '')}</td><td class="c">${esc(fmt((i.targets || {})[y]))}</td><td><div class="kp-pj">${pj.map((x) => `<span class="kp-chip">${esc(x)}</span>`).join('') || '<span class="kp-none">belum ditentukan (atur di Cascading)</span>'}</div></td></tr>`;
        });
      });
      return h ? SEC(title, cnt) + h : '';
    };
    if (!V.jj || V.jj === '3' || V.jj === '0') body += nodeSec('Eselon III — Kinerja Program (Sekretaris / Kepala Bidang / UPT)', ['program']);
    if (!V.jj || V.jj === '4' || V.jj === '0') body += nodeSec('Eselon IV — Kinerja Kegiatan & Sub Kegiatan (Kasubag / Kasi)', ['kegiatan', 'subkegiatan']);
    view.innerHTML = CSS + `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Kinerja <span class="muted" style="font-weight:400;font-size:13px">· Kinerja semua jenjang jabatan · tahun ${esc(y)}</span></h3><div class="spacer"></div>
        <select class="input" id="kp-jj" style="width:auto;height:34px">${JJ.map((o) => `<option value="${o[0]}"${V.jj === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>
        <input class="input" id="kp-q" style="width:280px;height:34px" placeholder="Cari indikator / sasaran" value="${esc(V.q)}"></div>
      <div class="card-b"><p class="muted" style="margin:0 0 10px;font-size:12.5px">Kinerja setiap jenjang: Eselon II (IKU tujuan/sasaran), Eselon III (indikator program), Eselon IV (indikator kegiatan & sub kegiatan). Penanggung jawab IKU diatur di sini (klik kolom); penanggung jawab program/kegiatan/sub kegiatan diatur di Cascading. Isian RKT dan Pengukuran Kinerja (LKjIP) saat dicetak hanya memuat kinerja milik pejabat yang dipilih.</p>
      <div class="kp-wrap"><table class="kp-t"><thead><tr><th style="width:80px">Kode</th><th>Indikator Kinerja</th><th style="width:90px;text-align:center">Satuan</th><th style="width:90px;text-align:center">Target ${esc(y)}</th><th style="width:34%">Penanggung Jawab</th></tr></thead>
      <tbody>${body || `<tr><td colspan="5" class="muted" style="text-align:center;padding:14px">${R.length ? 'Tidak ada IKU pada jenjang/pencarian ini. Tentukan penanggung jawab IKU dengan klik kolom Penanggung Jawab, atau pilih "Semua jenjang".' : 'Belum ada IKU periode terbaru di Master IKU/IKK.'}</td></tr>`}</tbody></table></div></div></div>`;
    view.querySelector('#kp-jj').onchange = (e) => { V.jj = e.target.value; EP.views.kinpj(view); };
    let tq; view.querySelector('#kp-q').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { V.q = e.target.value; EP.views.kinpj(view); const i = view.querySelector('#kp-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); };
    if (!ed) return;
    view.querySelector('.kp-t').addEventListener('click', (e) => {
      const td = e.target.closest('[data-pj]'); if (!td) return;
      const k = R.find((x) => String(x.id) === td.dataset.pj); if (!k) return;
      const cur = new Set(pjIds(k.id, y));
      const m = EP.modal({ title: 'Penanggung Jawab IKU', size: 'sm',
        body: `<p class="muted" style="margin:0 0 8px;font-size:13px">${esc(k.kode || '')} ${esc(k.indikator)} · Tahun ${esc(y)}</p><input class="input" id="kp-f" placeholder="Cari nama / jabatan" style="width:100%">
          <div class="kp-ls">${P.map((p) => `<label data-s="${esc(((p.nama || '') + ' ' + (p.jabatan || '')).toLowerCase())}"><input type="checkbox" value="${p.id}"${cur.has(String(p.id)) ? ' checked' : ''}><span>${esc(p.nama)}<small>${esc(p.jabatan || '')}</small></span></label>`).join('')}</div>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="kp-sv">Simpan</button>' });
      m.el.querySelector('#kp-f').oninput = (ev) => { const s = ev.target.value.trim().toLowerCase(); m.el.querySelectorAll('.kp-ls label').forEach((l) => { l.style.display = !s || l.dataset.s.includes(s) ? '' : 'none'; }); };
      m.el.querySelector('#kp-sv').onclick = async () => {
        const ids = [...m.el.querySelectorAll('.kp-ls input:checked')].map((x) => +x.value);
        const { error } = await EP.sb.from('ep_iku_pj').upsert({ tahun: +y, iku_id: k.id, pegawai_ids: ids, updated_at: new Date().toISOString() });
        if (error) return EP.toast(error.message, true);
        G.map.set(y + '|' + k.id, ids.map(String)); m.close(); EP.toast('Penanggung jawab disimpan'); EP.views.kinpj(view);
      };
    });
  };
})();
