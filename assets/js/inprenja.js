/* Input Renja: entri tabel Renja tahun berjalan (pagu Renja, Renja-P, prakiraan maju, lokasi, sumber dana)
   untuk program, kegiatan, dan sub kegiatan. Perubahan tersimpan otomatis per sel. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const LV = ['program', 'kegiatan', 'subkegiatan'];
  const byKode = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id;
  const fmt = (v) => (v ? Math.round(+v).toLocaleString('id-ID') : '');
  const num = (s) => Number(String(s == null ? '' : s).replace(/\D/g, '')) || 0;
  const Q = { q: '', prog: '' };
  let chain = Promise.resolve();
  const enqueue = (fn) => { chain = chain.then(fn).catch((er) => EP.toast(er.message || String(er), true)); return chain; };

  EP.views.inprenja = async function (view) {
    if (!EP.renjaReady()) return EP.sqlBox(view, 'Input Renja');
    const y = EP.state.year, y2 = (() => { const z = String(+y + 1); return EP.years().includes(z) ? z : null; })(), yP = y + 'P', ed = EP.canEdit();
    const isP = EP.state.per === 'P', keys = [y].concat(isP ? [yP] : []).concat(y2 ? [y2] : []);
    const kids = (n) => n.children.filter((c) => LV.includes(c.level)).sort(byKode);
    const progs = () => EP.flat((n) => n.level === 'program').sort(byKode);
    // salinan lokal nilai Renja tiap daun (null = belum diisi) agar akumulasi berubah saat mengetik
    const pr = new Map();
    EP.flat((n) => LV.includes(n.level) && EP.isLeaf(n)).forEach((n) => { const o = {}; keys.forEach((k) => { o[k] = EP.renjaVal(n, k); }); pr.set(n.id, o); });
    const eff = (n, k) => {
      if (EP.isLeaf(n)) { const v = (pr.get(n.id) || {})[k]; return v != null ? v : /P$/.test(k) ? eff(n, k.slice(0, -1)) : +(n.pagu && n.pagu[k]) || 0; }
      return kids(n).reduce((a, c) => a + eff(c, k), 0);
    };

    view.innerHTML = `
      <div class="md-stack" id="ipj-main">
        <div class="md-card">
          <div class="md-filter" style="padding-bottom:16px">
            <button class="md-btn ol" id="ipj-back">← Kembali</button>
            <select class="input ipr-fl" id="ipj-prog"></select>
            ${ed ? `<button class="md-btn" id="ipj-add" style="margin-left:auto">${EP.icon('plus')} Sub Kegiatan</button>` : ''}
          </div>
        </div>
        <div class="md-card md-tbl-card">
          <div class="sp-wrap ipr-wrap cr-off"><table class="sp-tbl ipr-tbl ipr-fit" id="ipj-tbl"></table></div>
        </div>
      </div>`;
    const $ = (s) => view.querySelector(s), tbl = $('#ipj-tbl');
    $('#ipj-prog').innerHTML = '<option value="">Semua program</option>' + progs().map((p) => `<option value="${p.id}"${String(Q.prog) === String(p.id) ? ' selected' : ''}>${esc((p.kode ? p.kode + ' ' : '') + (p.nomenklatur || EP.title(p)))}</option>`).join('');
    $('#ipj-back').onclick = () => { location.hash = '#/renja'; };

    const sel0 = () => EP.renjaSel(y);
    const hit = (n, q) => [n.kode, n.nomenklatur, n.kinerja, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q));
    const visible = (n, q, upHit) => { if (!q) return true; return hit(n, q) || upHit || kids(n).some((c) => visible(c, q, false)); };
    const val = (n, i, yy) => (yy && i && i.targets && i.targets[yy] != null ? String(i.targets[yy]) : '');

    let curSel = [];
    const sumAll = (fn) => curSel.reduce((a, p) => a + (fn(p) || 0), 0);
    const grand = () => {
      const set = (k, v) => { const c = tbl.querySelector('[data-gk="' + k + '"]'); if (c) c.textContent = fmt(v); };
      keys.forEach((k) => set(k, sumAll((p) => eff(p, k))));
    };
    const draw = () => {
      const q = Q.q.trim().toLowerCase();
      const nt = keys.length; // kolom nilai
      let h = `<thead><tr><th class="ipr-c1">Kode</th><th class="ipr-c2">Program/Kegiatan/<br>Sub Kegiatan</th><th>Indikator Kinerja</th><th>Satuan</th><th class="num">Renja ${y}</th>${isP ? `<th class="num">Renja-P ${y}</th>` : ''}${y2 ? `<th class="num">Prakiraan ${y2}</th>` : ''}<th>Lokasi</th><th>Sumber Dana</th><th class="ipj-x"></th></tr></thead><tbody>`;
      const nodeRows = (n, depth, upHit) => {
        if (!visible(n, q, upHit)) return '';
        const inds = n.inds.slice().sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id), L = Math.max(1, inds.length), leaf = EP.isLeaf(n), cls = 'ipr-' + n.level;
        const tgt = (i) => { const t = {}; t[y] = val(n, i, y); if (y2) t[y2] = val(n, i, y2); return keys.map((k) => `<td class="num">${esc(t[k] || '')}</td>`).join(''); };
        const txt = leaf ? `<td rowspan="${L + 1}"><textarea class="input ipr-txt" rows="2" data-nid="${n.id}" data-f="lokasi"${ed ? '' : ' readonly'}>${esc(n.lokasi || '')}</textarea></td><td rowspan="${L + 1}"><textarea class="input ipr-txt" rows="2" data-nid="${n.id}" data-f="sumber_dana" placeholder="APBD"${ed ? '' : ' readonly'}>${esc(n.sumber_dana || '')}</textarea></td>` : `<td rowspan="${L + 1}"></td><td rowspan="${L + 1}"></td>`;
        let out = '';
        for (let k = 0; k < L; k++) {
          const i = inds[k];
          out += `<tr class="${cls}">`
            + (k === 0 ? `<td rowspan="${L + 1}" class="ipr-c1 ipr-kode">${n.kode ? `<a href="#/master" class="ipr-kl" data-kode="${esc(n.kode)}" title="Buka di Master → Nomenklatur">${esc(n.kode)}</a>` : ''}</td><td rowspan="${L + 1}" class="ipr-c2" >${esc(n.nomenklatur || EP.title(n))}</td>` : '')
            + (i ? `<td>${esc(i.nama)}</td><td class="ipr-sat">${esc(i.satuan || '').replace(/\//g, '/<br>')}</td>${tgt(i)}`
              : `<td class="muted" colspan="${nt + 2}" style="font-style:italic">Belum ada indikator</td>`)
            + (k === 0 ? txt + (ed ? `<td rowspan="${L + 1}" class="ipj-x"><button class="ipj-del" data-del="${n.id}" title="Keluarkan dari Renja" aria-label="Keluarkan dari Renja">${EP.icon('trash')}</button></td>` : `<td rowspan="${L + 1}" class="ipj-x"></td>`) : '') + '</tr>';
        }
        // baris anggaran tepat di bawah target kinerja
        const cell = (k) => leaf
          ? `<td class="num"><input class="input mono num-r ipr-p" data-nid="${n.id}" data-k="${k}" inputmode="numeric" placeholder="${/P$/.test(k) ? '' : esc(fmt(+(n.pagu && n.pagu[k]) || 0))}" value="${fmt((pr.get(n.id) || {})[k])}"${ed ? '' : ' readonly'}></td>`
          : `<td class="num ipr-acc" data-acc="${n.id}|${k}">${fmt(eff(n, k))}</td>`;
        out += `<tr class="${cls} ipr-anggaran"><td colspan="2"><b>Anggaran (Rp)</b></td>${keys.map(cell).join('')}</tr>`;
        return out;
      };
      const sel0s = sel0(), sel = EP.flat((n) => n.level === 'subkegiatan' && sel0s.has(n.id) && (!Q.prog || EP.path(n).some((a) => String(a.id) === String(Q.prog)))).sort(byKode);
      h += sel.map((p) => nodeRows(p, 0, false)).join('') || `<tr><td colspan="${keys.length + 6}" class="muted" style="text-align:center;padding:18px">Belum ada sub kegiatan di Renja. Klik + Sub Kegiatan untuk menambahkan.</td></tr>`;
      tbl.innerHTML = h + '</tbody>';
      curSel = sel;
      tbl.insertAdjacentHTML('beforeend', `<tfoot><tr class="ipr-gt"><td colspan="4"><b>Total Anggaran (Rp)</b></td>${keys.map((k) => `<td class="num ipr-acc" data-gk="${k}"></td>`).join('')}<td colspan="3"></td></tr></tfoot>`);
      grand();
    };
    const recalc = () => { tbl.querySelectorAll('[data-acc]').forEach((td) => { const [id, k] = td.dataset.acc.split('|'); td.textContent = fmt(eff(EP.model.byId.get(+id), k)); }); grand(); };
    const nodePayload = (n, extra) => Object.assign({ id: n.id, level: n.level, parent_id: n.parent_id, kode: n.kode, nomenklatur: n.nomenklatur, kinerja: n.kinerja, pj: n.pj, pagu: n.pagu, urutan: n.urutan, catatan: n.catatan, lokasi: n.lokasi, sumber_dana: n.sumber_dana }, extra || {});
    const save = (nid, extraFn) => enqueue(async () => {
      const n = EP.model.byId.get(nid); if (!n) throw new Error('Data tidak ditemukan. Muat ulang halaman.');
      const prn = Object.assign({}, n.pagu_renja), ex = {}; extraFn(prn, ex);
      await EP.api('node_save', nodePayload(n, Object.assign({ pagu_renja: prn }, ex))); EP.toast('Tersimpan'); await EP.load();
    });
    if (ed) {
      tbl.addEventListener('input', (e) => {
        const el = e.target; if (!el.matches('.ipr-p')) return;
        const d = num(el.value); el.value = d ? d.toLocaleString('id-ID') : '';
        pr.get(+el.dataset.nid)[el.dataset.k] = el.value.trim() === '' ? null : d; recalc();
      });
      tbl.addEventListener('change', (e) => {
        const el = e.target;
        if (el.matches('.ipr-p')) { const k = el.dataset.k, v = el.value.trim(); save(+el.dataset.nid, (prn) => { if (v === '') delete prn[k]; else prn[k] = num(v); }); }
        else if (el.matches('.ipr-txt')) { const f = el.dataset.f, v = el.value; save(+el.dataset.nid, (prn, ex) => { ex[f] = v; }); }
      });
    }
    tbl.addEventListener('click', (e) => { const a = e.target.closest('a.ipr-kl'); if (!a) return; e.preventDefault(); EP.masterOpen = a.dataset.kode; EP.masterReturn = '#/inprenja'; location.hash = '#/master'; });
    $('#ipj-prog').onchange = (e) => { Q.prog = e.target.value; draw(); };
    const addDlg = () => {
      const cur = EP.renjaSel(y), cand = EP.flat((n) => n.level === 'subkegiatan' && !cur.has(n.id)).sort(byKode);
      const rowsH = cand.map((n) => { const pa = EP.path(n).filter((a) => a.level === 'program' || a.level === 'kegiatan').map((a) => a.kode).join(' › '); return `<label class="ipj-pk" data-t="${esc((n.kode + ' ' + (n.nomenklatur || '') + ' ' + pa).toLowerCase())}"><input type="checkbox" value="${n.id}"><span class="mono">${esc(n.kode || '')}</span><span>${esc(n.nomenklatur || EP.title(n))}</span></label>`; }).join('');
      // sub kegiatan dari Master yang belum ada di Renstra dan induk kegiatannya sudah ada
      const have = new Set(EP.flat((n) => n.level === 'subkegiatan').map((n) => n.kode)), keg = new Map(EP.flat((n) => n.level === 'kegiatan').map((n) => [n.kode, n]));
      const mc = (EP.state.master || []).filter((m) => m.level === 'subkegiatan' && m.kode && !have.has(m.kode) && keg.has(m.kode.slice(0, m.kode.lastIndexOf('.')))).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
      const mrowsH = mc.map((m, k) => `<label class="ipj-pk" data-t="${esc((m.kode + ' ' + (m.nomenklatur || '')).toLowerCase())}"><input type="checkbox" value="${k}"><span class="mono">${esc(m.kode)}</span><span>${esc(m.nomenklatur || '')}</span></label>`).join('');
      EP.modal({
        title: 'Tambah Sub Kegiatan ke Renja ' + y, size: 'lg',
        body: `<div class="field"><label>Sumber</label><select class="input" id="pk-mode"><option value="ada">Sub kegiatan yang sudah ada di Renstra</option><option value="baru">Sub kegiatan baru dari Master (otomatis ditambahkan ke Renstra)</option></select></div><input class="input" id="pk-q" placeholder="Cari kode / nama sub kegiatan" autocomplete="off" style="margin-bottom:10px"><div class="ipj-pklist" id="pk-l">${rowsH || '<p class="muted" style="padding:12px">Semua sub kegiatan Renstra sudah masuk Renja.</p>'}</div><div class="ipj-pklist" id="pk-m" style="display:none">${mrowsH || '<p class="muted" style="padding:12px">Tidak ada sub kegiatan baru di Master (induk kegiatannya harus sudah ada di Renstra).</p>'}</div><div class="err" id="pk-e"></div>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="pk-ok">Tambahkan</button>',
        onMount: (m) => {
          const q = (x) => m.el.querySelector(x), box = () => q('#pk-mode').value === 'baru' ? q('#pk-m') : q('#pk-l');
          const filt = () => { const v = q('#pk-q').value.trim().toLowerCase(); box().querySelectorAll('.ipj-pk').forEach((l) => { l.style.display = !v || l.dataset.t.includes(v) ? '' : 'none'; }); };
          q('#pk-q').oninput = filt;
          q('#pk-mode').onchange = () => { q('#pk-l').style.display = q('#pk-mode').value === 'baru' ? 'none' : ''; q('#pk-m').style.display = q('#pk-mode').value === 'baru' ? '' : 'none'; q('#pk-e').textContent = ''; filt(); };
          q('#pk-ok').onclick = () => enqueue(async () => {
            const baru = q('#pk-mode').value === 'baru', picks = [...box().querySelectorAll('input:checked')].map((c) => +c.value);
            if (!picks.length) { q('#pk-e').textContent = 'Pilih minimal satu sub kegiatan.'; return; }
            const nx = EP.renjaSel(y);
            if (!baru) { picks.forEach((id) => nx.add(id)); await EP.renjaSelSave(y, nx); m.close(); EP.toast(picks.length + ' sub kegiatan ditambahkan'); draw(); return; }
            q('#pk-ok').disabled = true;
            try {
              for (const idx of picks) {
                const mm = mc[idx], par = keg.get(mm.kode.slice(0, mm.kode.lastIndexOf('.')));
                const r = await EP.api('node_save', { level: 'subkegiatan', parent_id: par.id, kode: mm.kode, nomenklatur: mm.nomenklatur, kinerja: mm.nomenklatur, pj: mm.pj || '', pagu: {}, urutan: par.children.length + 1, catatan: '' });
                for (let k = 0; k < (mm.inds || []).length; k++) { const i = mm.inds[k]; await EP.api('ind_save', { node_id: r.id, nama: i.nama, satuan: i.satuan || '', jenis: i.jenis || null, formula: i.formula || '', baseline: '', targets: {}, urutan: k + 1 }); }
                nx.add(r.id);
              }
              await EP.renjaSelSave(y, nx); m.close(); EP.toast(picks.length + ' sub kegiatan baru ditambahkan ke Renstra dan Renja'); await EP.refresh();
            } catch (err) { q('#pk-e').textContent = err.message; q('#pk-ok').disabled = false; }
          });
        }
      });
    };
    if ($('#ipj-add')) $('#ipj-add').onclick = addDlg;
    tbl.addEventListener('click', (e) => {
      const b = e.target.closest('.ipj-del'); if (!b) return; e.preventDefault();
      const id = +b.dataset.del; enqueue(async () => { const nx = EP.renjaSel(y); nx.delete(id); await EP.renjaSelSave(y, nx); EP.toast('Dikeluarkan dari Renja'); draw(); });
    });
    draw();
    // satu gulir saja: gulir halaman dimatikan, tabel menggulir di dalam kartunya setinggi sisa layar
    const fit = () => {
      const w = view.querySelector('.ipr-wrap'); if (!w || !document.body.contains(w)) { window.removeEventListener('resize', fit); return; }
      const h = Math.max(240, window.innerHeight - w.getBoundingClientRect().top - 29);
      w.style.setProperty('max-height', h + 'px', 'important'); w.style.setProperty('overflow-y', 'auto', 'important');
    };
    window.addEventListener('resize', fit); fit(); setTimeout(fit, 300);
  };
})();
