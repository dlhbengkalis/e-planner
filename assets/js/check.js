/* e-planner — Uji keselarasan cascading (indikatif, bukan pengganti reviu formal) */
(function () {
  'use strict';
  const EP = window.EP;

  EP.RULES = {
    R01: { sev: 'kritis', nama: 'Node tanpa indikator kinerja', saran: 'Tetapkan minimal satu indikator yang mengukur pernyataan kinerja node ini.' },
    R02: { sev: 'kritis', nama: 'Jenjang cascading melompat / tidak urut', saran: 'Pastikan urutan Visi → Misi → Tujuan RPJMD → Sasaran RPJMD → Tujuan DLH → Sasaran DLH → Program → Kegiatan → Sub Kegiatan tidak melewati satu jenjang pun.' },
    R03: { sev: 'kritis', nama: 'Kode/nomenklatur program–sub kegiatan kosong', saran: 'Lengkapi kode dan nomenklatur sesuai Kepmendagri tentang klasifikasi, kodefikasi, dan nomenklatur (cek versi terbaru) dan data SIPD.' },
    R04: { sev: 'peringatan', nama: 'Kode tidak menurun dari kode induk', saran: 'Kode kegiatan harus diawali kode program induknya; kode sub kegiatan diawali kode kegiatan induknya.' },
    R05: { sev: 'peringatan', nama: 'Ada target tetapi tanpa pagu', saran: 'Sub kegiatan punya target keluaran tahun ini tetapi pagunya 0. Isi pagu indikatif/DPA, atau ubah target menjadi 0/– bila memang tidak dilaksanakan.' },
    R06: { sev: 'peringatan', nama: 'Indikator tanpa target tahun terpilih', saran: 'Isi target tahun berjalan agar dapat dimasukkan ke Renja, PK, dan LKjIP.' },
    R07: { sev: 'peringatan', nama: 'Indikator tanpa satuan', saran: 'Cantumkan satuan (%, indeks, dokumen, ton, dst.) agar target dapat diukur dan dibandingkan.' },
    R08: { sev: 'peringatan', nama: 'Kinerja belum diturunkan (cascading terputus)', saran: 'Turunkan node ini ke jenjang berikutnya, atau hapus bila tidak lagi relevan.' },
    R09: { sev: 'peringatan', nama: 'Kode ganda', saran: 'Satu kode hanya untuk satu node. Gabungkan atau perbaiki kode yang sama.' },
    R10: { sev: 'peringatan', nama: 'Target 0/kosong padahal ada pagu', saran: 'Anggaran tanpa target keluaran sulit dipertanggungjawabkan; sesuaikan target atau pagu.' },
    R11: { sev: 'saran', nama: 'Indikator program/sasaran tampak bersifat keluaran (output)', saran: 'Indikator tujuan, sasaran, dan program sebaiknya mengukur hasil/dampak (outcome/impact), bukan jumlah keluaran. Cek kembali dengan pedoman penjenjangan kinerja (PermenPANRB terkait – verifikasi versi terbaru).' },
    R12: { sev: 'saran', nama: 'Indikator sub kegiatan bukan keluaran', saran: 'Indikator sub kegiatan umumnya berupa keluaran (output) yang dapat dihitung.' },
    R13: { sev: 'saran', nama: 'Rumusan kinerja belum berbentuk kondisi/hasil', saran: 'Rumuskan sebagai kondisi yang ingin dicapai, misalnya “Meningkatnya …”, “Terkendalinya …”, “Tersedianya …”.' },
    R14: { sev: 'saran', nama: 'Penanggung jawab kosong', saran: 'Cantumkan jabatan penanggung jawab (Kepala Dinas/Kabid/Kasi) untuk penyusunan PK.' },
    R16: { sev: 'saran', nama: 'Sub kegiatan belum diturunkan ke PK & Rencana Aksi', saran: 'Tetapkan pernyataan dan indikator PK, lalu rencana aksi beserta indikator dan targetnya (bisa diimpor dari file RENAKSI).' },
    R17: { sev: 'peringatan', nama: 'Target tidak terukur (tanpa angka)', saran: 'Ganti target seperti “sesuai target DPA/kebutuhan” dengan angka dan satuan yang jelas agar capaian dapat dihitung.' },
    R15: { sev: 'saran', nama: 'Pernyataan kinerja sama dengan induk', saran: 'Kinerja turunan harus lebih spesifik daripada kinerja induknya (hubungan sebab–akibat).' }
  };
  EP.SEV_ORDER = { kritis: 0, peringatan: 1, saran: 2 };
  EP.SEV_LABEL = { kritis: 'Kritis', peringatan: 'Peringatan', saran: 'Saran' };

  const isOutputName = (s) => /^(jumlah|banyaknya|terlaksananya|tersusunnya|frekuensi)\b/i.test(String(s || '').trim());
  const emptyT = (v) => v == null || String(v).trim() === '' || String(v).trim() === '-';
  const zeroT = (v) => emptyT(v) || EP.parseNum(v) === 0;

  EP.check = function () {
    const out = [], y = EP.state.year, L = EP.LEVELS;
    const add = (rule, n, detail) => out.push({ rule, sev: EP.RULES[rule].sev, nodeId: n.id, node: n, detail: detail || '' });
    const kodeMap = new Map();

    EP.flat().forEach((n) => {
      const li = L.indexOf(n.level);
      // R01
      if (!n.inds.length && !['visi', 'misi'].includes(n.level)) add('R01', n);
      // R02
      if (n.parent) {
        const pi = L.indexOf(n.parent.level);
        if (li - pi !== 1) add('R02', n, `Induk: ${EP.LEVEL_LABEL[n.parent.level]} → ${EP.LEVEL_LABEL[n.level]}`);
      } else if (li > 0) add('R02', n, 'Tidak memiliki induk (puncak pohon seharusnya Visi)');
      // R03 / R04 / R09
      if (EP.hasNomenklatur(n.level)) {
        if (!n.kode || !n.nomenklatur) add('R03', n, !n.kode ? 'Kode kosong' : 'Nomenklatur kosong');
        if (n.kode) {
          if (kodeMap.has(n.kode)) add('R09', n, `Sama dengan: ${EP.title(kodeMap.get(n.kode))}`); else kodeMap.set(n.kode, n);
          const p = n.parent;
          if (p && EP.hasNomenklatur(p.level) && p.kode && !n.kode.startsWith(p.kode + '.')) add('R04', n, `${n.kode} ≠ turunan ${p.kode}`);
        }
      }
      // R05
      const pagu = +(n.pagu && n.pagu[y]) || 0;
      if (n.level === 'subkegiatan' && !pagu && n.inds.some((i) => !zeroT(i.targets && i.targets[y]))) add('R05', n, `Tahun ${y}`);
      // indikator
      n.inds.forEach((i) => {
        const t = i.targets && i.targets[y];
        if (emptyT(t)) { if (!EP.isRenaksi(n.level) || n.inds.some((x) => !emptyT(x.targets && x.targets[y]))) add('R06', n, `${i.nama} (${y})`); }
        else if (!/\d/.test(String(t))) add('R17', n, `${i.nama}: “${t}”`);
        if (!i.satuan) add('R07', n, i.nama);
        if (['tujuan', 'sasaran', 'program'].includes(n.level) && (i.jenis === 'output' || isOutputName(i.nama))) add('R11', n, i.nama);
        if (n.level === 'subkegiatan' && i.jenis && i.jenis !== 'output') add('R12', n, i.nama);
      });
      // R10
      if (n.level === 'subkegiatan' && pagu > 0 && n.inds.length && n.inds.every((i) => zeroT(i.targets && i.targets[y]))) add('R10', n, `Pagu ${EP.rpShort(pagu)}, target ${y} = 0/kosong`);
      // R08
      if (!['subkegiatan', 'rencana_aksi'].includes(n.level) && !n.children.length) add('R08', n, `Belum ada ${EP.LEVEL_LABEL[L[li + 1]]}`);
      if (n.level === 'subkegiatan' && !n.children.some((c) => c.level === 'pk')) add('R16', n);
      // R13
      if (['sasaran', 'program', 'kegiatan', 'pk'].includes(n.level)) {
        const w = String(n.kinerja || '').trim().split(/\s+/)[0] || '';
        if (!/nya$/i.test(w)) add('R13', n, `“${n.kinerja.slice(0, 60)}${n.kinerja.length > 60 ? '…' : ''}”`);
      }
      // R14
      if (!n.pj && !EP.isRpjmd(n.level) && !EP.isRenaksi(n.level)) add('R14', n);
      // R15
      if (n.parent && n.parent.kinerja && n.kinerja.trim().toLowerCase() === n.parent.kinerja.trim().toLowerCase()) add('R15', n);
    });
    out.sort((a, b) => EP.SEV_ORDER[a.sev] - EP.SEV_ORDER[b.sev] || a.rule.localeCompare(b.rule));
    return out;
  };

  EP.score = function () {
    const nodes = EP.flat();
    if (!nodes.length) return 0;
    const bad = new Set(EP.issues.filter((i) => i.sev !== 'saran').map((i) => i.nodeId));
    return Math.round(((nodes.length - bad.size) / nodes.length) * 100);
  };
})();
