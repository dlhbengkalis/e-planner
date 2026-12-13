/* e-planner — Profil akun (pojok kanan atas): foto, nama, jabatan, email, no. HP.
   Disimpan lewat fungsi ep_update_my_profile (hanya kolom aman milik pengguna sendiri). */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const P = { d: null };
  const $ = (s) => document.querySelector(s);
  async function loadMe() {
    if (!EP.sb || !EP.state.user) return null;
    const { data: { user } } = await EP.sb.auth.getUser();
    const { data } = await EP.sb.from('ep_profiles').select('id,email,nama,jabatan,no_hp,foto').eq('id', EP.state.user.id).maybeSingle();
    P.d = Object.assign({}, data || {}, { authEmail: user && user.email });
    // email login yang sudah dikonfirmasi disamakan ke profil
    if (data && user && user.email && data.email !== user.email) { try { await EP.sb.rpc('ep_update_my_profile', { p_nama: data.nama, p_jabatan: data.jabatan, p_no_hp: data.no_hp, p_foto: data.foto, p_email: user.email }); P.d.email = user.email; } catch (e) { /* abaikan */ } }
    paint(); return P.d;
  }
  function paint() {
    const d = P.d; if (!d) return;
    EP.state.foto = d.foto || null; if (EP.paintAkun) EP.paintAkun();
    const av = $('#avatar'); if (av) { if (d.foto) { av.innerHTML = `<img src="${d.foto}" alt="">`; av.classList.add('has-img'); } else { av.textContent = String(d.nama || d.email || 'A').trim().charAt(0).toUpperCase(); av.classList.remove('has-img'); } }
    const nm = $('#user-name'); if (nm && d.nama && nm.textContent !== d.nama) nm.textContent = d.nama;
    const rl = $('#user-role'); if (rl && d.jabatan) rl.textContent = d.jabatan; else if (rl && EP.ROLE && EP.state.user) rl.textContent = EP.ROLE[EP.state.user.role] || '';
  }
  const st = document.createElement('style');
  st.textContent = `.avatar.has-img{padding:0;overflow:hidden;background:#fff}.avatar.has-img img{width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit}
  .pf-ph{display:flex;gap:16px;align-items:center;margin-bottom:14px}.pf-ph .pic{width:84px;height:84px;border-radius:50%;background:#EEF1F6;display:grid;place-items:center;overflow:hidden;font-size:32px;font-weight:700;color:#5B6478;flex:none;border:1px solid #DDE1E8}
  .pf-ph .pic img{width:100%;height:100%;object-fit:cover}.pf-ph .btns{display:flex;gap:8px;flex-wrap:wrap}`;
  document.head.appendChild(st);

  // perkecil foto ke 256 px (JPEG) agar ringan disimpan
  const shrink = (file) => new Promise((ok, no) => {
    const fr = new FileReader(); fr.onerror = () => no(new Error('Berkas tidak terbaca'));
    fr.onload = () => { const im = new Image(); im.onerror = () => no(new Error('Berkas bukan gambar')); im.onload = () => {
      const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d');
      const k = Math.min(im.width, im.height), sx = (im.width - k) / 2, sy = (im.height - k) / 2;
      x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.drawImage(im, sx, sy, k, k, 0, 0, S, S); ok(c.toDataURL('image/jpeg', 0.85)); }; im.src = fr.result; };
    fr.readAsDataURL(file);
  });

  async function edit() {
    const d = (await loadMe()) || {}; let foto = d.foto || null;
    const ini = String(d.nama || d.email || 'A').trim().charAt(0).toUpperCase();
    EP.modal({
      title: 'Profil Akun', size: 'sm',
      body: `<div class="pf-ph"><div class="pic" id="pf-pic">${foto ? `<img src="${foto}" alt="">` : esc(ini)}</div>
          <div><div class="btns"><label class="btn sm">Ganti foto<input type="file" id="pf-f" accept="image/*" hidden></label><button class="btn sm" id="pf-rm" type="button">Hapus foto</button></div>
          <div class="muted" style="font-size:12px;margin-top:6px">JPG/PNG, dipotong persegi otomatis.</div></div></div>
        <div class="field"><label>Nama</label><input class="input" id="pf-nm" value="${esc(d.nama || '')}"></div>
        <div class="field"><label>Jabatan</label><input class="input" id="pf-jb" value="${esc(d.jabatan || '')}"></div>
        <div class="field"><label>Email</label><input class="input" id="pf-em" type="email" value="${esc(d.authEmail || d.email || '')}"><div class="muted" style="font-size:12px;margin-top:4px">Mengganti email akan mengirim tautan konfirmasi ke email baru; email login berubah setelah dikonfirmasi.</div></div>
        <div class="field"><label>No. HP</label><input class="input" id="pf-hp" inputmode="tel" value="${esc(d.no_hp || '')}"></div><div class="err" id="pf-e"></div>`,
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="pf-ok">Simpan</button>',
      onMount: (m) => {
        const q = (s) => m.el.querySelector(s);
        q('#pf-f').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { foto = await shrink(f); q('#pf-pic').innerHTML = `<img src="${foto}" alt="">`; } catch (err) { q('#pf-e').textContent = err.message; } };
        q('#pf-rm').onclick = () => { foto = null; q('#pf-pic').textContent = String(q('#pf-nm').value || 'A').trim().charAt(0).toUpperCase(); };
        q('#pf-ok').onclick = async () => {
          const b = q('#pf-ok'); b.disabled = true; q('#pf-e').textContent = '';
          try {
            const nama = q('#pf-nm').value.trim(), em = q('#pf-em').value.trim();
            if (!nama) throw new Error('Nama wajib diisi.');
            const { error } = await EP.sb.rpc('ep_update_my_profile', { p_nama: nama, p_jabatan: q('#pf-jb').value.trim(), p_no_hp: q('#pf-hp').value.trim(), p_foto: foto, p_email: null });
            if (error) throw new Error(error.message);
            let note = '';
            if (em && em.toLowerCase() !== String(d.authEmail || '').toLowerCase()) {
              const r = await EP.sb.auth.updateUser({ email: em }); if (r.error) throw new Error('Email: ' + r.error.message);
              note = ' Periksa email baru untuk konfirmasi.';
            }
            if (EP.state.user) EP.state.user.nama = nama;
            m.close(); await loadMe(); EP.toast('Profil tersimpan.' + note);
          } catch (err) { q('#pf-e').textContent = err.message; b.disabled = false; }
        };
      }
    });
  }
  EP.editProfil = edit;

  // tombol "Edit profil" di menu akun (kanan atas & kiri bawah)
  const addBtn = (id) => { const mnu = document.getElementById(id); if (!mnu || mnu.querySelector('[data-act="profil"]')) return; const b = document.createElement('button'); b.dataset.act = 'profil'; b.textContent = 'Edit profil'; mnu.insertBefore(b, mnu.firstChild); };
  const init = () => { addBtn('user-menu'); addBtn('akun-menu'); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act="profil"]'); if (!b) return; b.parentElement.classList.add('hidden'); edit(); });
  // muat foto/jabatan setiap kali tampilan akun diisi ulang (setelah login)
  let last = '';
  const watch = () => { const n = $('#user-name'); if (!n) return; new MutationObserver(() => { const id = EP.state.user && EP.state.user.id; if (id && id !== last) { last = id; loadMe().catch(() => {}); } else if (P.d) paint(); }).observe(n, { childList: true, characterData: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  setTimeout(() => { if (EP.state.user && !P.d) { last = EP.state.user.id; loadMe().catch(() => {}); } }, 2500);
})();
