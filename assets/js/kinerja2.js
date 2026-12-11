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
      return `<tr class="${lv ? 'p' : 'o'}"><td class="no">${esc(no)}</td><td class="ind">${lv ? '' : '<b>'}${esc(k.indikator)}${lv ? '' : '</b>'}</td>
        <td class="r">${tv}</td><td class="r"><b>${rv}</b></td>
        <td class="r" style="min-width:110px"><b>${K.pf(c)}</b>${c != null ? K.bar(c) : ''}</td>
        <td class="c" style="white-space:nowrap"><button class="sp-ab" data-an="${k.id}" title="Analisis capaian">${EP.icon('eye')}</button>${ed ? `<button class="sp-ab" data-kq="${k.id}" title="Edit nilai ${esc(y)}">${EP.icon('edit')}</button>` : ''}</td></tr>`;
    }).join('');
    box.innerHTML = `${CSS}<div class="md-card" style="margin-top:16px"><div class="sp-bar"><b style="font-size:16px">Pengukuran IKK Tahun ${esc(y)}</b><div class="grow" style="flex:1"></div>
        <button class="md-btn" id="kq-prt">${EP.icon('print')} Cetak IKK</button><button class="md-btn" id="kq-t31">${EP.icon('print')} Tabel 3.1</button>${ed ? `<button class="md-btn" id="kq-lp">${EP.icon('edit')} Data Tabel 3.1</button><button class="md-btn pri" id="kq-add">${EP.icon('plus')} IKK</button>` : ''}</div>
      <div class="sp-wrap" style="margin:0 20px 16px;max-height:none"><table class="sp-tbl kn-tbl kq-tbl"><thead><tr><th>No</th><th>IKK Outcome / Output</th><th class="r">Target</th><th class="r">Realisasi</th><th class="r">Capaian</th><th></th></tr></thead>
        <tbody>${body || `<tr><td colspan="6" class="re-empty">Belum ada IKK yang berlaku tahun ${esc(y)}.</td></tr>`}</tbody></table></div>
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
      <div class="field"><label>Penyebab keberhasilan / kegagalan (Permasalahan)</label><textarea class="input" id="lp-ms" rows="3">${esc(d.masalah || '')}</textarea></div>
      <div class="field"><label>Alternatif solusi / upaya tindak lanjut</label><textarea class="input" id="lp-so" rows="3">${esc(d.solusi || '')}</textarea></div>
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

  /* ---------- dokumen cetak (mengikuti format berkas LPPD) ---------- */
  const autoP = (auto) => (auto ? '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' : '');
  const fmtNip = (n) => { const s = String(n || '').replace(/\D/g, ''); return s.length === 18 ? `${s.slice(0, 8)} ${s.slice(8, 14)} ${s.slice(14, 15)} ${s.slice(15)}` : String(n || ''); };
  const kadis = () => {
    const P = (EP.state.pegawai || []).filter((p) => p.aktif !== false), st = EP.state.settings || {};
    const p = P.find((x) => /^(plt\.?\s*)?kepala dinas/i.test(x.jabatan || '')) || P.find((x) => /kepala/i.test(x.jabatan || '')) || {};
    const plt = /plt/i.test((p.jabatan || '') + ' ' + (p.ket || ''));
    return { plt, jab: 'KEPALA ' + String(st.nama_instansi || 'Dinas Lingkungan Hidup Kabupaten Bengkalis').replace(/\s*Kabupaten.*$/i, '').toUpperCase(), kab: 'KABUPATEN BENGKALIS', nama: p.nama || st.kepala_nama || '', pangkat: p.pangkat || '', nip: fmtNip(p.nip || st.kepala_nip) };
  };
  const nf2 = (v) => (v == null || !isFinite(v) ? '-' : (+v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const nfv = (v) => (v == null || !isFinite(v) || +v === 0 ? '-' : (+v).toLocaleString('id-ID', { maximumFractionDigits: 2 }));
  const pc2 = (v) => (v == null || !isFinite(v) ? '-' : nf2(v) + '%');

  function docIkk(y, auto) {
    const K = KN(), rows = ordered(y), outc = rows.filter((r) => !r.lv), ka = kadis();
    const logo = new URL('assets/img/lambang-bengkalis.png', location.href).href;
    const frac = (top, bot) => `<table class="fr"><tr><td class="nu">${top}</td></tr><tr><td>${bot}</td></tr></table>`;
    const capFrac = (k, two) => {
      const n = nil(k, y), a = K.num(n.a), b = K.num(n.b), f = two ? nf2 : nfv, r = b ? (a / b) * 100 : null;
      return `<td class="c cf">${frac(f(a), b ? f(b) : '')}</td><td class="c x">x 100 % =</td><td class="c"${b ? ` data-f="${a || 0}/${b}" data-z="0.00%"` : ''}>${r == null ? '-' : pc2(r)}</td>`;
    };
    const val = (k) => { const v = K.real(k, y); return v == null ? '-' : nf2(v) + (k.satuan === '%' ? '%' : ''); };
    // A. IKK outcome
    let A = '';
    outc.forEach(({ k, no }, i) => {
      const fr = k.pembilang && k.penyebut;
      A += `<tr class="hd">${i ? '' : `<td class="c" rowspan="${outc.length * 2}"></td><td rowspan="${outc.length * 2}" class="b" style="vertical-align:top">LINGKUNGAN HIDUP</td>`}<td class="c b nb-r">${esc(no)}.</td><td colspan="2" class="b nb-l">${esc(k.indikator)}</td><td colspan="3" class="sh"></td><td></td><td></td></tr>`;
      A += fr ? `<tr><td class="nb-r"></td><td class="c i nb-l nb-r">${frac(esc(k.pembilang), esc(k.penyebut))}</td><td class="c i x nb-l">x 100 %</td>${capFrac(k, true)}<td></td><td>${esc(nil(k, y).ket || '')}</td></tr>`
        : `<tr><td class="nb-r"></td><td colspan="2" class="c i nb-l">${esc(k.formula || '')}</td><td colspan="3" class="c">${val(k)}</td><td></td><td>${esc(nil(k, y).ket || '')}</td></tr>`;
    });
    // B. IKK output
    let B = '';
    outc.forEach(({ k, no }) => {
      const outs = rows.filter((r) => r.lv && r.k.induk === k.kode), span = outs.length + (k.output_ket ? 1 : 0) || 1;
      B += `<tr><td class="c" rowspan="${span}">${esc(no)}.</td><td rowspan="${span}">${esc(k.indikator)}</td>`;
      let first = true;
      if (k.output_ket) { B += `<td colspan="3">${esc(k.output_ket)}</td><td colspan="3"></td><td></td><td></td></tr>`; first = false; }
      if (!outs.length) B += '<td colspan="3"></td><td colspan="3"></td><td></td><td></td></tr>';
      outs.forEach(({ k: o, no: on }) => {
        const n = nil(o, y), ab = n.a != null || n.b != null;
        B += `${first ? '' : '<tr>'}<td class="c nb-r">${esc(on)}</td><td class="nb-l" colspan="2">${esc(o.indikator)}</td>${ab ? capFrac(o, false) : `<td colspan="3" class="c b">${val(o)}</td>`}<td></td><td>${esc(n.ket || '')}</td></tr>`;
        first = false;
      });
    });
    const head = (c2, c3) => `<thead><tr class="th"><th style="width:5%">No.</th><th style="width:16%">${c2}</th><th colspan="3">${c3}</th><th colspan="3" style="width:20%">CAPAIAN KINERJA</th><th style="width:10%">SUMBER DATA</th><th style="width:9%">KETERANGAN</th></tr>
      <tr class="nr"><td>(1)</td><td>(2)</td><td colspan="3">(3)</td><td colspan="3">(4)</td><td>(5)</td><td>(6)</td></tr></thead>`;
    const cols = '<colgroup><col style="width:4.5%"><col style="width:15%"><col style="width:3%"><col><col style="width:6%"><col style="width:9%"><col style="width:6%"><col style="width:6.5%"><col style="width:9%"><col style="width:8%"></colgroup>';
    const CSS = `@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;font-size:7.6pt;color:#000;margin:0}
      .lg{text-align:center}.lg img{height:58px}h1{font-size:10.5pt;text-align:center;margin:6px 0 0;line-height:1.35}
      .u{font-weight:700;font-size:8.4pt;margin:16px 0 6px}.sec{font-weight:700;margin:6px 0 8px}.sec span{display:inline-block;width:32px}
      table.t{border-collapse:collapse;width:100%;table-layout:fixed;margin-bottom:16px}table.t th,table.t td{border:.6pt solid #000;padding:3px 5px;vertical-align:middle}
      table.t thead th{font-weight:700;text-align:center;height:34px}table.t .nr td{text-align:center;padding:0 2px;font-size:7pt}
      .c{text-align:center}.b{font-weight:700}.i{font-style:italic}.x{font-size:6.8pt;white-space:nowrap}.hd td.sh{background:#EDEDED}.hd .nb-l,.hd .nb-r{background:#EDEDED}
      .nb-r{border-right:0!important}.nb-l{border-left:0!important}
      table.fr{border-collapse:collapse;width:100%}table.fr td{border:0;padding:1px 2px;text-align:center}table.fr td.nu{border-bottom:.6pt solid #000}
      .ttd{margin:26px 0 0 60%;line-height:1.45;font-size:8pt;page-break-inside:avoid;white-space:pre}`;
    const ttd = `<div class="ttd">      Bengkalis,   ............... ${+y + 1}\n${ka.plt ? 'Plt. ' : ''}${esc(ka.jab)}\n      ${esc(ka.kab)}\n\n\n\n\n      ${esc(ka.nama)}\n      ${esc(ka.pangkat)}\n      NIP. ${esc(ka.nip)}</div>`;
    const titles = ['INDIKATOR KINERJA KUNCI OUTCOME DAN OUTPUT LAPORAN PENYELENGGARAAN PEMERINTAHAN DAERAH', 'KABUPATEN BENGKALIS TAHUN ANGGARAN ' + y];
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>IKK Outcome dan Output ${esc(y)}</title><style>${CSS}</style></head><body>
      <div class="lg"><img src="${logo}" alt=""></div><h1>${esc(titles[0])}<br>${esc(titles[1])}</h1>
      <div class="u">URUSAN WAJIB NON PELAYANAN DASAR</div>
      <div class="sec"><span>A.</span>Indikator Kinerja Kunci Urusan Lingkungan Hidup Kabupaten</div>
      <table class="t">${cols}${head('URUSAN PEMERINTAHAN', 'CAPAIAN KINERJA IKK OUTCOME')}<tbody>${A || '<tr><td colspan="10" class="c">Belum ada IKK outcome.</td></tr>'}</tbody></table>
      <div class="sec"><span>B.</span>Indikator Kinerja Kunci Urusan Lingkungan Hidup Kabupaten</div>
      <table class="t">${cols}${head('IKK OUTCOME', 'CAPAIAN KINERJA IKK OUTPUT')}<tbody>${B || '<tr><td colspan="10" class="c">Belum ada IKK output.</td></tr>'}</tbody></table>
      ${ttd}${autoP(auto)}</body></html>`;
    return { titles, html };
  }

  function docT31(y, auto) {
    const K = KN(), st = EP.state.settings || {}, ka = kadis();
    const p0 = (v) => (v == null || v === '' || !isFinite(+v) ? '' : Math.round(+v * 100) + '%');
    const rpx = (v) => (v == null ? '' : v ? K.rp(v) : '-');
    const IKU = K.active(y).filter((k) => k.kategori !== 'IKK' && k.jenis === 'sasaran');
    const opd = String(st.nama_instansi || 'Dinas Lingkungan Hidup').replace(/\s*Kabupaten.*$/i, '');
    const L = '<td class="lc"></td><td class="lc"></td><td class="lc"></td>';
    let html = '', sasNo = 0, lastS = null;
    const ikuVal = (k, v) => (v == null ? '' : k.satuan === '%' ? nf2(v) + '%' : nf2(v));
    IKU.forEach((k, i) => {
      const s = k.sasaran !== lastS; if (s) { sasNo++; lastS = k.sasaran; }
      html += `<tr class="kb">${i ? L : `<td class="c b lc n">2.10.</td><td class="lc">Lingkungan Hidup</td><td class="lc">${esc(opd)}</td>`}<td class="lc b">${s ? sasNo + '.' : ''}</td><td class="lc b">${s ? esc(k.sasaran) : ''}</td>
        <td class="c b bx">${i + 1}.</td><td colspan="4" class="b bx nl">${esc(k.indikator)}</td><td colspan="5" class="c b bx">${ikuVal(k, K.tgt(k, y))}</td><td colspan="6" class="c b bx">${ikuVal(k, K.real(k, y))}</td><td class="lc"></td><td class="lc"></td></tr>`;
    });
    const subs = new Set(subsY(y).map((n) => n.id));
    const under = (p, lvl) => { const out = []; const w = (n) => n.children.forEach((c) => { if (c.level === lvl) out.push(c); else w(c); }); w(p); return out.sort((a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true })); };
    const progs = EP.flat((n) => n.level === 'program').filter((p) => under(p, 'subkegiatan').some((n) => subs.has(n.id))).sort((a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }));
    const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'][n] || n;
    const kegNm = (t) => (/^kegiatan\b/i.test(t) ? t : 'Kegiatan ' + t);
    let kgNo = 0, sbNo = 0, TP = 0, TR = 0;
    progs.forEach((p, pi) => {
      const sb = under(p, 'subkegiatan').filter((n) => subs.has(n.id)), P = sb.reduce((a, n) => a + K.paguOf(n, y), 0), R = sb.reduce((a, n) => a + (K.reaRp(n, y) || 0), 0); TP += P; TR += R;
      html += `<tr class="pg-r" data-g="prog">${L}<td class="lc"></td><td class="lc"></td><td class="c b g">${roman(pi + 1)}.</td><td colspan="8" class="b g">${esc(String(p.nomenklatur || '').toUpperCase())}</td><td class="r b g" data-f="SUM({SUM:p${pi}})">${K.rp(P)}</td><td class="g"></td><td class="g"></td><td class="g"></td><td class="g"></td><td class="r b g" data-f="SUM({SUM:p${pi}})">${K.rp(R)}</td><td class="g"></td><td class="lc"></td><td class="lc"></td></tr>`;
      html += `<tr class="km">${L}<td class="lc"></td><td class="lc"></td><td class="bl"></td><td colspan="8" class="lt">Kegiatannya meliputi :</td><td class="bl" colspan="7"></td><td class="lc"></td><td class="lc"></td></tr>`;
      under(p, 'kegiatan').forEach((kg) => {
        const ss = under(kg, 'subkegiatan').filter((n) => subs.has(n.id)); if (!ss.length) return; kgNo++;
        ss.forEach((n, j) => {
          const d = lp(y, n.id), i0 = (n.inds || [])[0], P1 = K.paguOf(n, y), R1 = K.reaRp(n, y) || 0; sbNo++;
          const out = d.out || (i0 ? i0.nama : ''), tk = d.tk || (i0 && (i0.targets || {})[y] != null ? `${i0.targets[y]} ${i0.satuan || ''}` : '');
          html += `<tr class="sb" data-g="p${pi}">${L}<td class="lc"></td><td class="lc"></td><td class="bl"></td><td class="c${j ? ' nt' : ''}">${j ? '' : kgNo + '.'}</td><td class="${j ? 'nt' : ''}">${j ? '' : esc(kegNm(kg.nomenklatur || ''))}</td><td class="c">${sbNo}.</td><td class="m">${esc(n.nomenklatur || '')}</td>
            <td>${esc(out)}</td><td class="c">${esc(tk)}</td><td>${esc(d.hasil || '')}</td><td class="c n">${p0(d.th)}</td><td class="r">${K.rp(P1)}</td>
            <td class="c">${esc(d.rk || '')}</td><td class="c n">${p0(d.pk)}</td><td class="c n">${p0(d.rh)}</td><td class="c n"${d.th ? ' data-f="IF({c-5}=0,0,{c-1}/{c-5})"' : ''}>${p0(d.ph)}</td><td class="r"${R1 ? '' : ' data-v="0" data-z="#,##0;-#,##0;&quot;-&quot;"'}>${rpx(R1)}</td><td class="c n"${P1 ? ' data-f="IF({c-6}=0,0,{c-1}/{c-6})" data-z="0.00%"' : ''}>${P1 ? pc2((R1 / P1) * 100) : ''}</td>
            <td>${esc(d.masalah || '')}</td><td>${esc(d.solusi || '')}</td></tr>`;
        });
      });
    });
    html += `<tr class="tt">${L}<td class="lc"></td><td class="lc"></td><td colspan="9" class="bx"></td><td class="r b bx" data-f="SUM({SUM:prog})">${K.rp(TP)}</td><td colspan="4" class="bx"></td><td class="r b bx" data-f="SUM({SUM:prog})">${K.rp(TR)}</td><td class="c b bx n" data-f="IF({c-6}=0,0,{c-1}/{c-6})" data-z="0.00%">${TP ? pc2((TR / TP) * 100) : ''}</td><td class="lc"></td><td class="lc"></td></tr>`;
    const W = [8, 13, 13, 3.6, 16.5, 4.2, 3.8, 17, 4.2, 17.5, 16, 10, 16, 8, 19, 10, 8, 8, 8, 19, 8.5, 21, 21], SW = W.reduce((a, b) => a + b, 0);
    const cols = '<colgroup>' + W.map((w) => `<col style="width:${((w / SW) * 100).toFixed(2)}%">`).join('') + '</colgroup>';
    const titles = ['3.1.2 PELAKSANAAN URUSAN WAJIB YANG TIDAK BERKAITAN PELAYANAN DASAR', 'Tahun ' + y];
    const CSS = `@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}body{font-family:Inter,Arial,Helvetica,sans-serif;font-size:5.6pt;color:#000;margin:0;line-height:1.25}
      h3{font-size:6.6pt;margin:0 0 8px;text-align:left}table.t{border-collapse:collapse;width:100%;table-layout:fixed}
      table.t th,table.t td{border:.4pt solid #000;padding:1.5px 2px;vertical-align:top;overflow-wrap:break-word}td.n,td.r{white-space:nowrap}
      table.t thead th{background:#92D050;font-weight:700;text-align:center;vertical-align:middle}table.t thead tr.nr th{background:#fff;font-weight:400;padding:0}
      .c{text-align:center}.r{text-align:right;white-space:nowrap}.b{font-weight:700}.g{background:#E2EFDA;vertical-align:middle}td.c{overflow-wrap:normal;word-break:keep-all}
      td.lc{border-top:0!important;border-bottom:0!important}tr.kb td{vertical-align:middle;height:17pt}td.nl{border-left:0!important}
      td.bl{border-top:0!important;border-bottom:0!important}td.nt{border-top:0!important}.lt{color:#555;font-weight:300}.m{font-weight:500}
      tr.tt td{height:12pt;vertical-align:middle}tbody tr:last-child td.lc{border-bottom:.4pt solid #000!important}
      .ttd{margin:14px 0 0 66%;line-height:1.5;font-size:6.4pt;page-break-inside:avoid}.ttd .pl{display:inline-block;width:22px}`;
    const doc = `<!doctype html><html><head><meta charset="utf-8"><title>Tabel 3.1 ${esc(y)}</title><style>${CSS}</style></head><body>
      <h3>${esc(titles[0])}</h3>
      <table class="t">${cols}<thead><tr><th rowspan="2">No.</th><th rowspan="2">Urusan Pemerintahan</th><th rowspan="2">Organisasi Perangkat Daerah</th><th rowspan="2" colspan="2">Kebijakan</th><th rowspan="2" colspan="3">Urusan Program / Kegiatan</th><th rowspan="2" colspan="2">Sub Kegiatan</th><th colspan="5">Target</th><th colspan="6">Capaian</th><th rowspan="2">Permasalahan</th><th rowspan="2">Solusi</th></tr>
        <tr><th colspan="2">Keluaran</th><th colspan="2">Hasil</th><th>Rp.</th><th>Keluaran</th><th>%</th><th>Hasil</th><th>%</th><th>Rp.</th><th>%</th></tr>
        <tr class="nr"><th>1</th><th>2</th><th>3</th><th colspan="2">4</th><th colspan="3">5</th><th colspan="2">6</th><th colspan="2">7</th><th colspan="2">8</th><th>9</th><th>10</th><th>11</th><th>12</th><th>13</th><th>14</th><th>15</th><th>16</th><th>17</th></tr></thead>
        <tbody>${html}</tbody></table>
      <div class="ttd"><span class="pl">${ka.plt ? 'Plt.' : ''}</span>${esc(ka.jab)}<br><span class="pl"></span>${esc(ka.kab)}<br><br><br><br><span class="pl"></span>${esc(ka.nama)}<br><span class="pl"></span>${esc(ka.pangkat)}<br><span class="pl"></span>NIP. ${esc(ka.nip)}</div>
      ${autoP(auto)}</body></html>`;
    return { titles, html: doc };
  }

  const exYear = () => [{ id: 'th', label: 'Tahun', def: EP.kin && EP.kin.K.ok ? EP.kin.defYear() : String(EP.state.year), opts: (EP.kin ? EP.kin.years() : EP.years()).map((t) => [t, t]) }];
  if (EP.cetakAdd) {
    EP.cetakAdd('ikk', { label: 'Pengukuran IKK (LPPD Tabel 10)', ket: 'IKK outcome dan output: rumus, nilai a ÷ b dan capaian.', group: 'SAKIP', fn: (y0, P, auto, ex) => docIkk(ex.th, auto), ex: exYear });
    EP.cetakAdd('tabel31', { label: 'LPPD Tabel 3.1', ket: 'Pelaksanaan urusan wajib: kebijakan (IKU), program, kegiatan, sub kegiatan, target & capaian keluaran/hasil/anggaran, permasalahan dan solusi.', group: 'SAKIP', fn: (y0, P, auto, ex) => docT31(ex.th, auto), ex: exYear });
  }
})();
