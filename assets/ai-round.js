const form = document.querySelector('.ai-round-form');
const body = form.querySelector('tbody');
const receipt = document.querySelector('.round-receipt');
const status = form.querySelector('.round-status');
const template = body.rows[0].cloneNode(true);
let submissionId = crypto.randomUUID();
let nextRound = 1;
let submitting = false;

function showRows(start) {
  const rows = [];
  for (let index = 0; index < 20; index++) {
    const row = template.cloneNode(true);
    const number = String(start + index);
    row.querySelector('.row-index').textContent = number;
    row.querySelector('[name=round]').value = number;
    row.querySelector('.no-numbers').hidden = false;
    rows.push(row);
  }
  body.replaceChildren(...rows);
}
showRows(nextRound);
form.noValidate = true;

body.addEventListener('change', event => {
  if (event.target.name !== 'no_numbers') return;
  const row = event.target.closest('tr');
  for (const field of row.querySelectorAll('[data-answer]')) field.disabled = event.target.checked;
});

function validate(field, message) {
  field.setCustomValidity(message);
  if (field.validity.valid) return true;
  const details = field.closest('details');
  if (details) details.open = true;
  field.reportValidity();
  return false;
}

function collectRounds() {
  const rounds = [];
  for (const row of body.rows) {
    const inputs = [...row.querySelectorAll('input:not([type=hidden]),textarea')].filter(field => !field.disabled);
    const started = inputs.some(field => field.type === 'checkbox' ? field.checked : field.value.trim() || field.validity.badInput);
    if (!started) continue;
    const number = row.querySelector('[name=round]').value;
    const data = {round: number};
    const noNumbers = row.querySelector('[name=no_numbers]').checked;
    for (const field of inputs) {
      if (field.type === 'checkbox') {
        if (field.checked) data[field.name] = field.value;
        continue;
      }
      const value = field.value.trim();
      const required = field.hasAttribute('data-required') || (field.name === 'reply' && noNumbers);
      let message = '';
      if (required && !value) message = 'Complete this field in round ' + number + '.';
      else if (field.hasAttribute('data-positive') && Number(value) <= 0) message = 'Enter a value greater than zero.';
      if (!validate(field, message)) {
        status.textContent = 'Please complete round ' + number + '.';
        return null;
      }
      data[field.name] = value;
    }
    rounds.push(data);
  }
  return rounds;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting) return;
  for (const field of form.querySelectorAll('.sheet-session [required]')) {
    if (!validate(field, field.value.trim() ? '' : 'Please complete this field.')) return;
  }
  const rounds = collectRounds();
  if (!rounds) return;
  if (!rounds.length) {
    status.textContent = 'Enter at least one round before submitting.';
    body.querySelector('[data-required]').focus();
    return;
  }
  const payload = {
    experiment: form.elements.experiment.value,
    student_code: form.elements.student_code.value.trim(),
    unit: form.elements.unit.value.trim(),
    platform: form.elements.platform.value.trim(),
    version: form.elements.version.value.trim(),
    prompt: form.elements.prompt.value.trim(),
    website: form.elements.website.value,
    submission_id: submissionId,
    rounds
  };
  submitting = true;
  const controls = [...form.elements].filter(field => !field.disabled);
  for (const field of controls) field.disabled = true;
  status.textContent = 'Saving results…';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok || result.receipt !== submissionId || result.count !== rounds.length) {
      throw new Error(result.error || 'The submission could not be confirmed. Please retry.');
    }
    nextRound = Number(rounds[rounds.length - 1].round) + 1;
    receipt.querySelector('.receipt-detail').textContent = result.count === 1 ? '1 round was saved.' : result.count + ' rounds were saved.';
    status.textContent = '';
    form.hidden = true;
    receipt.hidden = false;
    receipt.focus();
  } catch (error) {
    status.textContent = error instanceof SyntaxError || error instanceof TypeError
      ? 'Could not confirm the submission. Your entries are still here. Please retry.'
      : error.message;
  } finally {
    for (const field of controls) field.disabled = false;
    submitting = false;
  }
});

receipt.querySelector('button').addEventListener('click', () => {
  submissionId = crypto.randomUUID();
  showRows(nextRound);
  receipt.hidden = true;
  form.hidden = false;
  body.querySelector('[data-required]').focus();
});
