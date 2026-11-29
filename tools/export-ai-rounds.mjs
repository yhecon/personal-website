import { getStore } from '@netlify/blobs';
import { writeFile } from 'node:fs/promises';

const destination = process.argv[2];
const siteID = process.env.NETLIFY_SITE_ID;
const token = process.env.NETLIFY_AUTH_TOKEN;
if (!siteID || !token || !destination) {
  throw new Error('Set NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN and provide a new CSV output path.');
}
const store = getStore({name: 'ai-classroom-rounds', siteID, token, consistency: 'strong'});
const columns = ['submission_id', 'received_at', 'experiment', 'student_code', 'platform', 'version',
  'round', 'unit', 'stake', 'kept', 'given', 'other_fruit', 'apple_price', 'other_price', 'apples',
  'other_quantity', 'no_numbers', 'prompt', 'reply'];
const rows = [columns];
for await (const {blobs} of store.list({prefix: 'rounds/', paginate: true})) {
  for (const {key} of blobs) {
    const item = await store.get(key, {type: 'json'});
    const id = key.split('/').pop().replace(/\.json$/, '');
    for (const record of item.records ?? [item.record]) {
      const submission_id = item.records ? id + ':' + record.round : id;
      const data = {...record, received_at: item.received_at, submission_id};
      rows.push(columns.map(col => data[col]));
    }
  }
}
function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
await writeFile(destination, '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n', {flag: 'wx', mode: 0o600});
console.log('Exported ' + (rows.length - 1) + ' rounds.');
