/* e-planner — Cetak & Ekspor: daftar dokumen per baris; setiap baris membuka form Pratinjau
   (filter tahun & periode Renja / Renja-P) dan tombol Cetak / Ekspor Excel ada di dalam form tersebut */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const SC = ['program', 'kegiatan', 'subkegiatan'];
  const fmt = (v) => (v ? Math.round(v).toLocaleString('id-ID') : '');
  const wu = (v, s) => (String(v == null ? '' : v).trim() === '' ? '' : String(v).trim() + (s ? ' ' + s : ''));
  const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id;
  const kids = (n, lv) => n.children.filter((c) => c.level === lv).sort(byK);
  const progs = () => EP.flat((n) => n.level === 'program').sort(byK);
  const nm = (n) => (EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja || '' : n.kinerja || '');
  const k5 = (k) => { const t = String(k || '').split('.'); return [t[0] || '', t[1] || '', t[2] || '', t.length >= 5 ? t[3] + '.' + t[4] : '', t.length >= 6 ? t.slice(5).join('.') : '']; };
  const br = (a) => a.map((x) => esc(x)).join('<br>');
  const indN = (n) => (n ? n.inds.map((i) => i.nama) : []);
  const indT = (n, y) => (n ? n.inds.map((i) => wu((i.targets || {})[y], i.satuan)) : []);

  // Pagu Renja per periode: Renja = pagu Renja (kosong → Renstra); Renja-P = pagu perubahan bila sudah diisi, selain itu sama dengan Renja
  const leafPagu = (n, y, P) => { if (P) { const r = n.pagu_renja, v = r && r[y + 'P']; if (v != null && v !== '') return +v; } return EP.renjaEff ? EP.renjaEff(n, y) : +(n.pagu && n.pagu[y]) || 0; };
  const pagu = (n, y, P) => (!EP.isLeaf || EP.isLeaf(n) ? leafPagu(n, y, P) : n.children.filter((c) => SC.includes(c.level)).reduce((a, c) => a + pagu(c, y, P), 0));
  const settings = () => EP.state.settings || {};
  const kab = () => { const s = settings(); return ((String(s.nama_pemda || '') + ' ' + String(s.nama_instansi || '')).match(/Kabupaten\s+\S+/i) || ['Kabupaten Bengkalis'])[0]; };
  const urusan = () => { const p = progs()[0], t = String((p && p.kode) || '2.11').split('.'); return [t[0] || '2', t[1] || '11']; };

  const CSS = (size) => `@page{size:${size || 'A3'} landscape;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#000;margin:12px}
    h4{margin:0;text-align:center;font-size:12px;line-height:1.25}h4:first-child{margin-bottom:4px}.meta{font-size:10px;font-weight:700;margin:10px 0 4px}
    table{border-collapse:collapse;width:100%;margin-top:6px}th,td{border:1px solid #000;padding:3px 4px;vertical-align:middle}
    th{text-align:center;font-weight:600;background:#fff}.c{text-align:center}.r{text-align:right;white-space:nowrap}.k{text-align:center;white-space:nowrap;padding:3px 2px}
    tr.g td{font-weight:700}tr.g2 td{background:#e9e9e9}tr.g3 td{background:#f4f4f4}tr{page-break-inside:avoid}thead{display:table-header-group}
    @media screen{body{background:#fff}}`;
  const wrap = (title, css, head, table, auto) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${head}${table}${auto ? '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' : ''}</body></html>`;
  // TTD Kepala Dinas di bawah tabel (dari menu Pegawai, cadangan: Pengaturan)
  EP.ttdKadis = (y, opt) => {
    const P = (EP.state.pegawai || []).filter((p) => p.aktif !== false), s = settings(), o = opt || {};
    const pick = o.peg != null && o.peg !== '' ? (EP.state.pegawai || []).find((x) => String(x.id) === String(o.peg)) : null;
    const p = pick || P.find((x) => /^(plt\.?\s*)?kepala dinas/i.test(x.jabatan || '')) || {};
    const plt = /plt/i.test((p.jabatan || '') + ' ' + (p.ket || '')), nama = p.nama || (pick ? '' : s.kepala_nama) || '', nip0 = String(p.nip || (pick ? '' : s.kepala_nip) || '').replace(/\D/g, '');
    const nip = nip0.length === 18 ? `${nip0.slice(0, 8)} ${nip0.slice(8, 14)} ${nip0.slice(14, 15)} ${nip0.slice(15)}` : nip0;
    const inst = String(s.nama_instansi || 'Dinas Lingkungan Hidup').replace(/\s+Kabupaten.*$/i, '').toUpperCase();
    const isKd = !p.jabatan || /^(plt\.?\s*)?kepala dinas\s*$/i.test(String(p.jabatan).trim());
    const jab = isKd ? `${plt ? 'Plt. ' : ''}KEPALA ${esc(inst)}<br>KABUPATEN BENGKALIS` : esc(String(p.jabatan).toUpperCase());
    return `<div class="ttd" style="margin:${o.mt || '22px'} 0 0 ${o.ml || '64%'};text-align:center;line-height:1.2;font-size:${o.fs || '10px'};page-break-inside:avoid">Bengkalis, ............................ ${esc(y)}<br>${jab}<div style="height:${o.gap || '52px'}"></div><b><u>${esc(nama)}</u></b><br>${esc(String(p.pangkat || '').toUpperCase())}<br>NIP. ${esc(nip)}</div>`;
  };
  // pilihan pejabat penanda tangan (menu Pegawai); bawaan: Kepala Dinas
  EP.pejabatEx = () => {
    const P = (EP.state.pegawai || []).filter((p) => p.aktif !== false && p.nama);
    const kd = P.find((x) => /^(plt\.?\s*)?kepala dinas/i.test(x.jabatan || ''));
    return { id: 'pj', label: 'Pejabat', def: kd ? String(kd.id) : (P[0] ? String(P[0].id) : ''), opts: P.map((p) => [String(p.id), (p.nama || '') + (p.jabatan ? ' — ' + p.jabatan : '')]) };
  };
  // pejabat terpilih → jenjang & pencocokan uraian kinerja yang menjadi tanggung jawabnya
  const jnorm = (s) => ' ' + String(s || '').toLowerCase().replace(/\blh\b/g, 'lingkungan hidup').replace(/subbagian|sub bagian|subbag/g, 'sub bagian').replace(/\btpklh\b/g, 'penaatan peningkatan kapasitas').replace(/\bppklh\b/g, 'pengendalian pencemaran kerusakan').replace(/\bpslb3\b/g, 'pengelolaan sampah limbah b3').replace(/\bkabid\b/g, 'kepala bidang').replace(/\bkasi\b/g, 'kepala seksi').replace(/\bkasubbag\b/g, 'kepala sub bagian').replace(/dinas lingkungan hidup|kabupaten bengkalis/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const JGEN = new Set('kepala bidang sub bagian seksi dan upt uptd dinas ahli muda madya pertama utama lingkungan hidup pada kecamatan'.split(' '));
  const jsame = (a, b) => { const A = jnorm(a).trim(), B = jnorm(b).trim(); if (A.length < 3 || B.length < 3) return false; if (A === B) return true; const ta = A.split(' ').filter((w) => !JGEN.has(w)), tb = B.split(' ').filter((w) => !JGEN.has(w)); if (!ta.length || !tb.length) return false; const sh = ta.length <= tb.length ? ta : tb, lo = ta.length <= tb.length ? tb : ta; return sh.filter((w) => lo.includes(w)).length / sh.length >= 0.75; };
  EP.pjInfo = (id) => {
    const p = (EP.state.pegawai || []).find((x) => String(x.id) === String(id)); if (!p) return null;
    const j = String(p.jabatan || '').toLowerCase();
    const jj = /^(plt\.?\s*)?kepala dinas/.test(j) ? '2' : /^(plt\.?\s*)?(sekretaris|kepala bidang|kepala upt)/.test(j) ? '3' : '4';
    return { p, jj, kadis: jj === '2' };
  };
  // apakah uraian (program/kegiatan/sub kegiatan/sasaran) menjadi tanggung jawab pejabat ini
  EP.pjMatch = (n, id, y) => {
    const I = EP.pjInfo(id); if (!I || !n) return false; if (I.kadis) return true;
    if (n.level === 'subkegiatan' && EP.raPJPeg) { const pg = EP.raPJPeg(n, y); if (pg) return String(pg.id) === String(I.p.id); }
    return String(n.pj || '').split(/\r?\n/).some((x) => jsame(x, I.p.jabatan) || jsame(x, I.p.nama));
  };
  const perLbl = (y, P) => (P ? 'Renja-P ' : 'Renja ') + y;

  /* ---------- Renja Format 01 : (SF) Program dan Kegiatan Perangkat Daerah ---------- */
  function renja01(y, P, auto) {
    const s = settings(), y2 = String(+y + 1), inst = s.nama_instansi || '', u = urusan();
    const blank = (n) => '<td></td>'.repeat(n);
    const grp = (k, text, cls) => `<tr class="g ${cls || ''}">${k.map((x) => `<td class="k">${esc(x)}</td>`).join('')}<td colspan="4">${esc(text)}</td>${blank(9)}</tr>`;
    let rows = grp([u[0], '', '', '', ''], 'URUSAN PEMERINTAHAN WAJIB YANG TIDAK BERKAITAN DENGAN PELAYANAN DASAR')
      + grp([u[0], u[1], '', '', ''], 'URUSAN PEMERINTAHAN BIDANG LINGKUNGAN HIDUP');
    let tot = 0, tot2 = 0;
    progs().forEach((p) => {
      rows += grp(k5(p.kode), String(nm(p)).toUpperCase(), 'g2');
      kids(p, 'kegiatan').forEach((k) => {
        rows += grp(k5(k.kode), nm(k), 'g3');
        kids(k, 'subkegiatan').forEach((sb) => {
          const v = pagu(sb, y, P), v2 = pagu(sb, y2, P); tot += v; tot2 += v2;
          rows += `<tr data-g="sb">${k5(sb.kode).map((x) => `<td class="k">${esc(x)}</td>`).join('')}<td>${esc(nm(sb))}</td><td>${br(indN(p))}</td><td>${br(indN(sb))}</td><td>${br(k.inds.length ? indN(k) : [k.kinerja || ''])}</td>
            <td class="c">${esc(sb.lokasi || 'Kab. Bengkalis')}</td><td class="c">${br(indT(p, y))}</td><td class="c">${br(indT(sb, y))}</td><td class="c">${br(indT(k, y))}</td>
            <td class="r">${fmt(v)}</td><td class="c">${esc(sb.sumber_dana || 'APBD')}</td><td></td><td class="c">${br(indT(p, y2))}</td><td class="r">${fmt(v2)}</td></tr>`;
        });
      });
    });
    rows += `<tr class="g"><td colspan="13" class="r">TOTAL</td><td class="r" data-f="SUM({SUM:sb})">${fmt(tot)}</td><td></td><td></td><td></td><td class="r" data-f="SUM({SUM:sb})">${fmt(tot2)}</td></tr>`;
    const head = `<h4>(SF) Program dan Kegiatan Perangkat Daerah${P ? ' (Perubahan)' : ''}</h4><h4>${esc(kab())}</h4><h4>Tahun ${esc(y)}</h4>
      <div class="meta">Unit Organisasi : ${esc(inst)}<br>Sub Unit Organisasi : ${esc(inst)}</div>`;
    const th = `<thead><tr><th colspan="5" rowspan="3">Kode</th><th colspan="4">Indikator Kinerja</th><th colspan="6">${P ? 'Rencana Perubahan' : 'Rencana'} Tahun ${esc(y)}</th><th rowspan="3">Catatan Penting</th><th colspan="2">Prakiraan Maju Rencana Tahun ${y2}</th></tr>
      <tr><th rowspan="2">Urusan / Bidang Urusan / Program / Kegiatan / Sub Kegiatan</th><th rowspan="2">Capaian Program</th><th rowspan="2">Keluaran Sub Kegiatan</th><th rowspan="2">Hasil Kegiatan</th><th rowspan="2">Lokasi Output Kegiatan</th><th colspan="3">Target Capaian Kinerja</th><th rowspan="2">Pagu Indikatif (Rp,)</th><th rowspan="2">Sumber Dana</th><th rowspan="2">Target Capaian Kinerja</th><th rowspan="2">Kebutuhan Dana/ Pagu Indikatif (Rp,)</th></tr>
      <tr><th>Program</th><th>Keluaran Sub Kegiatan</th><th>Hasil Kegiatan</th></tr></thead>`;
    return { titles: ['(SF) Program dan Kegiatan Perangkat Daerah' + (P ? ' (Perubahan)' : ''), kab(), 'Tahun ' + y], html: wrap(perLbl(y, P) + ' Format 01', CSS('A3'), head, `<table>${th}<tbody>${rows}</tbody></table>` + EP.ttdKadis(y), auto) };
  }

  /* ---------- Renja Format 02 : Tabel 4.1 Program dan Kegiatan Perangkat Daerah ---------- */
  function renja02(y, P, auto) {
    const s = settings(), y2 = String(+y + 1), u = urusan();
    const has = (n) => pagu(n, y, P) > 0; // baris berpagu 0 tidak dicetak
    const all = progs().filter(has), sum = (yy) => all.reduce((a, p) => a + pagu(p, yy, P), 0);
    const grp = (k, text, v, v2, cls, tg, ff) => `<tr class="g ${cls || ''}"${tg ? ` data-g="${tg}"` : ''}>${k.map((x) => `<td class="k">${esc(x)}</td>`).join('')}<td colspan="3">${esc(text)}</td><td class="r"${ff ? ` data-f="${ff}"` : ''}>${v === null ? '' : fmt(v)}</td><td></td><td></td><td class="r"${ff ? ` data-f="${ff}"` : ''}>${v2 === null ? '' : fmt(v2)}</td></tr>`;
    let rows = grp([u[0], '', '', '', ''], 'URUSAN PEMERINTAHAN WAJIB YANG TIDAK BERKAITAN DENGAN PELAYANAN DASAR', null, null)
      + grp([u[0], u[1], '', '', ''], 'URUSAN PEMERINTAHAN BIDANG LINGKUNGAN HIDUP', sum(y), sum(y2));
    all.forEach((p) => {
      rows += grp(k5(p.kode), String(nm(p)).toUpperCase(), pagu(p, y, P), pagu(p, y2, P), 'g2', 'pr', `SUM({SUM:kp:${p.id}})`);
      kids(p, 'kegiatan').filter(has).forEach((k) => {
        rows += grp(k5(k.kode), nm(k), pagu(k, y, P), pagu(k, y2, P), 'g3', `kp:${p.id}`, `SUM({SUM:sk:${k.id}})`);
        kids(k, 'subkegiatan').filter(has).forEach((sb) => {
          rows += `<tr data-g="sb sk:${k.id}">${k5(sb.kode).map((x) => `<td class="k">${esc(x)}</td>`).join('')}<td>${esc(nm(sb))}</td><td>${br(indN(sb))}</td><td class="c">${br(indT(sb, y))}</td><td class="r">${fmt(pagu(sb, y, P))}</td><td></td><td class="c">${br(indT(sb, y2))}</td><td class="r">${fmt(pagu(sb, y2, P))}</td></tr>`;
        });
      });
    });
    const t2 = `PEMERINTAH DAERAH ${String(kab()).toUpperCase()} TAHUN ${y} DAN PRAKIRAAN MAJU RENCANA TAHUN ${y2}`;
    const titles = ['TABEL 4.1', 'PROGRAM DAN KEGIATAN PERANGKAT DAERAH' + (P ? ' (PERUBAHAN)' : ''), t2];
    const head = titles.map((t) => `<h4>${esc(t)}</h4>`).join('') + `<div class="meta" style="font-weight:400">Perangkat Daerah : ${esc(s.nama_instansi || '')}</div>`;
    const th = `<thead><tr><th colspan="5" rowspan="2">Kode</th><th rowspan="2">Urusan/Bidang Urusan Pemerintahan Daerah dan Program Kegiatan</th><th rowspan="2">Indikator Kinerja Program/Kegiatan/ Sub Kegiatan</th><th colspan="3">${P ? 'Rencana Perubahan' : 'Rencana'} Tahun ${esc(y)}</th><th colspan="2">Prakiraan Maju Rencana Tahun ${y2}</th></tr>
      <tr><th>Target Capaian Kinerja</th><th>Kebutuhan Dana/ Pagu Indikatif</th><th>Catatan Penting</th><th>Target Capaian Kinerja</th><th>Kebutuhan Dana/ Pagu Indikatif</th></tr></thead>`;
    return { titles, html: wrap(perLbl(y, P) + ' Format 02', CSS('A4'), head, `<table>${th}<tbody>${rows}</tbody></table>` + EP.ttdKadis(y), auto) };
  }

  /* ---------- Renja Tabel T-C.31 ---------- */
  function renjaTC31(y, P, auto) {
    const s = settings(), y2 = String(+y + 1);
    let rows = '', tot = 0, tot2 = 0;
    const walk = (n) => {
      const ii = n.inds.length ? n.inds : [null], L = ii.length, leaf = EP.isLeaf(n), v = pagu(n, y, P), v2 = pagu(n, y2, P);
      if (!(v > 0)) return; // baris berpagu 0 tidak dicetak
      if (n.level === 'program') { tot += v; tot2 += v2; }
      ii.forEach((i, k) => {
        const dg = k === 0 ? ` data-g="${n.level === 'program' ? 'prg' : 'ch:' + (n.parent ? n.parent.id : 0)}"` : '', sf = !leaf ? ` data-f="SUM({SUM:ch:${n.id}})"` : '';
        rows += `<tr class="${n.level === 'program' ? 'g g2' : n.level === 'kegiatan' ? 'g g3' : ''}"${dg}>` + (k === 0 ? `<td rowspan="${L}" class="k">${esc(n.kode || '')}</td><td rowspan="${L}">${esc(n.level === 'program' ? String(nm(n)).toUpperCase() : nm(n))}</td>` : '')
          + `<td>${i ? esc(i.nama) : ''}</td>` + (k === 0 ? `<td rowspan="${L}">${esc(n.lokasi || '')}</td>` : '') + `<td class="c">${i ? esc(wu((i.targets || {})[y], i.satuan)) : ''}</td>`
          + (k === 0 ? `<td rowspan="${L}" class="r"${sf}>${fmt(v)}</td><td rowspan="${L}" class="c">${esc(n.sumber_dana || (leaf ? 'APBD' : ''))}</td>` : '')
          + `<td class="c">${i ? esc(wu((i.targets || {})[y2], i.satuan)) : ''}</td>` + (k === 0 ? `<td rowspan="${L}" class="r"${sf}>${fmt(v2)}</td>` : '') + '</tr>';
      });
      n.children.filter((c) => SC.includes(c.level)).sort(byK).forEach(walk);
    };
    progs().forEach(walk);
    rows += `<tr class="g"><td colspan="5" class="r">JUMLAH</td><td class="r" data-f="SUM({SUM:prg})">${fmt(tot)}</td><td></td><td></td><td class="r" data-f="SUM({SUM:prg})">${fmt(tot2)}</td></tr>`;
    const titles = ['TABEL T-C.31', `RUMUSAN RENCANA PROGRAM, KEGIATAN, DAN SUB KEGIATAN PERANGKAT DAERAH${P ? ' (PERUBAHAN)' : ''} TAHUN ${y} DAN PRAKIRAAN MAJU TAHUN ${y2}`, String(s.nama_instansi || '').toUpperCase(), String(s.nama_pemda || '').toUpperCase()].filter(Boolean);
    const th = `<thead><tr><th rowspan="2">Kode</th><th rowspan="2">Program / Kegiatan / Sub Kegiatan</th><th rowspan="2">Indikator Kinerja Program / Kegiatan / Sub Kegiatan</th><th rowspan="2">Lokasi</th><th colspan="3">${P ? 'Rencana Perubahan' : 'Rencana'} Tahun ${y}</th><th colspan="2">Prakiraan Maju Tahun ${y2}</th></tr>
      <tr><th>Target Capaian Kinerja</th><th>Kebutuhan Dana / Pagu Indikatif (Rp)</th><th>Sumber Dana</th><th>Target Capaian Kinerja</th><th>Kebutuhan Dana / Pagu Indikatif (Rp)</th></tr></thead>`;
    return { titles, html: wrap(perLbl(y, P) + ' T-C.31', CSS('A3'), titles.map((t) => `<h4>${esc(t)}</h4>`).join(''), `<table>${th}<tbody>${rows}</tbody></table>` + EP.ttdKadis(y), auto) };
  }

  /* ---------- Matriks cascading & Rencana Aksi ---------- */
  function matriks(y, P, auto) {
    const s = settings();
    const body = EP.flat().map((n) => { const ii = n.inds.length ? n.inds : [null]; return ii.map((i, k) => `<tr>${k === 0 ? `<td rowspan="${ii.length}">${EP.LEVEL_LABEL[n.level]}</td><td rowspan="${ii.length}" class="k">${esc(n.kode || '')}</td><td rowspan="${ii.length}" style="padding-left:${6 + n.depth * 8}px"><b>${esc(EP.title(n))}</b>${EP.hasNomenklatur(n.level) && n.nomenklatur ? `<br><i>${esc(n.kinerja)}</i>` : ''}</td>` : ''}<td>${i ? esc(i.nama) : '–'}</td><td>${i ? esc(i.satuan || '') : ''}</td><td class="r">${i ? esc((i.targets && i.targets[y]) || '–') : ''}</td>${k === 0 ? `<td rowspan="${ii.length}" class="r">${EP.noPagu(n.level) ? '' : fmt(n.paguTotal[y] || 0)}</td><td rowspan="${ii.length}">${esc(n.pj || '').replace(/\n/g, '<br>')}</td>` : ''}</tr>`).join(''); }).join('');
    const titles = ['MATRIKS CASCADING KINERJA', String(s.nama_instansi || '').toUpperCase(), 'TAHUN ' + y];
    const th = `<thead><tr><th>Level</th><th>Kode</th><th>Uraian / Pernyataan Kinerja</th><th>Indikator</th><th>Satuan</th><th>Target ${y}</th><th>Pagu ${y} (Rp)</th><th>Penanggung Jawab</th></tr></thead>`;
    return { titles, html: wrap('Matriks Cascading ' + y, CSS('A3'), titles.map((t) => `<h4>${esc(t)}</h4>`).join(''), `<table>${th}<tbody>${body}</tbody></table>`, auto) };
  }
  function renaksi(y, P, auto) {
    let no = 0, body = '';
    EP.flat((n) => n.level === 'subkegiatan').forEach((sb) => {
      no++; const ras = sb.children.filter((c) => c.level === 'rencana_aksi'), L = Math.max(1, ras.length);
      (ras.length ? ras : [null]).forEach((ra, k) => {
        const ri = ra && ra.inds[0];
        body += `<tr>${k === 0 ? `<td rowspan="${L}" class="c">${no}</td><td rowspan="${L}">${esc(EP.title(sb))}</td><td rowspan="${L}">${br(indN(sb))}</td>` : ''}<td class="c">${ra ? ra.urutan : ''}</td><td>${ra ? esc(ra.kinerja) : ''}</td><td class="r">${ra && ra.volume != null ? esc(Number(ra.volume).toLocaleString('id-ID')) : ''}</td><td>${ra ? esc(ra.satuan || '') : ''}</td><td>${ri ? esc(ri.nama) : ''}</td><td class="c">${ri ? esc(wu((ri.targets || {})[y], ri.satuan)) : ''}</td></tr>`;
      });
    });
    const titles = ['RENCANA AKSI TAHUN ' + y, String(settings().nama_instansi || '').toUpperCase()];
    const th = '<thead><tr><th>No</th><th>Sub Kegiatan</th><th>Indikator Sub Kegiatan</th><th>No. RA</th><th>Rencana Aksi</th><th>Volume</th><th>Satuan</th><th>Indikator Rencana Aksi</th><th>Target</th></tr></thead>';
    return { titles, html: wrap('Rencana Aksi ' + y, CSS('A4'), titles.map((t) => `<h4>${esc(t)}</h4>`).join(''), `<table>${th}<tbody>${body}</tbody></table>`, auto) };
  }
  function renstra(y, P, auto) {
    const html = EP.renstraDoc ? EP.renstraDoc(auto) : '<p>Dokumen Renstra belum tersedia.</p>';
    return { titles: [], html };
  }

  // Daftar dokumen (satu baris per dokumen). yr = ada filter tahun; per = ada filter periode Renja/Renja-P
  const DOCS = {
    renstra: { label: 'Matrik Renstra', ket: 'Rencana program, kegiatan, sub kegiatan dan kerangka pendanaan (seluruh periode).', group: 'Perencanaan', fn: renstra, xls: () => EP.renstraXlsx && EP.renstraXlsx() },
    renja01: { label: 'Matrik Renja versi 1', ket: '(SF) Program dan Kegiatan Perangkat Daerah: capaian program, keluaran sub kegiatan, hasil kegiatan, lokasi, pagu, sumber dana, prakiraan maju.', group: 'Perencanaan', fn: renja01, yr: true, per: true, renja: true },
    renja02: { label: 'Matrik Renja versi 2', ket: 'Program dan kegiatan perangkat daerah: indikator, target, kebutuhan dana tahun rencana dan prakiraan maju.', group: 'Perencanaan', fn: renja02, yr: true, per: true, renja: true },
    renjatc: { label: 'Matrik Renja versi 3', ket: 'Rumusan rencana program, kegiatan, dan sub kegiatan beserta lokasi dan sumber dana.', group: 'Perencanaan', fn: renjaTC31, yr: true, per: true, renja: true },
    matriks: { label: 'Matriks Cascading', ket: 'Level, kode, pernyataan kinerja, indikator, target, pagu, penanggung jawab.', group: 'Perencanaan', fn: matriks, yr: true },
    renaksi: { label: 'Rencana Aksi', ket: 'Per sub kegiatan: rencana aksi, volume, satuan, indikator, target.', group: 'Perencanaan', fn: renaksi, yr: true },
    pohon: { label: 'Pohon Kinerja (PNG / SVG)', ket: 'Gambar pohon sesuai tampilan terakhir di menu Cascading.', special: 'pohon', group: 'Lainnya' },
    json: { label: 'Cadangan Data (JSON)', ket: 'Seluruh node dan indikator untuk arsip atau dipulihkan lewat Pengaturan.', special: 'json', admin: true, group: 'Lainnya' }
  };
  // perluasan dari modul lain (mis. SAKIP) dan utilitas dokumen
  EP.cetakAdd = (key, def) => { DOCS[key] = def; };
  EP.cetakUtil = { wrap, CSS, fmt, wu, byK, kids, progs, nm, k5, br, pagu };

  // Ekspor tabel pratinjau ke Excel (judul + tabel apa adanya, angka ribuan jadi angka)
  const tableToXlsx = (doc, titles, name) => {
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    const t = doc.querySelector('table'); if (!t) return;
    const ws = XLSX.utils.aoa_to_sheet(titles.map((x) => [x]).concat([[]]));
    XLSX.utils.sheet_add_dom(ws, t, { origin: titles.length + 1, raw: true });
    Object.keys(ws).forEach((a) => { const c = ws[a]; if (a[0] !== '!' && c && typeof c.v === 'string' && /^\d{1,3}(\.\d{3})+$/.test(c.v.trim())) { c.v = Number(c.v.replace(/\./g, '')); c.t = 'n'; c.z = '#,##0'; } });
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Data');
    XLSX.writeFile(wb, name.replace(/[^\w\- ]+/g, '_') + '.xlsx');
  };

  // urutan dokumen (sama dengan nomor di menu Cetak) → nama berkas "01_Renstra Tahun 2026-2030"
  // urutan dokumen: per kelompok, lalu urutan hasil drag di menu Data SAKIP (ep_settings.cetak_order)
  const ordList = () => { try { const a = JSON.parse((EP.state.settings || {}).cetak_order || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
  const docList = () => { const ORD = ['Perencanaan', 'SAKIP', 'Monev', 'Lainnya'], co = ordList(), pos = (k, i) => { const p = co.indexOf(k); return p < 0 ? 10000 + i : p; }; return Object.entries(DOCS).filter(([, d]) => !d.admin || EP.can('admin')).map((e, i) => [e[0], e[1], pos(e[0], i)]).sort((a, b) => (ORD.indexOf(a[1].group) - ORD.indexOf(b[1].group)) || a[2] - b[2]); };
  const ROMW = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };
  const fileNameOf = (key, D, st) => {
    const no = String(Math.max(1, docList().findIndex((x) => x[0] === key) + 1)).padStart(2, '0'), ys = EP.years();
    let suf = st.ex && st.ex.th ? 'Tahun ' + st.ex.th : D.yr || D.per ? 'Tahun ' + st.y : 'Tahun ' + ys[0] + '-' + ys[ys.length - 1];
    if (D.per && st.P) suf += ' (Perubahan)';
    if (st.ex && st.ex.jj) suf += ' ' + ({ 2: 'Eselon II', 3: 'Eselon III', 4: 'Eselon IV' }[st.ex.jj] || '');
    if (st.ex && st.ex.tw) suf += ' TW ' + (ROMW[st.ex.tw] || st.ex.tw);
    return `${no}_${lbl(key, D).label} ${suf}`.replace(/\s+/g, ' ').trim();
  };
  EP.cetakFileName = (key, st) => (DOCS[key] ? fileNameOf(key, DOCS[key], st || { y: EP.state.year, ex: {} }) : key);

  EP.cetakPreview = function (key, P0, opt) {
    opt = opt || {};
    const D = DOCS[key]; if (!D) return;
    if (D.renja && EP.renjaReady && !EP.renjaReady()) return EP.toast('Kolom Renja belum tersedia di database.', true);
    if (D.sakip && EP.sakipReady && !EP.sakipReady()) return EP.toast('Data SAKIP belum termuat. Muat ulang halaman.', true);
    const ys = EP.years(), st = { y: ys.includes(EP.state.year) ? EP.state.year : ys[0], P: !!P0, ex: {} };
    const EXD = typeof D.ex === 'function' ? D.ex() : (D.ex || []);
    EXD.forEach((f) => { st.ex[f.id] = f.def; });
    Object.keys(opt.ex || {}).forEach((k) => { if (k in st.ex) st.ex[k] = String(opt.ex[k]); });
    if (D.special === 'pohon') {
      return EP.modal({
        title: 'Pratinjau — ' + D.label, size: 'sm',
        body: `<p class="muted" style="margin-top:0;font-size:13px;line-height:1.55">${esc(D.ket)} ${EP.tree && EP.tree.layer ? '' : 'Buka menu Cascading sekali terlebih dahulu agar gambar pohon tersedia.'}</p>`,
        foot: `<button class="btn" data-close>Tutup</button><button class="btn" id="ck-svg">${EP.icon('download')} SVG</button><button class="btn primary" id="ck-png">${EP.icon('download')} PNG</button>`,
        onMount: (m) => {
          const go = (fn) => () => { if (!EP.tree || !EP.tree.layer) { m.close(); location.hash = '#/pohon'; return EP.toast('Pohon dibuka; ulangi unduh dari menu Cetak.'); } fn(); };
          m.el.querySelector('#ck-png').onclick = go(() => EP.tree.exportPNG()); m.el.querySelector('#ck-svg').onclick = go(() => EP.tree.exportSVG());
        }
      });
    }
    if (D.special === 'json') {
      return EP.modal({
        title: 'Pratinjau — ' + D.label, size: 'sm',
        body: `<p style="margin-top:0">${EP.state.nodes.length} node dan ${(EP.state.ind || []).length} indikator akan disimpan.</p>`,
        foot: `<button class="btn" data-close>Tutup</button><button class="btn primary" id="ck-json">${EP.icon('download')} Unduh JSON</button>`,
        onMount: (m) => { m.el.querySelector('#ck-json').onclick = () => { const clean = EP.state.nodes.map(({ children, inds, parent, depth, paguTotal, ...r }) => r); EP.download(`eplanner-cadangan_${EP.stamp()}.json`, JSON.stringify({ app: 'e-planner', versi: 1, dibuat: new Date().toISOString(), settings: EP.state.settings, nodes: clean, indikator: EP.state.ind }, null, 1), 'application/json'); }; }
      });
    }
    // Pratinjau bergaya penampil PDF (EP.docViewer)
    // tahun & periode mengikuti pilihan Tahun di kanan atas aplikasi (tanpa pilihan di pratinjau)
    if (!P0 && D.per && EP.per && EP.per() === 'P') st.P = true;
    const ctl = `
      ${EXD.map((f) => `<label>${esc(f.label)} <select data-ex="${f.id}">${f.opts.map(([v, t]) => `<option value="${v}"${st.ex[f.id] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join('')}`;
    const canEd = EP.canEdit();
    const ctl2 = `<label>Arah <select id="ck-or"><option value="">Asli</option><option value="landscape">Mendatar</option><option value="portrait">Tegak</option></select></label>
      <label>Teks judul <select id="ck-fj"><option value="">Asli</option>${[7, 8, 9, 10, 11, 12, 13, 14, 16].map((v) => `<option value="${v}">${v} pt</option>`).join('')}</select></label>
      <label>Teks tabel <select id="ck-ft"><option value="">Asli</option>${[4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 10, 11].map((v) => `<option value="${v}">${v} pt</option>`).join('')}</select></label>
      ${canEd ? '<button class="dv-pill" id="ck-ed" title="Edit judul, isi tabel dan TTD langsung di dokumen" style="height:34px;padding:0 14px">✎ Edit</button><button class="dv-pill hidden" id="ck-sv" style="height:34px;padding:0 14px;background:#2F80D8;color:#fff;border-color:#2F80D8">Simpan</button><button class="dv-pill hidden" id="ck-cn" style="height:34px;padding:0 14px">Batal</button>' : ''}`;
    let cur = null, xlsHtml = null;
    EP.docViewer({
      title: lbl(key, D).label, controls: ctl + ctl2, side: !!opt.side, fileName: () => fileNameOf(key, D, st),
      marginKey: 'doc:' + key, onXls: (doc, raw, name, mg) => (EP.htmlToXlsx ? EP.htmlToXlsx((mg || ((h) => h))((xlsHtml && xlsHtml()) || raw || (cur && cur.html)), name) : tableToXlsx(doc, cur.titles, name)),
      onMount: (v) => {
        const $ = (s) => v.el.querySelector(s);
        const perOpts = () => { const p = $('#ck-p'); if (p) p.innerHTML = `<option value="">Renja ${st.y}</option><option value="P"${st.P ? ' selected' : ''}>Renja-P ${st.y}</option>`; };
        // edit & format tersimpan di ep_cetak_doc: var '' = format dokumen; var = tahun|periode|pilihan = hasil edit
        const E = { prefs: {}, snaps: {}, editing: false };
        const vk = () => JSON.stringify([st.y, st.P ? 'P' : '', st.ex]);
        const ttdOf = (d) => { const a = [...d.querySelectorAll('.ttd,.sigs,table.sg')].filter((e) => !(e.parentElement && e.parentElement.closest('.ttd,.sigs,table.sg'))); return a[a.length - 1] || null; };
        const ttdEl = ttdOf;
        const FMT = (html) => {
          const p = E.prefs; let h = String(html);
          {
            // kertas selalu A4; arah mengikuti dokumen kecuali dipilih di menu Arah
            const cur0 = (h.match(/@page\s*\{[^}]*?size\s*:\s*([^;}]+)/i) || [])[1] || 'A4 landscape';
            const paper = 'A4', ori = p.orient || (/portrait/i.test(cur0) ? 'portrait' : 'landscape');
            const sz2 = paper.toUpperCase() === 'F4' ? (ori === 'landscape' ? '330mm 215mm' : '215mm 330mm') : paper + ' ' + ori;
            h = /@page\s*\{[^}]*?size\s*:/i.test(h) ? h.replace(/(@page\s*\{[^}]*?size\s*:\s*)([^;}]+)/i, '$1' + sz2) : h.replace(/<style>/i, `<style>@page{size:${sz2}}`);
          }
          let css = '';
          if (p.ft) css += `table td,table th{font-size:${p.ft}pt!important}`;
          if (p.fj) css += `.hd,.judul,.title,.ttl,h1,h2,h3{font-size:${p.fj}pt!important}`;
          if (css) h = h.replace(/<\/head>/i, `<style id="ck-fmt">${css}</style></head>`);
          // lebar kolom & TTD diterapkan ke HTML (bukan hanya tampilan) agar cetak dan ekspor Excel sama dengan pratinjau
          try {
            const dd = new DOMParser().parseFromString(h, 'text/html');
            const tbs = [...dd.querySelectorAll('table')].filter((t) => !t.parentElement.closest('table'));
            tbs.forEach((t, i) => {
              t.setAttribute('data-ti', i);
              const W = (p.colW || {})[i]; if (!W || !W.length) return;
              t.querySelectorAll(':scope > colgroup').forEach((c) => c.remove());
              const cg = dd.createElement('colgroup'); cg.innerHTML = W.map((w) => `<col style="width:${w}%">`).join(''); t.insertBefore(cg, t.firstChild);
              t.style.tableLayout = 'fixed'; t.style.width = t.style.width || '100%';
            });
            const T = p.ttd || {}, TH = (p.ttdH || {})[vk()], el = ttdOf(dd);
            if (el && (TH || T.x || T.y || T.fs || T.al)) {
              if (TH) el.innerHTML = TH;
              el.style.position = 'relative';
              if (T.al) [el, ...el.querySelectorAll('div,td,p')].forEach((x) => { x.style.textAlign = T.al; });
            }
            h = '<!doctype html>' + dd.documentElement.outerHTML;
          } catch (er) { console.warn('fmt', er); }
          return h;
        };
        const show = () => {
          const snap = E.snaps[vk()];
          v.set(FMT(snap || cur.html), { flat: E.editing });
          v.sub((D.per ? perLbl(st.y, st.P) : (D.yr ? 'Tahun ' + st.y : lbl(key, D).ket || '')) + ' · ' + (D.group || 'Dokumen') + (snap ? ' · diedit manual' : '') + (E.editing ? ' · mode edit' : ''));
          if (E.editing) { const f = v.frame(); const on = () => { const d = f.contentDocument; if (d && d.body) { d.designMode = 'on'; d.body.style.outline = 'none'; } }; f.addEventListener('load', on, { once: true }); }
        };
        const render = () => {
          cur = D.fn(st.y, st.P, false, st.ex); const tt = v.el.querySelector('.dv-tt .t'); if (tt) tt.textContent = fileNameOf(key, D, st);
          show();
        };
        const syncSel = () => { [['#ck-pp', 'paper'], ['#ck-or', 'orient'], ['#ck-fj', 'fj'], ['#ck-ft', 'ft']].forEach(([id, k]) => { const s0 = $(id); if (s0) s0.value = E.prefs[k] != null ? String(E.prefs[k]) : ''; }); };
        const savePrefs = async () => { if (!canEd) return; const { error } = await EP.sb.from('ep_cetak_doc').upsert({ doc: key, var: '', prefs: E.prefs, updated_at: new Date().toISOString() }); if (error) EP.toast('Format gagal disimpan: ' + error.message, true); };
        [['#ck-pp', 'paper'], ['#ck-or', 'orient'], ['#ck-fj', 'fj'], ['#ck-ft', 'ft']].forEach(([id, k]) => { const s0 = $(id); if (s0) s0.onchange = () => { if (s0.value) E.prefs[k] = s0.value; else delete E.prefs[k]; show(); savePrefs(); }; });
        const btn = (on) => { ['#ck-sv', '#ck-cn'].forEach((x) => { const b = $(x); if (b) b.classList.toggle('hidden', !on); }); const b = $('#ck-ed'); if (b) b.classList.toggle('hidden', on); };
        if ($('#ck-ed')) {
          $('#ck-ed').onclick = () => { E.editing = true; btn(true); show(); };
          $('#ck-cn').onclick = () => { E.editing = false; btn(false); show(); };
          $('#ck-sv').onclick = async () => {
            const d = v.doc(); if (!d) return;
            d.designMode = 'off'; d.querySelectorAll('td,th').forEach((x) => { x.style.outline = ''; }); d.querySelectorAll('td[style=""],th[style=""]').forEach((x) => x.removeAttribute('style')); ['#dv-deco', '#dv-print', '#ck-fmt', '#ck-ttd-css'].forEach((x) => { const n = d.querySelector(x); if (n) n.remove(); }); d.querySelectorAll('.ck-ttd-tb').forEach((x) => x.remove()); d.querySelectorAll('th[style]').forEach((x) => { x.style.cursor = ''; if (!x.getAttribute('style')) x.removeAttribute('style'); }); d.querySelectorAll('th[title]').forEach((x) => x.removeAttribute('title')); d.querySelectorAll('.ck-ttd').forEach((x) => { x.classList.remove('ck-ttd'); x.removeAttribute('title'); }); d.body.style.zoom = ''; d.body.style.outline = ''; if (!d.body.getAttribute('style')) d.body.removeAttribute('style');
            const html = '<!doctype html>' + d.documentElement.outerHTML;
            const { error } = await EP.sb.from('ep_cetak_doc').upsert({ doc: key, var: vk(), html, updated_at: new Date().toISOString() });
            if (error) { EP.toast('Gagal menyimpan: ' + error.message, true); d.designMode = 'on'; return; }
            E.snaps[vk()] = html; E.editing = false; btn(false); show(); EP.toast('Hasil edit disimpan');
          };
        }
        // ---- TTD: geser, rata teks, ukuran, edit teks (seperti pratinjau Data Teknis) ----
        const TT = () => (E.prefs.ttd = E.prefs.ttd || {});
        const SVG2 = (p2) => `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${p2}</svg>`;
        const hookTtd = () => {
          if (E.editing) return; const d = v.doc(); if (!d || !d.body) return; const el = ttdEl(d); if (!el) return;
          const T = E.prefs.ttd || {}, H = (E.prefs.ttdH || {})[vk()];
          const setAl = (al) => { [el, ...el.querySelectorAll('div,td,p')].forEach((x) => { x.style.textAlign = al || ''; }); };
          el.style.position = 'relative'; el.style.left = (T.x || 0) + 'mm'; el.style.top = (T.y || 0) + 'mm'; el.style.zoom = T.fs ? T.fs / 100 : ''; if (T.al) setAl(T.al);
          if (!canEd) return;
          if (!d.getElementById('ck-ttd-css')) { const st2 = d.createElement('style'); st2.id = 'ck-ttd-css'; st2.textContent = `.ck-ttd-tb{position:absolute;top:-30px;left:50%;transform:translateX(-50%);display:none;gap:2px;background:#fff;border:1px solid #CBD5E1;border-radius:8px;padding:2px;box-shadow:0 2px 8px rgba(15,23,42,.15);z-index:9;font:12px Arial,sans-serif;white-space:nowrap;zoom:1}
            .ck-ttd:hover .ck-ttd-tb,.ck-ttd[contenteditable] .ck-ttd-tb,.ck-ttd.drag .ck-ttd-tb{display:flex}.ck-ttd{outline:1px dashed transparent;cursor:move}.ck-ttd:hover{outline-color:#93C5FD}.ck-ttd[contenteditable]{cursor:text;outline:1px solid #2F80D8}
            .ck-ttd-tb b{display:flex;align-items:center;justify-content:center;gap:3px;min-width:24px;height:22px;border-radius:5px;color:#334155;cursor:pointer;font-weight:400;padding:0 4px}.ck-ttd-tb b:hover{background:#EEF4FF;color:#1D4ED8}.ck-ttd-tb b.on{background:#DBEAFE;color:#1D4ED8}
            @media print{.ck-ttd-tb{display:none!important}.ck-ttd{outline:0!important}}`; d.head.appendChild(st2); }
          el.classList.add('ck-ttd'); el.title = 'Seret untuk menggeser · klik 2x untuk mengedit teks';
          const tb = d.createElement('span'); tb.className = 'ck-ttd-tb'; tb.contentEditable = 'false';
          const al = T.al || '';
          tb.innerHTML = `<b data-a="drag" title="Seret untuk menggeser">${SVG2('<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>')}&nbsp;Geser</b>`
            + [['left', '<path d="M3 6h18M3 10h12M3 14h18M3 18h12"/>'], ['center', '<path d="M3 6h18M6 10h12M3 14h18M6 18h12"/>'], ['right', '<path d="M3 6h18M9 10h12M3 14h18M9 18h12"/>']].map(([k, p2]) => `<b data-a="${k}" class="${al === k ? 'on' : ''}" title="Rata ${k === 'left' ? 'kiri' : k === 'center' ? 'tengah' : 'kanan'}">${SVG2(p2)}</b>`).join('')
            + `<b data-a="fs-" title="Perkecil">A−</b><b data-a="fsv" style="cursor:default">${T.fs || 100}%</b><b data-a="fs+" title="Perbesar">A+</b><b data-a="edit" title="Edit teks">✎</b><b data-a="reset" title="Kembalikan TTD ke bawaan">↺</b>`;
          el.appendChild(tb);
          const clean = () => { const c = el.cloneNode(true); c.querySelectorAll('.ck-ttd-tb').forEach((x) => x.remove()); return c.innerHTML; };
          let editing = false;
          const startEdit = () => { editing = true; el.contentEditable = 'true'; el.focus(); };
          const finish = () => { if (!editing) return; editing = false; el.removeAttribute('contenteditable'); const h = clean(); E.prefs.ttdH = E.prefs.ttdH || {}; E.prefs.ttdH[vk()] = h; savePrefs(); EP.toast('TTD disimpan'); };
          tb.addEventListener('mousedown', (e) => {
            const b = e.target.closest('b[data-a]'); if (!b || b.dataset.a === 'drag') return; e.preventDefault(); e.stopPropagation();
            const a = b.dataset.a, t = TT();
            if (a === 'fsv') return;
            if (a === 'edit') return startEdit();
            if (a === 'reset') { delete E.prefs.ttd; if (E.prefs.ttdH) delete E.prefs.ttdH[vk()]; savePrefs(); show(); return; }
            if (a === 'fs-' || a === 'fs+') { t.fs = Math.max(60, Math.min(180, (t.fs || 100) + (a === 'fs+' ? 10 : -10))); el.style.zoom = t.fs / 100; tb.querySelector('[data-a="fsv"]').textContent = t.fs + '%'; savePrefs(); return; }
            t.al = a; setAl(a); tb.querySelectorAll('b[data-a]').forEach((x) => x.classList.toggle('on', x === b)); savePrefs();
          });
          el.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return; const viaH = !!e.target.closest('b[data-a="drag"]');
            if (editing && !viaH) return; if (e.target.closest('.ck-ttd-tb') && !viaH) return;
            e.preventDefault();
            const t = TT(), zm = (parseFloat(d.body.style.zoom) || 1) * (parseFloat(el.style.zoom) || 1), mm = 96 / 25.4, x0 = e.clientX, y0 = e.clientY, X0 = t.x || 0, Y0 = t.y || 0;
            let X = X0, Y = Y0; el.classList.add('drag');
            const mv = (ev) => { X = Math.round((X0 + (ev.clientX - x0) / zm / mm) * 2) / 2; Y = Math.round((Y0 + (ev.clientY - y0) / zm / mm) * 2) / 2; el.style.left = X + 'mm'; el.style.top = Y + 'mm'; };
            const up = () => { d.removeEventListener('mousemove', mv); d.removeEventListener('mouseup', up); el.classList.remove('drag'); if (X !== X0 || Y !== Y0) { t.x = X; t.y = Y; savePrefs(); } };
            d.addEventListener('mousemove', mv); d.addEventListener('mouseup', up);
          });
          el.addEventListener('dblclick', (e) => { if (editing || e.target.closest('.ck-ttd-tb')) return; startEdit(); });
          el.addEventListener('focusout', (e) => { if (e.relatedTarget && el.contains(e.relatedTarget)) return; setTimeout(() => { if (d.activeElement !== el) finish(); }, 0); });
          el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); el.blur(); finish(); } });
        };
        // ---- lebar kolom: tarik garis di tepi kanan judul kolom; klik ganda = lebar otomatis ----
        const hookCols = () => {
          if (E.editing || !canEd) return; const d = v.doc(); if (!d || !d.body || d._crHook) return; d._crHook = 1;
          // tanpa elemen tambahan di sel (sel ber-position membuat garis tabel tertutup): tepi kanan judul kolom dideteksi dari posisi kursor
          const edgeTh = (e) => { const th = e.target.closest && e.target.closest('table[data-ti] th'); if (!th) return null; const t = th.closest('table'), hr = t.tHead ? t.tHead : null; if (hr && !hr.contains(th)) return null; const r = th.getBoundingClientRect(); return e.clientX >= r.right - 5 && e.clientX <= r.right + 1 ? th : null; };
          let curTh = null;
          d.addEventListener('mousemove', (e) => { if (d.body.classList.contains('ck-crd')) return; const th = edgeTh(e); if (curTh && curTh !== th) curTh.style.cursor = ''; if (th) { th.style.cursor = 'col-resize'; th.title = 'Tarik untuk mengubah lebar kolom · klik 2x = lebar otomatis'; } curTh = th; });
          const gridOf = (t) => { const G = []; [...t.rows].forEach((r, ri) => { G[ri] = G[ri] || []; let ci = 0; [...r.cells].forEach((c) => { while (G[ri][ci]) ci++; for (let a = 0; a < (c.rowSpan || 1); a++) for (let b2 = 0; b2 < (c.colSpan || 1); b2++) { G[ri + a] = G[ri + a] || []; G[ri + a][ci + b2] = c; } ci += c.colSpan || 1; }); }); return G; };
          d.addEventListener('dblclick', (e) => { const th = edgeTh(e); if (!th) return; e.preventDefault(); const ti = th.closest('table').dataset.ti; if (E.prefs.colW) delete E.prefs.colW[ti]; savePrefs(); show(); });
          d.addEventListener('mousedown', (e) => {
            const th = edgeTh(e); if (!th || e.button !== 0) return; e.preventDefault(); e.stopPropagation();
            const t = th.closest('table'), G = gridOf(t), N = Math.max(...G.map((r) => r.length));
            let c1 = -1; G.forEach((row) => row.forEach((c, i) => { if (c === th) c1 = Math.max(c1, i); })); if (c1 < 0) return;
            const Wd = Array(N).fill(0); G.forEach((row) => row.forEach((c, i) => { if (c && (c.colSpan || 1) === 1 && !Wd[i]) Wd[i] = c.offsetWidth; }));
            const tot = t.offsetWidth, known = Wd.reduce((a, b) => a + b, 0), miss = Wd.filter((x) => !x).length; for (let i = 0; i < N; i++) if (!Wd[i]) Wd[i] = Math.max(12, (tot - known) / Math.max(1, miss));
            let cg = t.querySelector(':scope > colgroup'); if (cg) cg.remove(); cg = d.createElement('colgroup'); cg.innerHTML = Wd.map((w) => `<col style="width:${w}px">`).join(''); t.insertBefore(cg, t.firstChild); t.style.tableLayout = 'fixed';
            const cols = [...cg.children], zm = parseFloat(d.body.style.zoom) || 1, x0 = e.clientX, a0 = Wd[c1], nx = c1 + 1 < N ? c1 + 1 : -1, b0 = nx >= 0 ? Wd[nx] : 0;
            d.body.classList.add('ck-crd'); d.body.style.cursor = 'col-resize'; d.body.style.userSelect = 'none';
            const mv = (ev) => { let dx = (ev.clientX - x0) / zm; dx = Math.max(12 - a0, nx >= 0 ? Math.min(dx, b0 - 12) : dx); Wd[c1] = a0 + dx; cols[c1].style.width = Wd[c1] + 'px'; if (nx >= 0) { Wd[nx] = b0 - dx; cols[nx].style.width = Wd[nx] + 'px'; } };
            const up = () => { d.removeEventListener('mousemove', mv); d.removeEventListener('mouseup', up); d.body.classList.remove('ck-crd'); d.body.style.cursor = ''; d.body.style.userSelect = '';
              const S = Wd.reduce((a, b) => a + b, 0) || 1; E.prefs.colW = E.prefs.colW || {}; E.prefs.colW[t.dataset.ti] = Wd.map((w) => Math.round((w / S) * 10000) / 100); savePrefs(); show(); };
            d.addEventListener('mousemove', mv); d.addEventListener('mouseup', up);
          }, true);
        };
        v.frame().addEventListener('load', () => setTimeout(() => { hookTtd(); hookCols(); }, 40));
        xlsHtml = () => FMT(E.snaps[vk()] || cur.html);
        perOpts(); render();
        EP.sb.from('ep_cetak_doc').select('var,prefs,html').eq('doc', key).then(({ data }) => {
          (data || []).forEach((r) => { if (r.var === '') E.prefs = r.prefs || {}; else if (r.html) E.snaps[r.var] = r.html; });
          syncSel(); if ((data || []).length) show();
        });
        const ySel = $('#ck-y'); if (ySel) ySel.onchange = () => { st.y = ySel.value; perOpts(); render(); };
        const pSel = $('#ck-p'); if (pSel) pSel.onchange = () => { st.P = pSel.value === 'P'; render(); };
        v.el.querySelectorAll('[data-ex]').forEach((sx) => { sx.onchange = () => { st.ex[sx.dataset.ex] = sx.value; render(); }; });
      }
    });
  };

  // Tombol Cetak di menu: jendela kanan berisi pilihan dokumen cetak sesuai menu (seperti menu Cetak)
  EP.cetakMenu = function (keys, P0, opt) {
    opt = opt || {};
    const all = docList(), cust = keys.filter((k) => typeof k === 'object');
    const list = cust.length ? cust.map((d, i) => ['c' + i, d]) : all.filter(([k]) => keys.includes(k)).sort((a, b) => keys.indexOf(a[0]) - keys.indexOf(b[0]));
    if (!list.length) return EP.toast('Belum ada dokumen cetak untuk menu ini.', true);
    if (!document.getElementById('ck-side-css')) {
      const cs = document.createElement('style'); cs.id = 'ck-side-css';
      cs.textContent = `.ck-side{position:fixed;top:0;right:0;bottom:0;width:min(440px,100vw);background:#fff;z-index:58;border-left:1px solid #DADCE0;box-shadow:-12px 0 32px rgba(15,23,42,.18);display:flex;flex-direction:column;animation:ckIn .18s ease-out}
        @keyframes ckIn{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}
        .ck-side-h{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--line-2,#E6E9EF);border-top:4px solid var(--primary)}
        .ck-side-h>svg{flex:none;width:20px;height:20px;color:var(--primary)}.ck-side-h .icon-btn svg{width:16px;height:16px}
        .ck-side-h h3{margin:0;font-size:16px;font-weight:700;color:var(--primary-ink,#0F172A);flex:1}
        .ck-side-b{overflow:auto;flex:1;padding:6px 0}
        .ck-side-g{padding:10px 16px 4px;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--primary)}
        .ck-side-i{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;border:0;background:none;padding:9px 16px;cursor:pointer;font:inherit;border-left:3px solid transparent}
        .ck-side-i:hover{background:var(--primary-tint,#F5F6F8);border-left-color:var(--primary)}
        .ck-side-i.on{background:var(--primary-soft,#E6F0FF);border-left-color:var(--primary)}
        .ck-side-i .no{flex:none;width:24px;color:#94A3B8;font-size:12px;padding-top:2px;text-align:right}
        .ck-side-i b{display:block;font-size:13.5px;color:#0F172A}.ck-side-i span{display:block;font-size:12px;color:#64748B;line-height:1.4;margin-top:2px}
        .ck-side-i svg{flex:none;width:18px;height:18px;color:var(--primary);margin-top:1px}
        .ck-side-f{padding:10px 16px;border-top:1px solid var(--line-2,#E6E9EF);font-size:12px;color:#64748B}
        @media (min-width:1100px){body:has(.ck-side) .dv.dv-side{right:min(440px,100vw);width:min(1040px,calc(100vw - 440px))}}`;
      document.head.appendChild(cs);
    }
    document.querySelectorAll('.ck-side').forEach((x) => x.remove());
    const el = document.createElement('aside'); el.className = 'ck-side'; el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="ck-side-h">${EP.icon('print')}<h3>${esc(opt.title || 'Cetak')}</h3><button class="icon-btn" data-ck-x title="Tutup" aria-label="Tutup">✕</button></div>
      <div class="ck-side-b">${list.map(([k, d], i) => `${!i || list[i - 1][1].group !== d.group ? `<div class="ck-side-g">${esc(d.group || 'Lainnya')}</div>` : ''}<button type="button" class="ck-side-i" data-ck="${k}"><span class="no">${cust.length ? +k.slice(1) + 1 : all.findIndex((x) => x[0] === k) + 1}.</span><div style="flex:1;min-width:0"><b>${esc(d.label)}</b><span>${esc(d.ket || '')}</span></div>${EP.icon('print')}</button>`).join('')}</div>
      <div class="ck-side-f">Klik nama dokumen yang ingin dicetak.</div>`;
    document.body.appendChild(el);
    const close = () => { el.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.dv')) close(); };
    document.addEventListener('keydown', onKey);
    el.querySelector('[data-ck-x]').onclick = close;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ck]'); if (!b) return;
      el.querySelectorAll('.ck-side-i').forEach((x) => x.classList.toggle('on', x === b));
      const ck = b.dataset.ck; if (cust.length) return cust[+ck.slice(1)].run();
      EP.cetakPreview(ck, P0, { side: true, ex: opt.ex || {} });
    });
  };

  // Menu Cetak & Ekspor: satu baris per dokumen
  // nama & keterangan tampilan daftar Data SAKIP (ep_settings.cetak_label); judul pratinjau/cetak tidak berubah
  const lblMap = () => { try { return JSON.parse(settings().cetak_label || '{}') || {}; } catch (_) { return {}; } };
  const lbl = (k, d) => { const o = lblMap()[k] || {}; return { label: o.label || d.label, ket: o.ket != null && o.ket !== '' ? o.ket : d.ket || '' }; };
  EP.views.ekspor = function (view) {
    const list = docList();
    view.innerHTML = `<div class="card"><div class="card-h"><h3>Data SAKIP</h3></div>
      <style>.ck-tbl td,.ck-tbl th{padding-top:4px;padding-bottom:4px;line-height:1.35;vertical-align:middle}.ck-tbl .btn.sm{padding:3px 9px}
        .ck-tbl tr[data-row]{cursor:${EP.can('admin') ? 'grab' : 'default'}}.ck-tbl tr.ck-drag{opacity:.45}.ck-tbl tr.ck-over-t td{box-shadow:inset 0 2px 0 #2F80D8}.ck-tbl tr.ck-over-b td{box-shadow:inset 0 -2px 0 #2F80D8}
        .ck-tbl a.ck-nm:hover{color:#2F80D8!important;text-decoration:underline!important}.ck-hd{color:#9CA3AF;margin-right:6px;font-size:13px;letter-spacing:-2px;user-select:none}</style><div class="tbl-wrap"><table class="tbl ck-tbl"><thead><tr><th style="width:44px">No</th><th>Dokumen</th><th>Keterangan</th><th style="width:60px"></th></tr></thead><tbody>
      ${list.map(([k, d], i) => `${!i || list[i - 1][1].group !== d.group ? `<tr><td colspan="4" style="background:#EEF4FF;font-weight:700;color:#1D4ED8;letter-spacing:.04em;text-transform:uppercase;font-size:12px">${esc(d.group || 'Lainnya')}</td></tr>` : ''}<tr data-row="${k}" data-grp="${esc(d.group || '')}"${EP.can('admin') ? ' draggable="true"' : ''}><td class="c" style="white-space:nowrap">${EP.can('admin') ? '<span class="ck-hd" title="Seret untuk mengubah urutan">⋮⋮</span>' : ''}${i + 1}</td><td style="white-space:nowrap"><a href="#" class="ck-nm" data-ck="${k}" draggable="false" title="Pratinjau" style="font-weight:700;color:inherit;text-decoration:none">${esc(lbl(k, d).label)}</a></td><td class="muted" style="font-size:12.5px">${esc(lbl(k, d).ket)}</td>
        <td style="text-align:right">${EP.can('admin') ? `<button class="icon-btn" data-ed="${k}" title="Ubah nama dokumen & keterangan" aria-label="Ubah" style="color:#2F80D8">${EP.icon('edit')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div></div>`;
    if (EP.can('admin')) {
      const tb = view.querySelector('.ck-tbl tbody'); let drag = null;
      const clr = () => tb.querySelectorAll('.ck-over-t,.ck-over-b').forEach((r) => r.classList.remove('ck-over-t', 'ck-over-b'));
      tb.addEventListener('dragstart', (e) => { const r = e.target.closest('tr[data-row]'); if (!r) return; drag = r; r.classList.add('ck-drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', r.dataset.row); } catch (_) {} });
      tb.addEventListener('dragend', () => { if (drag) drag.classList.remove('ck-drag'); drag = null; clr(); });
      tb.addEventListener('dragover', (e) => {
        const r = e.target.closest('tr[data-row]'); if (!drag || !r || r === drag || r.dataset.grp !== drag.dataset.grp) return;
        e.preventDefault(); clr(); const bx = r.getBoundingClientRect(); r.classList.add(e.clientY < bx.top + bx.height / 2 ? 'ck-over-t' : 'ck-over-b');
      });
      tb.addEventListener('drop', async (e) => {
        const r = e.target.closest('tr[data-row]'); if (!drag || !r || r === drag || r.dataset.grp !== drag.dataset.grp) return;
        e.preventDefault(); const after = r.classList.contains('ck-over-b'); clr();
        r.parentNode.insertBefore(drag, after ? r.nextSibling : r);
        const v = JSON.stringify([...tb.querySelectorAll('tr[data-row]')].map((x) => x.dataset.row));
        const { error } = await EP.sb.from('ep_settings').upsert([{ k: 'cetak_order', v }]);
        if (error) { EP.toast('Urutan gagal disimpan: ' + error.message, true); return EP.views.ekspor(view); }
        EP.state.settings.cetak_order = v; EP.views.ekspor(view); EP.toast('Urutan disimpan');
      });
    }
    view.onclick = (e) => {
      const b = e.target.closest('[data-ck]'); if (b) { e.preventDefault(); return EP.cetakPreview(b.dataset.ck); }
      const n = e.target.closest('[data-ed]'); if (!n || !EP.can('admin')) return;
      const k = n.dataset.ed, d = DOCS[k], cur = lbl(k, d);
      const m = EP.modal({ title: 'Ubah Nama & Keterangan', size: 'sm',
        body: `<label style="display:block;font-size:12.5px;font-weight:600;color:#334155;margin-bottom:5px">Dokumen</label><input class="input" id="ce-l" value="${esc(cur.label)}" style="width:100%"><label style="display:block;font-size:12.5px;font-weight:600;color:#334155;margin:12px 0 5px">Keterangan</label><textarea class="input" id="ce-k" rows="4" style="width:100%;height:auto;padding:8px 10px;line-height:1.45">${esc(cur.ket)}</textarea>
          <p class="muted" style="font-size:12px;margin:8px 0 0">Hanya mengubah daftar di menu ini; judul pratinjau dan dokumen cetak tetap. Kosongkan untuk kembali ke nama/keterangan bawaan.</p>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ce-sv">Simpan</button>' });
      m.el.querySelector('#ce-sv').onclick = async () => {
        const L = lblMap(), l = m.el.querySelector('#ce-l').value.trim(), kt = m.el.querySelector('#ce-k').value.trim();
        const o = {}; if (l && l !== d.label) o.label = l; if (kt && kt !== (d.ket || '')) o.ket = kt;
        if (Object.keys(o).length) L[k] = o; else delete L[k];
        const v = JSON.stringify(L);
        const { error } = await EP.sb.from('ep_settings').upsert([{ k: 'cetak_label', v }]);
        if (error) return EP.toast(error.message, true);
        EP.state.settings.cetak_label = v; m.close(); EP.toast('Tersimpan'); EP.views.ekspor(view);
      };
    };
  };
})();
