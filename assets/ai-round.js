const form = document.querySelector('.ai-round-form');
const receipt = document.querySelector('.round-receipt');
const submitButton = form.querySelector('[type=submit]');
const status = form.querySelector('.round-status');
const fields = form.elements;
let submitting = false;
fields.submission_id.value = crypto.randomUUID();
form.querySelector('.no-numbers').hidden = false;

function syncAnswerFields() {
  for (const input of form.querySelectorAll('[data-answer]')) {
    input.disabled = fields.no_numbers.checked;
    input.required = !fields.no_numbers.checked;
  }
  fields.reply.required = fields.no_numbers.checked;
}
fields.no_numbers.addEventListener('change', syncAnswerFields);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting) return;
  const data = new URLSearchParams(new FormData(form));
  submitting = true;
  submitButton.disabled = true;
  for (const group of form.querySelectorAll('fieldset')) group.disabled = true;
  status.textContent = 'Saving round…';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: data
    });
    const result = await response.json();
    if (!response.ok || result.receipt !== data.get('submission_id')) {
      throw new Error(result.error || 'The round could not be confirmed. Please try again.');
    }
    status.textContent = '';
    form.hidden = true;
    receipt.querySelector('.receipt-detail').textContent = 'Round ' + data.get('round') + ' was saved.';
    receipt.hidden = false;
    receipt.focus();
  } catch (error) {
    status.textContent = error instanceof SyntaxError || error instanceof TypeError
      ? 'Could not confirm the submission. Your entries are still here. Please retry.'
      : error.message;
  } finally {
    for (const group of form.querySelectorAll('fieldset')) group.disabled = false;
    submitButton.disabled = false;
    submitting = false;
  }
});

receipt.querySelector('button').addEventListener('click', () => {
  for (const input of form.querySelectorAll('[data-new-round]')) input.value = '';
  fields.no_numbers.checked = false;
  syncAnswerFields();
  fields.round.value = fields.round.valueAsNumber + 1;
  fields.submission_id.value = crypto.randomUUID();
  receipt.hidden = true;
  form.hidden = false;
  fields.round.focus();
});
