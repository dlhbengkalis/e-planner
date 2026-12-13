/* Input Renstra: entri tabel Renstra (program → kegiatan → sub kegiatan) lengkap dengan
   baseline, target 2026–2030 dan anggaran 2026–2030. Perubahan tersimpan otomatis per sel. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const LV = ['program', 'kegiatan', 'subkegiatan'];
  const byKode = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id;
  const fmt = (v) => (v ? Math.round(+v).toLocaleString('id-ID') : '');
  const num = (s) => Number(EP.parseNum(s)) || 0;
  const Q = { q: '', prog: '' };
  let chain = Promise.resolve();
  const enqueue = (fn) => { chain = chain.then(fn).catch((er) => EP.toast(er.message || String(er), true)); return chain; };

  EP.views.inprenstra = function (view) {
    const years = EP.years(), ed = EP.canEdit();
    const kids = (n) => n.children.filter((c) => LV.includes(c.level)).sort(byKode);
    const progs = () => EP.flat((n) => n.level === 'program').sort(byKode);
    const subsOf = (n) => (n.level === 'subkegiatan' ? [n] : kids(n).flatMap(subsOf));
    // nilai anggaran sub kegiatan (dapat berubah saat diketik)
    const val = new Map();
    EP.flat((n) => n.level === 'subkegiatan').forEach((n) => { const o = {}; years.forEach((y) => { o[y] = Number(n.pagu && n.pagu[y]) || 0; }); val.set(n.id, o); });
    const accOf = (n, y) => subsOf(n).reduce((a, s) => a + ((val.get(s.id) || {})[y] || 0), 0);

    view.innerHTML = `
      <div class="md-stack" id="ipr-main">
        <div class="md-card">
          <div class="md-filter" style="padding-bottom:16px">
            <button class="md-btn ol" id="ipr-back">← Kembali</button>
            <select class="input ipr-fl" id="ipr-prog"></select>
            <div class="md-f ipr-sr"><input class="md-in" id="ipr-q" aria-label="Cari" placeholder="Cari kode / nomenklatur / indikator" value="${esc(Q.q)}" autocomplete="off"></div>
          </div>
        </div>
        <div class="md-card md-tbl-card">
          <div class="sp-wrap ipr-wrap cr-off"><table class="sp-tbl ipr-tbl ipr-fit" id="ipr-tbl"></table></div>
        </div>
      </div>`;
    const $ = (s) => view.querySelector(s), tbl = $('#ipr-tbl');

    $('#ipr-prog').innerHTML = '<option value="">Semua program</option>' + progs().map((p) => `<option value="${p.id}"${String(Q.prog) === String(p.id) ? ' selected' : ''}>${esc((p.kode ? p.kode + ' ' : '') + (p.nomenklatur || EP.title(p)))}</option>`).join('');
    $('#ipr-back').onclick = () => { location.hash = '#/matrik'; };

    const hit = (n, q) => [n.kode, n.nomenklatur, n.kinerja, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q));
    // simpul tampil bila cocok sendiri, induknya cocok, atau ada turunan yang cocok
    const visible = (n, q, upHit) => { if (!q) return true; const me = hit(n, q); return me || upHit || kids(n).some((c) => visible(c, q, false)); };

    const totT = (ind, vals) => {
      const xs = vals.map((v) => parseFloat(String(v == null ? '' : v).replace(/\./g, '').replace(',', '.'))).filter((x) => !isNaN(x)); if (!xs.length) return '';
      const r = (ind.metode || EP.metodeOf(ind)) === 'Kumulatif' ? xs.reduce((a, b) => a + b, 0) : xs[xs.length - 1];
      return r.toLocaleString('id-ID', { maximumFractionDigits: 2 });
    };
    const draw = () => {
      const q = Q.q.trim().toLowerCase(); let nRows = 0;
      let h = `<thead><tr><th class="ipr-c1">Kode</th><th class="ipr-c2">Program / Kegiatan / Sub Kegiatan</th><th>Indikator Kinerja</th><th>Satuan</th><th class="num">Baseline</th>${years.map((y) => `<th class="num">Target ${y}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>`;
      const nodeRows = (n, depth, upHit) => {
        if (!visible(n, q, upHit)) return '';
        const inds = n.inds.slice().sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id), L = Math.max(1, inds.length), sub = n.level === 'subkegiatan';
        const cls = 'ipr-' + n.level;
        let out = '';
        for (let k = 0; k < L; k++) {
          const i = inds[k];
          out += `<tr class="${cls}" data-nid="${n.id}"${i ? ` data-iid="${i.id}"` : ''}>`
            + (k === 0 ? `<td rowspan="${L + 1}" class="ipr-c1 ipr-kode">${n.kode ? `<a href="#/master" class="ipr-kl" data-kode="${esc(n.kode)}" title="Buka di Master → Nomenklatur">${esc(n.kode)}</a>` : ''}</td><td rowspan="${L + 1}" class="ipr-c2" >${esc(n.nomenklatur || EP.title(n))}</td>` : '')
            + (i
              ? `<td>${esc(i.nama)}</td><td class="ipr-sat">${esc(i.satuan || '').replace(/\//g, '/<br>')}</td><td class="num"><input class="input mono num-r" data-b="1" value="${esc(i.baseline || '')}"${ed ? '' : ' readonly'}></td>${years.map((y) => `<td class="num"><input class="input mono num-r" data-t="${y}" value="${esc((i.targets && i.targets[y]) || '')}"${ed ? '' : ' readonly'}></td>`).join('')}<td class="num ipr-acc" data-itot="1">${esc(totT(i, years.map((y) => i.targets && i.targets[y])))}</td>`
              : `<td class="muted" colspan="${years.length + 4}" style="font-style:italic">Belum ada indikator (tambahkan di Master → Nomenklatur)</td>`)
            + '</tr>';
        }
        // baris anggaran tepat di bawah target kinerja
        out += `<tr class="${cls} ipr-anggaran"><td colspan="2"><b>Anggaran (Rp)</b></td><td class="num"></td>`
          + years.map((y) => sub
            ? `<td class="num"><input class="input mono num-r ipr-p" data-nid="${n.id}" data-p="${y}" inputmode="numeric" value="${fmt(val.get(n.id)[y])}"${ed ? '' : ' readonly'}></td>`
            : `<td class="num ipr-acc" data-acc="${n.id}|${y}">${fmt(accOf(n, y))}</td>`).join('')
          + `<td class="num ipr-acc ipr-tot" data-tot="${n.id}">${fmt(years.reduce((a, y) => a + (sub ? val.get(n.id)[y] : accOf(n, y)), 0))}</td></tr>`;
        nRows++;
        const me = q ? hit(n, q) || upHit : false;
        return out + kids(n).map((c) => nodeRows(c, depth + 1, me)).join('');
      };
      const sel = Q.prog ? progs().filter((p) => String(p.id) === String(Q.prog)) : progs();
      h += sel.map((p) => nodeRows(p, 0, false)).join('') || `<tr><td colspan="${years.length + 6}" class="muted" style="text-align:center;padding:18px">Tidak ada data.</td></tr>`;
      tbl.innerHTML = h + '</tbody>';
      curSel = sel;
      tbl.insertAdjacentHTML('beforeend', `<tfoot><tr class="ipr-gt"><td colspan="5"><b>Total Anggaran (Rp)</b></td><td></td>${years.map((y) => `<td class="num ipr-acc" data-gy="${y}"></td>`).join('')}<td class="num ipr-acc" data-gt="1"></td></tr></tfoot>`);
      grand();
    };

    let curSel = [];
    const grand = () => { let g = 0; years.forEach((y) => { const v = curSel.reduce((a, p) => a + (accOf(p, y) || 0), 0); g += v; const c = tbl.querySelector('[data-gy="' + y + '"]'); if (c) c.textContent = fmt(v); }); const c = tbl.querySelector('[data-gt]'); if (c) c.textContent = fmt(g); };
    // perbarui sel akumulasi program/kegiatan dan total setelah angka sub kegiatan berubah
    const recalc = () => {
      tbl.querySelectorAll('[data-acc]').forEach((td) => { const [id, y] = td.dataset.acc.split('|'); td.textContent = fmt(accOf(EP.model.byId.get(+id), y)); });
      grand();
      tbl.querySelectorAll('[data-tot]').forEach((td) => { const n = EP.model.byId.get(+td.dataset.tot); td.textContent = fmt(years.reduce((a, y) => a + (n.level === 'subkegiatan' ? (val.get(n.id) || {})[y] || 0 : accOf(n, y)), 0)); });
    };

    const nodePayload = (n, extra) => Object.assign({ id: n.id, level: n.level, parent_id: n.parent_id, kode: n.kode, nomenklatur: n.nomenklatur, kinerja: n.kinerja, pj: n.pj, pagu: n.pagu, urutan: n.urutan, catatan: n.catatan }, extra || {});
    const saveInd = (nid, iid, mut) => enqueue(async () => {
      const n = EP.model.byId.get(nid), i = n && n.inds.find((x) => x.id === iid); if (!i) throw new Error('Indikator tidak ditemukan. Muat ulang halaman.');
      const o = Object.assign({}, i, { node_id: nid, targets: Object.assign({}, i.targets) }); mut(o);
      await EP.api('ind_save', o); EP.toast('Tersimpan'); await EP.load();
    });
    const savePagu = (nid, y) => enqueue(async () => {
      const n = EP.model.byId.get(nid); if (!n) throw new Error('Sub kegiatan tidak ditemukan. Muat ulang halaman.');
      const pagu = Object.assign({}, n.pagu); pagu[y] = (val.get(nid) || {})[y] || 0;
      await EP.api('node_save', nodePayload(n, { pagu })); EP.toast('Tersimpan'); await EP.load();
    });

    if (ed) {
      tbl.addEventListener('input', (e) => {
        const el = e.target; if (!el.matches('.ipr-p')) return;
        const d = num(el.value); el.value = d ? d.toLocaleString('id-ID') : '';
        val.get(+el.dataset.nid)[el.dataset.p] = d; recalc();
      });
      tbl.addEventListener('change', (e) => {
        const el = e.target, tr = el.closest('tr'); if (!tr) return;
        if (el.matches('.ipr-p')) { savePagu(+el.dataset.nid, el.dataset.p); return; }
        if (!tr.dataset.iid) return;
        const v = el.value.trim();
        if (el.matches('[data-t]')) { const ii = (EP.model.byId.get(+tr.dataset.nid).inds.find((x) => x.id === +tr.dataset.iid)) || {}; const c = tr.querySelector('[data-itot]'); if (c) c.textContent = totT(ii, [...tr.querySelectorAll('[data-t]')].map((x) => x.value)); }
        if (el.matches('[data-b]')) saveInd(+tr.dataset.nid, +tr.dataset.iid, (o) => { o.baseline = v; });
        else if (el.matches('[data-t]')) saveInd(+tr.dataset.nid, +tr.dataset.iid, (o) => { o.targets[el.dataset.t] = v; });
      });
    }
    tbl.addEventListener('click', (e) => { const a = e.target.closest('a.ipr-kl'); if (!a) return; e.preventDefault(); EP.masterOpen = a.dataset.kode; EP.masterReturn = '#/inprenstra'; location.hash = '#/master'; });
    $('#ipr-prog').onchange = (e) => { Q.prog = e.target.value; draw(); };
    $('#ipr-q').oninput = (e) => { Q.q = e.target.value; draw(); };
    draw();
    // satu gulir saja: gulir halaman dimatikan, tabel menggulir di dalam kartunya setinggi sisa layar
    const fit = () => {
      const w = view.querySelector('.ipr-wrap'); if (!w || !document.body.contains(w)) { window.removeEventListener('resize', fit); return; }
      const h = Math.max(240, window.innerHeight - w.getBoundingClientRect().top - 72);
      w.style.setProperty('max-height', h + 'px', 'important'); w.style.setProperty('overflow-y', 'auto', 'important');
    };
    window.addEventListener('resize', fit); fit(); setTimeout(fit, 300);
  };
})();
