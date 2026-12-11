/* e-planner — Pengukuran Kinerja IKK (LPPD Tabel 10: outcome & output) dan cetak LPPD Tabel 3.1.
   Memakai perhitungan dari kinerja.js (EP.kin). Data isian Tabel 3.1 per sub kegiatan: tabel ep_lppd. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const KN = () => EP.kin;
  const ikks = (y) => KN().active(y).filter((k) => k.kategori === 'IKK');
  // urutan: outcome diikuti output-outputnya
  const ordered = (y) => {
    const L = ikks(y), outc = L.filter((k) => k.ikk_level !== 'output' || !L.some((o) => o.kode === k.induk));
    const res = [];
    outc.forEach((o, i) => { res.push({ k: o, no: String(i + 1), lv: 0 }); L.filter((x) => x.ikk_level === 'output' && x.induk === o.kode).forEach((x, j) => res.push({ k: x, no: String.fromCharCode(97 + j) + ')', lv: 1 })); });
    return res;
  };
  const nil = (k, y) => ((k.nilai || {})[y] || {});
  const rumus = (k) => (k.pembilang && k.penyebut ? `${esc(k.pembilang)}<div class="kq-div">÷</div>${esc(k.penyebut)}` : esc(k.formula || '-'));
  const CSS = `<style>
  .kq-tbl td{vertical-align:top}.kq-tbl td.r .m{font-size:10.5px;color:var(--muted)}.kq-tbl tr.o td{background:#F7F3FC}.kq-tbl tr.o td.ind b{font-size:13.5px}
  .kq-tbl tr.p td.ind{padding-left:30px}.kq-tbl .no{color:var(--muted);font-weight:600;width:34px}
  .kq-tbl .rm{font-size:11.5px;color:var(--ink-2);max-width:300px;line-height:1.4}.kq-div{color:var(--muted);font-size:10px;text-align:center;border-top:1px solid var(--line-2);margin:2px 0}
  </style>`;

  /* ---------- blok di menu Kinerja ---------- */
  EP.kinIkk = function (box, y, ed, redraw, openPanel) {
    if (!box || !EP.kin) return;
    const K = KN(), rows = ordered(y);
    const body = rows.map(({ k, no, lv }) => {
      const T = K.tgtSrc(k, y), R = K.realSrc(k, y), n = nil(k, y), na = K.num(n.a), nb = K.num(n.b), ab = na != null || nb != null;
      const c = ab ? (nb ? (na / nb) * 100 : null) : K.cap(k, y);
      const tv = ab ? K.nf(nb) : K.nf(T.v), rv = ab ? K.nf(na) : R.v == null ? '-' : K.nf(R.v);
      return `<tr class="${lv ? 'p' : 'o'}"><td class="no">${esc(no)}</td><td class="ind">${lv ? '' : '<b>'}${esc(k.indikator)}${lv ? '' : '</b>'}<div class="m">${esc(k.kode)} · ${lv ? 'Output' : 'Outcome'} · ${esc(k.satuan || '')}${R.src === 'Rumus' ? ' · dihitung a ÷ b' : R.src === 'Komposit' ? ' · dihitung dari komponen' : ''}</div></td>
        <td class="rm">${rumus(k)}</td><td class="r">${tv}${ab ? '<div class="m">b</div>' : ''}</td><td class="r"><b>${rv}</b>${ab ? '<div class="m">a</div>' : ''}</td>
        <td class="r" style="min-width:110px"><b>${K.pf(c)}</b>${c != null ? K.bar(c) : ''}</td>
        <td class="c" style="white-space:nowrap"><button class="sp-ab" data-an="${k.id}" title="Analisis capaian">${EP.icon('eye')}</button>${ed ? `<button class="sp-ab" data-kq="${k.id}" title="Edit nilai ${esc(y)}">${EP.icon('edit')}</button>` : ''}</td></tr>`;
    }).join('');
    box.innerHTML = `${CSS}<div class="md-card" style="margin-top:16px"><div class="sp-bar"><b style="font-size:16px">Pengukuran Kinerja IKK Tahun ${esc(y)}</b><div class="grow" style="flex:1"></div>
        <button class="md-btn" id="kq-prt">${EP.icon('print')} Cetak IKK</button><button class="md-btn" id="kq-t31">${EP.icon('print')} Tabel 3.1</button>${ed ? `<button class="md-btn" id="kq-lp">${EP.icon('edit')} Data Tabel 3.1</button><button class="md-btn pri" id="kq-add">${EP.icon('plus')} IKK</button>` : ''}</div>
      <div class="sp-wrap" style="margin:0 20px 16px"><table class="sp-tbl kn-tbl kq-tbl"><thead><tr><th>No</th><th>IKK Outcome / Output</th><th>Rumus (a ÷ b)</th><th class="r">Target</th><th class="r">Realisasi</th><th class="r">Capaian</th><th></th></tr></thead>
        <tbody>${body || `<tr><td colspan="7" class="re-empty">Belum ada IKK yang berlaku tahun ${esc(y)}.</td></tr>`}</tbody></table></div>
      <p class="muted" style="font-size:12px;margin:-6px 20px 16px">IKK mengikuti LPPD (Tabel 10: IKK outcome &amp; output). Untuk IKK berumus, target = b (penyebut), realisasi = a (pembilang) dan capaian = a ÷ b × 100%; IKK indeks: capaian = realisasi ÷ target. IKLH dihitung dari komponennya (IKA, IKU, IKL). IKK tidak masuk rata-rata capaian IKU.</p></div>`;
    const $ = (s) => box.querySelector(s);
    $('#kq-prt').onclick = () => EP.cetakPreview && EP.cetakPreview('ikk');
    $('#kq-t31').onclick = () => EP.cetakPreview && EP.cetakPreview('tabel31');
    if (ed) {
      $('#kq-add').onclick = () => K.ikuForm(null, redraw, { kategori: 'IKK', kode: 'IKK.', berlaku_dari: 2025, berlaku_sampai: 2030 });
      $('#kq-lp').onclick = () => editLppd(y, null, redraw);
    }
    box.querySelector('tbody').addEventListener('click', (e) => {
      const a = e.target.closest('[data-an]'), b = e.target.closest('[data-kq]');
      if (a) openPanel(+a.dataset.an);
      if (b) editIkk(K.K.rows.find((x) => x.id === +b.dataset.kq), y, redraw);
    });
  };

  function editIkk(k, y, after) {
    if (!k) return; const K = KN(), n = nil(k, y);
    const v = (x) => (x == null || x === '' ? '' : String(x).replace('.', ','));
    EP.modal({
      title: `${k.kode} · ${y}`, size: 'sm',
      body: `<p style="margin:0 0 10px;font-size:13px"><b>${esc(k.indikator)}</b> (${esc(k.satuan || '')})</p>
        <div class="field"><label>a — ${esc(k.pembilang || 'Pembilang')}</label><input class="input" id="kq-a" value="${v(n.a)}" inputmode="decimal"></div>
        <div class="field"><label>b — ${esc(k.penyebut || 'Penyebut')}</label><input class="input" id="kq-b" value="${v(n.b)}" inputmode="decimal"></div>
        <div class="field"><label>Realisasi ${esc(y)} <span class="muted">(kosongkan = dihitung a ÷ b × 100${Object.keys(k.komposit || {}).length ? ' / dari komponen' : ''})</span></label><input class="input" id="kq-r" value="${v((k.realisasi || {})[y])}" inputmode="decimal"></div>
        <div class="field"><label>Target ${esc(y)}</label><input class="input" id="kq-t" value="${v((k.target || {})[y])}" inputmode="decimal"></div>
        <div class="field"><label>Keterangan</label><input class="input" id="kq-k" value="${esc(n.ket || '')}"></div><div class="err" id="kq-e"></div>`,
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="kq-ok">Simpan</button>',
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        $('#kq-ok').onclick = async () => {
          const put = (o, val) => { const x = Object.assign({}, o || {}); if (val == null || val === '') delete x[y]; else x[y] = val; return x; };
          const a = K.num($('#kq-a').value), b = K.num($('#kq-b').value), ket = $('#kq-k').value.trim();
          const nv = a == null && b == null && !ket ? null : Object.assign({}, a != null ? { a } : {}, b != null ? { b } : {}, ket ? { ket } : {});
          try {
            await K.q(EP.sb.from('ep_iku').update({ nilai: put(k.nilai, nv), realisasi: put(k.realisasi, K.num($('#kq-r').value)), target: put(k.target, K.num($('#kq-t').value)), updated_at: new Date().toISOString() }).eq('id', k.id));
            m.close(); EP.toast('Nilai IKK tersimpan'); await K.loadK(); after && after();
          } catch (e) { $('#kq-e').textContent = e.message; }
        };
      }
    });
  }

  /* ---------- isian Tabel 3.1 per sub kegiatan (ep_lppd) ---------- */
  const lp = (y, id) => { const r = (KN().K.lppd || []).find((x) => +x.tahun === +y && +x.node_id === +id); return (r && r.d) || {}; };
  const subsY = (y) => EP.flat((n) => n.level === 'subkegiatan').filter((n) => KN().paguOf(n, y) > 0 || Object.keys(lp(y, n.id)).length);
  const pctIn = (v) => (v == null || v === '' ? '' : String(Math.round(+v * 10000) / 100).replace('.', ','));
  function editLppd(y, id, after) {
    const K = KN(), subs = subsY(y); if (!subs.length) return EP.toast('Belum ada sub kegiatan beranggaran tahun ' + y, true);
    let cur = id || subs[0].id;
    const form = (d) => `<div class="grid2"><div class="field"><label>Indikator keluaran</label><textarea class="input" id="lp-out" rows="2">${esc(d.out || '')}</textarea></div><div class="field"><label>Hasil (outcome sub kegiatan)</label><textarea class="input" id="lp-hasil" rows="2">${esc(d.hasil || '')}</textarea></div></div>
      <div class="grid3"><div class="field"><label>Target keluaran</label><input class="input" id="lp-tk" value="${esc(d.tk || '')}" placeholder="mis. 8 Dokumen"></div><div class="field"><label>Target hasil (%)</label><input class="input" id="lp-th" value="${pctIn(d.th)}" inputmode="decimal"></div><div></div></div>
      <div class="grid3"><div class="field"><label>Capaian keluaran</label><input class="input" id="lp-rk" value="${esc(d.rk || '')}"></div><div class="field"><label>Capaian keluaran (%)</label><input class="input" id="lp-pk" value="${pctIn(d.pk)}" inputmode="decimal"></div><div class="field"><label>Capaian hasil (%)</label><input class="input" id="lp-rh" value="${pctIn(d.rh)}" inputmode="decimal"></div></div>
      <div class="field"><label>Permasalahan</label><textarea class="input" id="lp-ms" rows="3">${esc(d.masalah || '')}</textarea></div>
      <div class="field"><label>Solusi</label><textarea class="input" id="lp-so" rows="3">${esc(d.solusi || '')}</textarea></div>
      <p class="muted" style="font-size:12px;margin:0">Anggaran &amp; realisasi (Rp) diambil otomatis dari Renja${K.pPer(y) ? '-P' : ''} dan menu Realisasi.</p>`;
    EP.modal({
      title: 'Data LPPD Tabel 3.1 · ' + y, size: 'lg',
      body: `<div class="field"><label>Sub kegiatan</label><select class="input" id="lp-sub">${subs.map((n) => `<option value="${n.id}"${n.id === cur ? ' selected' : ''}>${esc((n.kode || '') + ' ' + (n.nomenklatur || ''))}${Object.keys(lp(y, n.id)).length ? '' : ' (belum diisi)'}</option>`).join('')}</select></div><div id="lp-f">${form(lp(y, cur))}</div><div class="err" id="lp-e"></div>`,
      foot: '<button class="btn" data-close>Tutup</button><button class="btn primary" id="lp-ok">Simpan</button>',
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        $('#lp-sub').onchange = (e) => { cur = +e.target.value; $('#lp-f').innerHTML = form(lp(y, cur)); $('#lp-e').textContent = ''; };
        $('#lp-ok').onclick = async () => {
          const t = (s) => $(s).value.trim(), p = (s) => { const v = K.num($(s).value); return v == null ? null : v / 100; };
          const d = { out: t('#lp-out'), tk: t('#lp-tk'), hasil: t('#lp-hasil'), th: p('#lp-th'), rk: t('#lp-rk'), pk: p('#lp-pk'), rh: p('#lp-rh'), ph: null, masalah: t('#lp-ms'), solusi: t('#lp-so') };
          d.ph = d.rh != null && d.th ? d.rh / d.th : d.rh;
          try {
            await K.q(EP.sb.from('ep_lppd').upsert({ tahun: +y, node_id: cur, d, updated_at: new Date().toISOString() }));
            const L = K.K.lppd, i = L.findIndex((x) => +x.tahun === +y && +x.node_id === cur); if (i >= 0) L[i].d = d; else L.push({ tahun: +y, node_id: cur, d });
            EP.toast('Data Tabel 3.1 tersimpan'); const o = $('#lp-sub').selectedOptions[0]; if (o) o.textContent = o.textContent.replace(' (belum diisi)', '');
            after && after();
          } catch (e) { $('#lp-e').textContent = e.message; }
        };
      }
    });
  }

  /* ---------- dokumen cetak ---------- */
  const PCSS = '*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}h3,h4{text-align:center;margin:0 0 4px}h4{font-weight:400}table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #000;padding:3px 4px;vertical-align:top}th{background:#eee;text-align:center;vertical-align:middle}thead{display:table-header-group}.c{text-align:center}.r{text-align:right;white-space:nowrap}.b{font-weight:700}.ttd{margin:22px 0 0 64%;text-align:center;line-height:1.5;page-break-inside:avoid}';
  const ttd = () => { const s = EP.state.settings || {}; return `<div class="ttd">Bengkalis, ............................<br>Kepala ${esc(s.nama_instansi || 'Dinas Lingkungan Hidup Kabupaten Bengkalis')}<br><br><br><br><b><u>${esc(s.kepala_nama || '')}</u></b><br>${s.kepala_nip ? 'NIP. ' + esc(s.kepala_nip) : ''}</div>`; };
  const autoP = (auto) => (auto ? '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' : '');

  function docIkk(y, auto) {
    const K = KN(), st = EP.state.settings || {}, rows = ordered(y);
    const body = rows.map(({ k, no, lv }) => { const R = K.realSrc(k, y), n = nil(k, y), sat = k.satuan === '%' ? '%' : '';
      return `<tr${lv ? '' : ' class="b"'}><td class="c">${esc(no)}</td><td${lv ? ' style="padding-left:14px"' : ''}>${esc(k.indikator)}</td><td>${k.pembilang && k.penyebut ? `${esc(k.pembilang)}<hr style="border:0;border-top:1px solid #000;margin:2px 0">${esc(k.penyebut)}` : esc(k.formula || '-')}</td>
        <td class="r">${n.a != null || n.b != null ? `${K.nf(K.num(n.a))}<hr style="border:0;border-top:1px solid #000;margin:2px 0">${K.nf(K.num(n.b))}` : ''}</td><td class="r">${R.v == null ? '-' : K.nf(R.v) + sat}</td><td>${esc(n.ket || k.sumber || '')}</td></tr>`; }).join('');
    const titles = ['INDIKATOR KINERJA KUNCI (IKK) OUTCOME DAN OUTPUT TAHUN ' + y, st.nama_instansi || 'Dinas Lingkungan Hidup Kabupaten Bengkalis'];
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>IKK ${esc(y)}</title><style>@page{size:A4 portrait;margin:12mm}${PCSS}body{font-size:9pt}</style></head><body>
      <h3>${esc(titles[0])}</h3><h4>Urusan Lingkungan Hidup · ${esc(titles[1])}</h4>
      <table><thead><tr><th style="width:5%">No</th><th style="width:30%">IKK Outcome / Output</th><th>Rumus</th><th style="width:13%">Nilai (a ÷ b)</th><th style="width:10%">Capaian</th><th style="width:14%">Keterangan</th></tr></thead><tbody>${body || '<tr><td colspan="6" class="c">Belum ada IKK.</td></tr>'}</tbody></table>
      ${ttd()}${autoP(auto)}</body></html>`;
    return { titles, html };
  }

  function docT31(y, auto) {
    const K = KN(), st = EP.state.settings || {};
    const pct = (v) => (v == null || v === '' ? '' : K.nf(+v * 100) + '%');
    const IKU = K.active(y).filter((k) => k.kategori !== 'IKK' && k.jenis === 'sasaran');
    const opd = st.nama_instansi || 'Dinas Lingkungan Hidup';
    let html = '', first = true, sasNo = 0, lastS = null;
    const lead = () => { const s = first ? '<td class="c">2.10.</td><td>Lingkungan Hidup</td><td>' + esc(opd) + '</td>' : '<td></td><td></td><td></td>'; first = false; return s; };
    IKU.forEach((k, i) => {
      const t = K.tgt(k, y), r = K.real(k, y), c = K.cap(k, y), s = k.sasaran !== lastS; if (s) { sasNo++; lastS = k.sasaran; }
      html += `<tr>${lead()}<td>${s ? sasNo + '. ' + esc(k.sasaran) : ''}</td><td colspan="2">${i + 1}. ${esc(k.indikator)}</td><td></td><td class="r">${K.nf(t)}</td><td></td><td></td><td></td><td class="r">${K.nf(r)}</td><td class="r">${K.pf(c)}</td><td></td><td></td><td></td><td></td></tr>`;
    });
    const subs = new Set(subsY(y).map((n) => n.id));
    const progs = EP.flat((n) => n.level === 'program').filter((p) => EP.flat((n) => n.level === 'subkegiatan' && subs.has(n.id)).some((n) => { let x = n.parent; while (x) { if (x === p) return true; x = x.parent; } return false; })).sort((a, b) => (/penunjang/i.test(b.nomenklatur || '') ? 1 : 0) - (/penunjang/i.test(a.nomenklatur || '') ? 1 : 0));
    const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n] || n;
    const under = (p, lvl) => { const out = []; const w = (n) => n.children.forEach((c) => { if (c.level === lvl) out.push(c); else w(c); }); w(p); return out; };
    let kgNo = 0, sbNo = 0, TP = 0, TR = 0;
    progs.forEach((p, pi) => {
      const sb = under(p, 'subkegiatan').filter((n) => subs.has(n.id)), P = sb.reduce((a, n) => a + K.paguOf(n, y), 0), R = sb.reduce((a, n) => a + (K.reaRp(n, y) || 0), 0); TP += P; TR += R;
      html += `<tr class="b">${lead()}<td></td><td colspan="2">${roman(pi + 1)}. ${esc(p.nomenklatur || '')}</td><td></td><td></td><td class="r">${K.rp(P)}</td><td></td><td></td><td></td><td></td><td class="r">${K.rp(R)}</td><td class="r">${P ? K.pf((R / P) * 100) : ''}</td><td></td><td></td></tr>`;
      under(p, 'kegiatan').forEach((kg) => {
        const ss = under(kg, 'subkegiatan').filter((n) => subs.has(n.id)); if (!ss.length) return; kgNo++;
        ss.forEach((n, j) => {
          const d = lp(y, n.id), i0 = (n.inds || [])[0], P1 = K.paguOf(n, y), R1 = K.reaRp(n, y) || 0; sbNo++;
          const out = d.out || (i0 ? i0.nama : ''), tk = d.tk || (i0 && (i0.targets || {})[y] != null ? `${i0.targets[y]} ${i0.satuan || ''}` : '');
          html += `<tr><td></td><td></td><td></td><td></td><td>${j ? '' : kgNo + '. ' + esc(kg.nomenklatur || '')}</td><td>${sbNo}. ${esc(n.nomenklatur || '')}</td>
            <td>${esc(out)}${tk ? '<br><b>' + esc(tk) + '</b>' : ''}</td><td>${esc(d.hasil || '')}${d.th != null ? '<br><b>' + pct(d.th) + '</b>' : ''}</td><td class="r">${K.rp(P1)}</td>
            <td>${esc(d.rk || '')}</td><td class="r">${pct(d.pk)}</td><td class="r">${pct(d.rh)}</td><td class="r">${pct(d.ph)}</td><td class="r">${K.rp(R1)}</td><td class="r">${P1 ? K.pf((R1 / P1) * 100) : ''}</td>
            <td>${esc(d.masalah || '')}</td><td>${esc(d.solusi || '')}</td></tr>`;
        });
      });
    });
    html += `<tr class="b"><td colspan="8" class="c">JUMLAH</td><td class="r">${K.rp(TP)}</td><td></td><td></td><td></td><td></td><td class="r">${K.rp(TR)}</td><td class="r">${TP ? K.pf((TR / TP) * 100) : ''}</td><td></td><td></td></tr>`;
    const titles = ['3.1.2 PELAKSANAAN URUSAN WAJIB YANG TIDAK BERKAITAN PELAYANAN DASAR', 'Urusan Lingkungan Hidup · ' + opd + ' · Tahun ' + y];
    const doc = `<!doctype html><html><head><meta charset="utf-8"><title>Tabel 3.1 ${esc(y)}</title><style>@page{size:A4 landscape;margin:10mm}${PCSS}body{font-size:6.6pt}th,td{padding:2px 3px}</style></head><body>
      <h3>${esc(titles[0])}</h3><h4>${esc(titles[1])}</h4>
      <table><thead><tr><th rowspan="2" style="width:2.5%">No</th><th rowspan="2" style="width:4.5%">Urusan Pemerintahan</th><th rowspan="2" style="width:5%">Organisasi Perangkat Daerah</th><th rowspan="2" style="width:7%">Kebijakan</th><th rowspan="2" style="width:7.5%">Program / Kegiatan</th><th rowspan="2" style="width:7.5%">Sub Kegiatan</th><th colspan="3">Target</th><th colspan="6">Capaian</th><th rowspan="2" style="width:10%">Permasalahan</th><th rowspan="2" style="width:10%">Solusi</th></tr>
        <tr><th style="width:8%">Keluaran</th><th style="width:8%">Hasil</th><th style="width:6%">Rp.</th><th style="width:5%">Keluaran</th><th style="width:3%">%</th><th style="width:3.5%">Hasil</th><th style="width:3%">%</th><th style="width:6%">Rp.</th><th style="width:3.5%">%</th></tr>
        <tr>${Array.from({ length: 17 }, (_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead><tbody>${html}</tbody></table>
      ${ttd()}${autoP(auto)}</body></html>`;
    return { titles, html: doc };
  }

  const exYear = () => [{ id: 'th', label: 'Tahun', def: EP.kin && EP.kin.K.ok ? EP.kin.defYear() : String(EP.state.year), opts: (EP.kin ? EP.kin.years() : EP.years()).map((t) => [t, t]) }];
  if (EP.cetakAdd) {
    EP.cetakAdd('ikk', { label: 'Pengukuran IKK (LPPD Tabel 10)', ket: 'IKK outcome dan output: rumus, nilai a ÷ b dan capaian.', group: 'SAKIP', fn: (y0, P, auto, ex) => docIkk(ex.th, auto), ex: exYear });
    EP.cetakAdd('tabel31', { label: 'LPPD Tabel 3.1', ket: 'Pelaksanaan urusan wajib: kebijakan (IKU), program, kegiatan, sub kegiatan, target & capaian keluaran/hasil/anggaran, permasalahan dan solusi.', group: 'SAKIP', fn: (y0, P, auto, ex) => docT31(ex.th, auto), ex: exYear });
  }
})();
