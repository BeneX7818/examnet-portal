// Upload portal: replaces the registration submit, table and login with file-aware versions.
const TEACHER_EMAIL = 'teacher@examnet.local'; // must match migration 006 and Supabase Auth
const BUCKET = 'submissions', MAX_MB = 50, MAX_FILES = 5;

async function handleStudentSubmit(e) {
  e.preventDefault();
  if (!supabaseClient) return alert('Cannot reach the server. Try again.');
  if (!(await verifyRegistrationOpen()) || !validateFullName()) return;
  const fullName = document.getElementById('reg-fullname').value.trim();
  const course = document.getElementById('reg-course').value, room = document.getElementById('reg-room').value;
  const subject = document.getElementById('reg-subject').value;
  if (!subject) return alert('Select a subject first.');
  const need = subjectNeed(); // hidden fields are ignored
  const picked = need === 'video' ? [] : [...document.getElementById('reg-files').files];
  const link = need === 'files' ? '' : document.getElementById('reg-link').value.trim();
  if (link && !/^https:\/\/(drive|docs)\.google\.com\/[^\s"'<>]+$/.test(link)) return alert('Paste a Google Drive link that starts with https://drive.google.com/');
  if ((need === 'files' || need === 'both') && !picked.length) return alert('This subject needs at least one file.');
  if ((need === 'video' || need === 'both') && !link) return alert('This subject needs your video link.');
  if (!picked.length && !link) return alert('Choose a file or paste your video link.');
  if (picked.length > MAX_FILES) return alert(`Choose up to ${MAX_FILES} files.`);
  const video = picked.find(f => f.type.startsWith('video/') || /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|3gp|mpe?g|m2ts|mts)$/i.test(f.name));
  if (video) return alert(`${video.name} is a video. Upload it to Google Drive and paste the link in the Video link field.`);
  const big = picked.find(f => f.size > MAX_MB * 1048576);
  if (big) return alert(`${big.name} is over ${MAX_MB} MB. Compress it and try again.`);
  const btn = document.getElementById('submit-btn');
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const dup = await findNameDuplicate(fullName, room, null);
    if (dup.match || !dup.verified) return alert(dup.match ? 'You already submitted for this subject. Ask your teacher to delete your record first.' : 'Could not check for duplicates. Try again.');
    const folder = crypto.randomUUID(), files = [];
    for (const [i, f] of picked.entries()) {
      btn.innerText = `Uploading ${i + 1} of ${picked.length}...`;
      const path = `${folder}/${i}.${f.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const { error } = await supabaseClient.storage.from(BUCKET).upload(path, f, { contentType: f.type || undefined });
      if (error) return alert(`Upload failed: ${error.message}`);
      files.push({ path, name: f.name, size: f.size });
    }
    const { error } = await supabaseClient.from('exam_registrations').insert([{
      full_name: fullName, username: 'u_' + folder, default_password: '-', course, room_number: room, subject, files, video_link: link || null,
      ...(termsReady && activeTermId ? { term_id: activeTermId } : {})
    }]);
    if (error) return alert(friendlyDbError(error, 'Insert'));
    showSuccess(fullName, subject, room, link ? [...files, { name: 'Video (Google Drive link)' }] : files);
    loadRegistrations();
  } catch (err) {
    alert('Connection lost. Try again.');
  } finally {
    btn.disabled = false; btn.innerText = 'Submit';
  }
}

async function handleAdminLogin(e) {
  e.preventDefault();
  const box = document.getElementById('admin-pass');
  const { error } = await supabaseClient.auth.signInWithPassword({ email: TEACHER_EMAIL, password: box.value });
  if (error) return alert('Incorrect password, or the teacher account is not set up yet.');
  sessionStorage.setItem('examnet_admin_auth', 'true');
  box.value = ''; location.hash = '#dashboard';
}
window.addEventListener('hashchange', () => {
  if (!sessionStorage.getItem('examnet_admin_auth')) supabaseClient?.auth.signOut();
});

async function openFile(id, i, download) {
  const f = studentsData.find(s => s.id === id).files[i];
  const { data, error } = await supabaseClient.storage.from(BUCKET).createSignedUrl(f.path, 3600, download ? { download: f.name } : undefined);
  if (error) return alert('Could not open the file. Exit admin and log in again.');
  const ext = f.path.split('.').pop();
  const tag = /^(mp4|webm|mov|m4v)$/.test(ext) ? 'video' : /^(mp3|wav|ogg|m4a)$/.test(ext) ? 'audio' : /^(jpe?g|png|gif|webp)$/.test(ext) ? 'img' : /^(pdf|txt)$/.test(ext) ? 'iframe' : null;
  if (download || !tag) { location.href = download ? data.signedUrl : data.signedUrl + '&download='; return; }
  const d = document.createElement('dialog'), close = document.createElement('button'), view = document.createElement(tag);
  d.className = 'viewer'; close.textContent = 'Close'; close.onclick = () => d.close(); d.onclose = () => d.remove();
  view.src = data.signedUrl; view.controls = true;
  d.append(close, view); document.body.append(d); d.showModal();
}

const removeRecordRow = deleteRecord;
deleteRecord = async function (id) {
  const paths = (studentsData.find(s => s.id === id)?.files || []).map(f => f.path);
  if (!confirm('Delete this submission and its files?')) return;
  if (paths.length) {
    const { error } = await supabaseClient.storage.from(BUCKET).remove(paths);
    if (error) return alert('Could not delete the files: ' + error.message);
  }
  const ask = window.confirm; window.confirm = () => true; // already confirmed above
  try { await removeRecordRow(id); } finally { window.confirm = ask; }
};

function renderTable() {
  const tbody = document.getElementById('student-table-body');
  if (!tbody) return;
  // Subject options come from the loaded submissions; keep the current pick if it still exists.
  const subjectFilter = document.getElementById('filter-subject');
  if (subjectFilter) {
    const chosen = subjectFilter.value;
    const names = [...new Set(studentsData.map(s => s.subject).filter(Boolean))].sort();
    subjectFilter.replaceChildren(new Option('All Subjects', 'ALL'), ...names.map(n => new Option(n, n)));
    subjectFilter.value = names.includes(chosen) ? chosen : 'ALL';
  }
  const val = (id, d) => document.getElementById(id)?.value || d;
  const q = val('admin-search', '').toLowerCase(), c = val('filter-course', 'ALL'), r = val('filter-room', 'ALL'), sub = val('filter-subject', 'ALL');
  const rows = studentsData.filter(s => `${s.full_name} ${s.subject || ''}`.toLowerCase().includes(q) && (c === 'ALL' || s.course === c) && (r === 'ALL' || s.room_number === r) && (sub === 'ALL' || s.subject === sub));
  document.getElementById('empty-state').classList.toggle('hidden', rows.length > 0);
  tbody.innerHTML = rows.map(s => `<tr>
    <td class="py-3.5 px-6 font-semibold text-white">${escapeHtml(s.full_name)}</td>
    <td class="py-3.5 px-6 text-xs">${escapeHtml(s.course)}</td>
    <td class="py-3.5 px-6 text-xs">${escapeHtml(s.room_number)}</td>
    <td class="py-3.5 px-6 text-xs">${escapeHtml(s.subject || '-')}</td>
    <td class="py-3.5 px-6 text-xs">${(s.files || []).map((f, i) => `<div class="file-row"><span>${escapeHtml(f.name)}</span><button onclick="openFile('${s.id}',${i})">Open</button><button onclick="openFile('${s.id}',${i},true)">Download</button></div>`).join('')}${s.video_link ? `<div class="file-row"><a href="${escapeHtml(s.video_link)}" target="_blank" rel="noopener noreferrer"><b>Open video in Drive</b></a></div><div class="video-duration text-gray-400" data-link="${escapeHtml(s.video_link)}"></div>` : ''}${!(s.files || []).length && !s.video_link ? 'No files' : ''}</td>
    <td class="py-3.5 px-6 text-xs">${new Date(s.created_at).toLocaleString()}</td>
    <td class="py-3.5 px-6 text-right">
      <button onclick="openEditStudentModal('${s.id}')" class="p-1.5" title="Edit"><i data-lucide="pencil" class="w-4 h-4"></i></button>
      <button onclick="deleteRecord('${s.id}')" class="p-1.5 text-red-400" title="Delete"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
    </td></tr>`).join('');
  lucide.createIcons();
  fillDurations();
}

function showSuccess(name, subject, room, files) {
  const d = document.createElement('dialog');
  d.className = 'success';
  d.innerHTML = `<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l8 8 15-17"/></svg>
    <h2>Files submitted</h2><p class="who"></p><p class="what"></p><ul></ul>
    <button type="button" class="again">Submit another subject</button><button type="button" class="done">Done</button>`;
  d.querySelector('.who').textContent = name;
  d.querySelector('.what').textContent = `${subject} \u2022 ${room} \u2022 ${new Date().toLocaleString()}`;
  d.querySelector('ul').append(...files.map(f => {
    const li = document.createElement('li');
    li.textContent = f.size === undefined ? f.name : `${f.name} (${(f.size / 1048576).toFixed(1)} MB)`;
    return li;
  }));
  let again = false;
  d.querySelector('.again').onclick = () => { again = true; d.close(); };
  d.querySelector('.done').onclick = () => d.close();
  d.onclose = () => {
    d.remove();
    if (again) { // keep name, course and room
      document.getElementById('reg-files').value = '';
      document.getElementById('reg-link').value = '';
      document.getElementById('reg-subject').value = '';
      applyRequirement();
      scheduleNameDupCheck();
      document.getElementById('reg-subject').focus();
    } else {
      document.getElementById('student-form').reset();
      refreshFullName();
      scheduleNameDupCheck();
    }
  };
  document.body.append(d);
  d.showModal();
}

document.getElementById('reg-files').addEventListener('change', e => {
  if ([...e.target.files].some(f => f.type.startsWith('video/') || /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|3gp|mpe?g|m2ts|mts)$/i.test(f.name))) {
    e.target.value = '';
    alert('Videos cannot be uploaded here. Upload to Google Drive and paste the link in the Video link field.');
  }
});
