// Subjects: the teacher manages the list, students must pick one before uploading.
let subjectList = [];

async function loadSubjects() {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient.from('subjects').select('id, name, requirement').order('name');
  if (error) return console.warn('Run migration 007_subjects.sql:', error.message);
  subjectList = data;
  const select = document.getElementById('reg-subject'), chosen = select.value;
  select.replaceChildren(new Option(data.length ? 'Select subject' : 'No subjects yet. Ask your teacher.', ''),
    ...data.map(s => new Option(s.name, s.name)));
  select.value = data.some(s => s.name === chosen) ? chosen : '';
  applyRequirement();
  document.getElementById('subject-items').replaceChildren(...data.map(s => {
    const row = document.createElement('div'), name = document.createElement('span'), del = document.createElement('button');
    row.className = 'subject-row'; name.textContent = s.name; del.type = 'button'; del.textContent = 'Remove';
    del.onclick = async () => {
      if (!confirm(`Remove ${s.name}? Past submissions keep it.`)) return;
      const { error } = await supabaseClient.from('subjects').delete().eq('id', s.id);
      if (error) alert('Could not remove: ' + error.message);
      loadSubjects();
    };
    const need = document.getElementById('subject-need').cloneNode(true);
    need.removeAttribute('id'); need.value = s.requirement;
    need.onchange = async () => {
      const { error } = await supabaseClient.from('subjects').update({ requirement: need.value }).eq('id', s.id);
      if (error) alert('Could not save: ' + error.message);
      loadSubjects();
    };
    row.append(name, need, del);
    return row;
  }));
}

async function addSubject(e) {
  e.preventDefault();
  const input = document.getElementById('subject-name'), name = input.value.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!name) return;
  if (subjectList.some(s => s.name === name)) return alert('That subject is already on the list.');
  const { error } = await supabaseClient.from('subjects').insert({ name, requirement: document.getElementById('subject-need').value });
  if (error) return alert('Could not add. Exit admin, log in again, and check migration 007. ' + error.message);
  input.value = '';
  loadSubjects();
}

window.addEventListener('load', loadSubjects);
window.addEventListener('hashchange', loadSubjects);

// Show only the fields the chosen subject asks for.
function subjectNeed() {
  const name = document.getElementById('reg-subject').value;
  return subjectList.find(s => s.name === name)?.requirement || 'either';
}
function applyRequirement() {
  const picked = !!document.getElementById('reg-subject').value, need = subjectNeed();
  document.getElementById('field-files').hidden = !picked || need === 'video';
  document.getElementById('field-link').hidden = !picked || need === 'files';
  for (const [id, field] of [['reg-files', 'field-files'], ['reg-link', 'field-link']]) {
    const label = document.querySelector(`label[for="${id}"]`);
    label.dataset.text ||= label.textContent.trim();
    label.textContent = label.dataset.text + (need === 'either' ? ' (at least one of the two)' : ' (required)');
    if (document.getElementById(field).hidden) document.getElementById(id).value = '';
  }
}
document.getElementById('student-form').addEventListener('reset', () => setTimeout(applyRequirement));
