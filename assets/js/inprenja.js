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
            <div class="md-f ipr-sr"><input class="md-in" id="ipj-q" aria-label="Cari" placeholder="Cari kode / uraian / indikator" value="${esc(Q.q)}" autocomplete="off"></div>
          </div>
        </div>
        <div class="md-card md-tbl-card">
          <div class="sp-wrap ipr-wrap cr-off"><table class="sp-tbl ipr-tbl ipr-fit" id="ipj-tbl"></table></div>
        </div>
      </div>`;
    const $ = (s) => view.querySelector(s), tbl = $('#ipj-tbl');
    $('#ipj-prog').innerHTML = '<option value="">Semua program</option>' + progs().map((p) => `<option value="${p.id}"${String(Q.prog) === String(p.id) ? ' selected' : ''}>${esc((p.kode ? p.kode + ' ' : '') + (p.nomenklatur || EP.title(p)))}</option>`).join('');
    $('#ipj-back').onclick = () => { location.hash = '#/renja'; };

    const hit = (n, q) => [n.kode, n.nomenklatur, n.kinerja, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q));
    const visible = (n, q, upHit) => { if (!q) return true; return hit(n, q) || upHit || kids(n).some((c) => visible(c, q, false)); };
    const val = (n, i, yy) => (yy && i && i.targets && i.targets[yy] != null ? String(i.targets[yy]) : '');

    let curSel = [];
    const sumAll = (fn) => curSel.reduce((a, p) => a + (fn(p) || 0), 0);
    const grand = () => {
      const set = (k, v) => { const c = tbl.querySelector('[data-gk="' + k + '"]'); if (c) c.textContent = fmt(v); };
      set('acuan', sumAll((p) => p.paguTotal[y] || 0)); keys.forEach((k) => set(k, sumAll((p) => eff(p, k))));
    };
    const draw = () => {
      const q = Q.q.trim().toLowerCase();
      const nt = keys.length + 1; // kolom nilai: acuan + keys
      let h = `<thead><tr><th class="ipr-c1">Kode</th><th class="ipr-c2">Program/Kegiatan/<br>Sub Kegiatan</th><th>Indikator Kinerja</th><th>Satuan</th><th class="num">Renstra ${y} (acuan)</th><th class="num">Renja ${y}</th>${isP ? `<th class="num">Renja-P ${y}</th>` : ''}${y2 ? `<th class="num">Prakiraan ${y2}</th>` : ''}<th>Lokasi</th><th>Sumber Dana</th></tr></thead><tbody>`;
      const nodeRows = (n, depth, upHit) => {
        if (!visible(n, q, upHit)) return '';
        const inds = n.inds.slice().sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id), L = Math.max(1, inds.length), leaf = EP.isLeaf(n), cls = 'ipr-' + n.level;
        const tgt = (i) => { const t = {}; t[y] = val(n, i, y); if (y2) t[y2] = val(n, i, y2); return `<td class="num"></td>` + keys.map((k) => `<td class="num">${esc(t[k] || '')}</td>`).join(''); };
        const txt = leaf ? `<td rowspan="${L + 1}"><input class="input ipr-txt" data-nid="${n.id}" data-f="lokasi" value="${esc(n.lokasi || '')}"${ed ? '' : ' readonly'}></td><td rowspan="${L + 1}"><input class="input ipr-txt" data-nid="${n.id}" data-f="sumber_dana" placeholder="APBD" value="${esc(n.sumber_dana || '')}"${ed ? '' : ' readonly'}></td>` : `<td rowspan="${L + 1}"></td><td rowspan="${L + 1}"></td>`;
        let out = '';
        for (let k = 0; k < L; k++) {
          const i = inds[k];
          out += `<tr class="${cls}">`
            + (k === 0 ? `<td rowspan="${L + 1}" class="ipr-c1 ipr-kode">${n.kode ? `<a href="#/master" class="ipr-kl" data-kode="${esc(n.kode)}" title="Buka di Master → Nomenklatur">${esc(n.kode)}</a>` : ''}</td><td rowspan="${L + 1}" class="ipr-c2" >${esc(n.nomenklatur || EP.title(n))}</td>` : '')
            + (i ? `<td>${esc(i.nama)}</td><td class="ipr-sat">${esc(i.satuan || '').replace(/\//g, '/<br>')}</td>${tgt(i)}`
              : `<td class="muted" colspan="${nt + 2}" style="font-style:italic">Belum ada indikator</td>`)
            + (k === 0 ? txt : '') + '</tr>';
        }
        // baris anggaran tepat di bawah target kinerja
        const cell = (k) => leaf
          ? `<td class="num"><input class="input mono num-r ipr-p" data-nid="${n.id}" data-k="${k}" inputmode="numeric" placeholder="${/P$/.test(k) ? '' : esc(fmt(+(n.pagu && n.pagu[k]) || 0))}" value="${fmt((pr.get(n.id) || {})[k])}"${ed ? '' : ' readonly'}></td>`
          : `<td class="num ipr-acc" data-acc="${n.id}|${k}">${fmt(eff(n, k))}</td>`;
        out += `<tr class="${cls} ipr-anggaran"><td colspan="2"><b>Anggaran (Rp)</b></td><td class="num ipr-acc">${fmt(n.paguTotal[y] || 0)}</td>${keys.map(cell).join('')}</tr>`;
        const me = q ? hit(n, q) || upHit : false;
        return out + kids(n).map((c) => nodeRows(c, depth + 1, me)).join('');
      };
      const sel = Q.prog ? progs().filter((p) => String(p.id) === String(Q.prog)) : progs();
      h += sel.map((p) => nodeRows(p, 0, false)).join('') || `<tr><td colspan="${keys.length + 7}" class="muted" style="text-align:center;padding:18px">Tidak ada data.</td></tr>`;
      tbl.innerHTML = h + '</tbody>';
      curSel = sel;
      tbl.insertAdjacentHTML('beforeend', `<tfoot><tr class="ipr-gt"><td colspan="4"><b>Total Anggaran (Rp)</b></td><td class="num ipr-acc" data-gk="acuan"></td>${keys.map((k) => `<td class="num ipr-acc" data-gk="${k}"></td>`).join('')}<td colspan="2"></td></tr></tfoot>`);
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
    $('#ipj-q').oninput = (e) => { Q.q = e.target.value; draw(); };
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
