/* e-planner — Dalev (Pengendalian & Evaluasi): ringkasan per triwulan dari data Realisasi (SAKIP).
   Meniru alur Dalev pada SIPD: pantau serapan anggaran & capaian kinerja Renja per program/kegiatan,
   kelengkapan isian, catatan kendala, dan pintasan cetak Form E-81 (Monev). Tanpa tabel baru. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const V = { tw: String(Math.min(4, Math.max(1, Math.ceil((new Date().getMonth() + 1) / 3)))), lv: 'program', q: '', f: '' };
  const TWL = { 1: 'TW I', 2: 'TW II', 3: 'TW III', 4: 'TW IV' };
  const rp = (v) => (v ? Math.round(v).toLocaleString('id-ID') : '-');
  const pc = (v) => (v == null || !isFinite(v) ? '-' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%');
  // kategori capaian mengikuti Permendagri 86/2017 (verifikasi regulasi terbaru bila diperlukan)
  const kat = (p) => (p == null ? ['Belum ada data', '#94A3B8'] : p > 90 ? ['Sangat Tinggi', '#16A34A'] : p > 75 ? ['Tinggi', '#65A30D'] : p > 65 ? ['Sedang', '#CA8A04'] : p > 50 ? ['Rendah', '#EA580C'] : ['Sangat Rendah', '#DC2626']);
  const CSS = `<style>
    .dl-k{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-bottom:14px}
    .dl-k>div{background:#fff;border-radius:8px;padding:12px 14px;box-shadow:0 1px 3px rgba(16,24,40,.06)}
    .dl-k small{display:block;color:#8C96A3;font-size:12px;margin-bottom:4px}.dl-k b{font-size:20px;color:#2E3A47}
    .dl-t{width:100%;border-collapse:collapse;font-size:13px}.dl-t th{background:#F8FAFC;text-align:center;padding:7px 8px;border:1px solid #E5E7EB;font-size:12px;position:sticky;top:0}
    .dl-t td{padding:6px 8px;border:1px solid #EEF1F3;vertical-align:middle}.dl-t td.r{text-align:right;white-space:nowrap}.dl-t td.c{text-align:center}
    .dl-b{height:6px;border-radius:9px;background:#E5E7EB;overflow:hidden;margin-top:3px}.dl-b i{display:block;height:100%}
    .dl-p{display:inline-block;padding:1px 9px;border-radius:99px;color:#fff;font-size:11.5px;font-weight:600;white-space:nowrap}
    .dl-w{font-size:12px;color:#B45309}
    @media(max-width:900px){.dl-k{grid-template-columns:repeat(2,1fr)}}
  </style>`;
  EP.views.dalev = function (view) {
    const C = EP.sakipCalc;
    if (!C || !EP.sakipReady || !EP.sakipReady()) { view.innerHTML = '<div class="card card-b">Data Realisasi belum dapat dimuat. Muat ulang halaman (Ctrl+F5).</div>'; return; }
    const y = EP.state.year, tw = V.tw;
    const subs = C.ordered(['subkegiatan']);
    let pagu = 0, ren = 0, rel = 0, filled = 0;
    const subRow = (s) => { const p = C.paguN(s, y), r = C.relN(s, y, tw), t = C.renN(s, y, tw); return { s, p, r, t }; };
    const rows = subs.map(subRow);
    rows.forEach((o) => { pagu += o.p || 0; ren += o.t || 0; rel += o.r || 0; if (o.r != null) filled++; });
    const tot = rows.filter((o) => o.p > 0).length;
    const capAll = (() => { const a = C.ordered(['program']).map((n) => C.capN(y, n, tw)).filter((x) => x != null); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; })();
    const nar = EP.narGet ? EP.narGet(y, tw) : {};
    const narOk = !!(nar && Object.keys(nar).some((k) => k[0] !== '_' && String(nar[k] || '').trim()));
    const lvOpt = [['program', 'Program'], ['kegiatan', 'Kegiatan'], ['subkegiatan', 'Sub Kegiatan']];
    const q = V.q.trim().toLowerCase();
    let list = C.ordered([V.lv]).filter((n) => !q || [n.kode, C.nm(n)].some((x) => x && String(x).toLowerCase().includes(q)));
    const data = list.map((n) => { const p = C.paguN(n, y), r = C.relN(n, y, tw), t = C.renN(n, y, tw), sp = p && r != null ? (r / p) * 100 : null, cp = C.capN(y, n, tw), ss = C.subsOf(n), kosong = ss.filter((x) => C.paguN(x, y) > 0 && C.relN(x, y, tw) == null).length; return { n, p, r, t, sp, cp, kosong, nss: ss.length }; })
      .filter((o) => (V.f === 'kosong' ? o.kosong > 0 : V.f === 'rendah' ? (o.sp != null && o.sp < 50) || (o.cp != null && o.cp < 50) : true));
    view.innerHTML = CSS + `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Dalev <span class="muted" style="font-weight:400;font-size:13px">· Pengendalian & Evaluasi Renja ${esc(y)} s.d. ${TWL[tw]}</span></h3><div class="spacer"></div>
      <select class="input" id="dl-tw" style="width:auto;height:34px">${[1, 2, 3, 4].map((k) => `<option value="${k}"${tw == k ? ' selected' : ''}>${TWL[k]}</option>`).join('')}</select>
      <button class="btn sm" id="dl-isi">Isi realisasi</button><button class="btn sm" id="dl-e81">Cetak Form E-81</button></div>
      <div class="card-b"><div class="dl-k">
        <div><small>Pagu Renja</small><b>${rp(pagu)}</b></div>
        <div><small>Realisasi anggaran</small><b>${rp(rel)}</b></div>
        <div><small>Serapan anggaran</small><b>${pc(pagu ? (rel / pagu) * 100 : null)}</b></div>
        <div><small>Capaian kinerja (rata-rata program)</small><b>${pc(capAll)}</b></div>
        <div><small>Kelengkapan isian</small><b>${filled}/${tot}</b><small>sub kegiatan berpagu${narOk ? ' · narasi terisi' : ' · narasi kendala belum diisi'}</small></div></div>
      <div class="sk-top" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <select class="input" id="dl-lv" style="width:150px;height:32px">${lvOpt.map(([v, t]) => `<option value="${v}"${V.lv === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <select class="input" id="dl-f" style="width:200px;height:32px"><option value="">Semua</option><option value="kosong"${V.f === 'kosong' ? ' selected' : ''}>Realisasi belum diisi</option><option value="rendah"${V.f === 'rendah' ? ' selected' : ''}>Serapan/capaian &lt; 50%</option></select>
        <input class="input" id="dl-q" placeholder="Cari kode / uraian" style="width:240px;height:32px" value="${esc(V.q)}"></div>
      <div style="max-height:calc(100vh - 380px);overflow:auto;border:1px solid #E5E7EB;border-radius:8px"><table class="dl-t"><thead><tr><th style="min-width:300px">Uraian</th><th>Pagu (Rp)</th><th>Rencana s.d. ${TWL[tw]}</th><th>Realisasi s.d. ${TWL[tw]}</th><th style="min-width:110px">Serapan</th><th style="min-width:110px">Capaian kinerja</th><th>Kategori</th><th>Catatan</th></tr></thead><tbody>
      ${data.map((o) => { const [kt, kc] = kat(o.cp), bar = (v) => `${pc(v)}<div class="dl-b"><i style="width:${Math.max(0, Math.min(100, v || 0))}%;background:${v == null ? '#CBD5E1' : v >= 75 ? '#16A34A' : v >= 50 ? '#F59E0B' : '#DC2626'}"></i></div>`;
        return `<tr><td><span class="mono muted">${esc(EP.kodeShort ? EP.kodeShort(o.n) : o.n.kode || '')}</span> ${esc(C.nm(o.n))}</td><td class="r">${rp(o.p)}</td><td class="r">${rp(o.t)}</td><td class="r">${rp(o.r)}</td><td>${bar(o.sp)}</td><td>${bar(o.cp)}</td><td class="c"><span class="dl-p" style="background:${kc}">${kt}</span></td>
          <td class="dl-w">${o.kosong ? o.kosong + ' sub kegiatan belum diisi' : ''}${o.sp != null && o.sp < 50 ? (o.kosong ? '<br>' : '') + 'Serapan rendah' : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted" style="text-align:center;padding:18px">Tidak ada data.</td></tr>'}
      </tbody></table></div>
      <p class="muted" style="font-size:12px;margin:10px 0 0">Sumber: isian menu Realisasi (anggaran & kinerja per triwulan) dan pagu Renja. Kategori capaian: &gt;90 Sangat Tinggi, &gt;75 Tinggi, &gt;65 Sedang, &gt;50 Rendah, selainnya Sangat Rendah (Permendagri 86/2017; periksa regulasi terbaru). Kendala/faktor pendorong diisi di menu Realisasi → tombol narasi.</p></div></div>`;
    view.querySelector('#dl-tw').onchange = (e) => { V.tw = e.target.value; EP.views.dalev(view); };
    view.querySelector('#dl-lv').onchange = (e) => { V.lv = e.target.value; EP.views.dalev(view); };
    view.querySelector('#dl-f').onchange = (e) => { V.f = e.target.value; EP.views.dalev(view); };
    let tq; view.querySelector('#dl-q').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { V.q = e.target.value; EP.views.dalev(view); const i = view.querySelector('#dl-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); };
    view.querySelector('#dl-isi').onclick = () => { location.hash = '#/sakip'; };
    view.querySelector('#dl-e81').onclick = () => { if (EP.cetakMenu) EP.cetakMenu(['monev', 'evrenstra'], false, { title: 'Cetak — Dalev (Form E-81)', ex: { tw: V.tw } }); else EP.toast('Modul cetak belum siap', true); };
  };
})();
