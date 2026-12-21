// Subjects: the teacher manages the list, students must pick one before uploading.
let subjectList = [];

async function loadSubjects() {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient.from('subjects').select('id, name').order('name');
  if (error) return console.warn('Run migration 007_subjects.sql:', error.message);
  subjectList = data;
  const select = document.getElementById('reg-subject'), chosen = select.value;
  select.replaceChildren(new Option(data.length ? 'Select subject' : 'No subjects yet. Ask your teacher.', ''),
    ...data.map(s => new Option(s.name, s.name)));
  select.value = data.some(s => s.name === chosen) ? chosen : '';
  document.getElementById('subject-items').replaceChildren(...data.map(s => {
    const row = document.createElement('div'), name = document.createElement('span'), del = document.createElement('button');
    row.className = 'subject-row'; name.textContent = s.name; del.type = 'button'; del.textContent = 'Remove';
    del.onclick = async () => {
      if (!confirm(`Remove ${s.name}? Past submissions keep it.`)) return;
      const { error } = await supabaseClient.from('subjects').delete().eq('id', s.id);
      if (error) alert('Could not remove: ' + error.message);
      loadSubjects();
    };
    row.append(name, del);
    return row;
  }));
}

async function addSubject(e) {
  e.preventDefault();
  const input = document.getElementById('subject-name'), name = input.value.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!name) return;
  if (subjectList.some(s => s.name === name)) return alert('That subject is already on the list.');
  const { error } = await supabaseClient.from('subjects').insert({ name });
  if (error) return alert('Could not add. Exit admin, log in again, and check migration 007. ' + error.message);
  input.value = '';
  loadSubjects();
}

window.addEventListener('load', loadSubjects);
window.addEventListener('hashchange', loadSubjects);
