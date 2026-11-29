import { randomUUID } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const experiments = new Set(['fixed-sharing', 'variable-sharing', 'fruit-budget']);
class InputError extends Error {}

function parseRound(params) {
  function text(key, max, required = true) {
    const value = (params.get(key) || '').trim();
    if (required && !value) throw new InputError('Missing field: ' + key.replaceAll('_', ' ') + '.');
    if (value.length > max) throw new InputError('Please shorten the ' + key.replaceAll('_', ' ') + ' field.');
    return value;
  }
  function number(key, positive = false) {
    const value = Number(text(key, 64));
    if (!Number.isFinite(value) || (positive && value <= 0)) {
      throw new InputError(key.replaceAll('_', ' ') + ' must be a ' + (positive ? 'positive ' : '') + 'number.');
    }
    return value;
  }

  const experiment = text('experiment', 24);
  if (!experiments.has(experiment)) throw new InputError('Unknown experiment.');
  const round = number('round', true);
  if (!Number.isInteger(round) || round > 100000) throw new InputError('Enter a whole round number from 1 to 100000.');
  const stake = number('stake', true);
  if (experiment !== 'variable-sharing' && stake !== 100) throw new InputError('This experiment uses a budget of 100.');
  const noNumbers = params.get('no_numbers') === 'yes';
  const record = {
    experiment, round, stake, student_code: text('student_code', 80),
    platform: text('platform', 100), version: text('version', 160, false) || 'unknown', unit: text('unit', 30),
    prompt: text('prompt', 8000), reply: text('reply', 10000, noNumbers), no_numbers: noNumbers
  };
  if (experiment === 'fruit-budget') {
    record.other_fruit = text('other_fruit', 80);
    record.apple_price = number('apple_price', true);
    record.other_price = number('other_price', true);
    record.apples = noNumbers ? null : number('apples');
    record.other_quantity = noNumbers ? null : number('other_quantity');
  } else {
    record.kept = noNumbers ? null : number('kept');
    record.given = noNumbers ? null : number('given');
  }
  return record;
}

function readBatch(body) {
  let batch;
  try {
    batch = JSON.parse(body);
  } catch {
    throw new InputError('Invalid submission format.');
  }
  if (!Array.isArray(batch?.rounds) || !batch.rounds.length || batch.rounds.length > 20) {
    throw new InputError('Submit between 1 and 20 rounds.');
  }
  if (batch.website) throw new InputError('Invalid submission.');
  // Older sheets sent the prompt and AI in each round.
  const group = Object.hasOwn(batch, 'prompt') || Object.hasOwn(batch, 'platform')
    ? {prompt: batch.prompt, platform: batch.platform, version: batch.version ?? ''}
    : {};
  const seen = new Set();
  const records = batch.rounds.map((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new InputError('Invalid round.');
    const values = {...row, ...group, experiment: batch.experiment, student_code: batch.student_code, unit: batch.unit};
    if (batch.experiment !== 'variable-sharing') values.stake = 100;
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(values)) {
      if (typeof value !== 'string' && typeof value !== 'number') throw new InputError('Invalid field in row ' + (index + 1) + '.');
      params.set(name, String(value));
    }
    let record;
    try {
      record = parseRound(params);
    } catch (error) {
      if (error instanceof InputError) throw new InputError('Round ' + (index + 1) + ' in submission: ' + error.message);
      throw error;
    }
    if (seen.has(record.round)) throw new InputError('Duplicate round number.');
    seen.add(record.round);
    return record;
  });
  return {records, id: batch.submission_id};
}

export default async function collect(request) {
  if (request.method !== 'POST') return new Response('Use POST.', {status: 405, headers: {Allow: 'POST'}});
  const type = request.headers.get('content-type')?.split(';')[0].trim();
  const batch = type === 'application/json';
  if (!batch && type !== 'application/x-www-form-urlencoded') return Response.json({error: 'Use the classroom form.'}, {status: 415});
  const limit = batch ? 2000000 : 240000;
  if (Number(request.headers.get('content-length')) > limit) return new Response(null, {status: 413});
  const body = await request.text();
  if (Buffer.byteLength(body) > limit) return new Response(null, {status: 413});
  try {
    let id, payload, first, count;
    if (batch) {
      const submission = readBatch(body);
      id = submission.id;
      payload = {records: submission.records};
      first = submission.records[0];
      count = submission.records.length;
    } else {
      const params = new URLSearchParams(body);
      if (params.get('website')) return new Response(null, {status: 400});
      first = parseRound(params);
      id = params.get('submission_id') || randomUUID();
      payload = {record: first};
      count = 1;
    }
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new InputError('Invalid submission reference. Reload the exercise.');
    }
    const store = getStore({name: 'ai-classroom-rounds', consistency: 'strong'});
    const folder = first.student_code === '__deployment_check__' ? 'checks' : 'rounds';
    const key = folder + '/' + first.experiment + '/' + id + '.json';
    const result = await store.setJSON(key, {received_at: new Date().toISOString(), ...payload}, {onlyIfNew: true});
    if (!result.modified) {
      const existing = await store.get(key, {type: 'json'});
      const field = batch ? 'records' : 'record';
      if (JSON.stringify(existing?.[field]) !== JSON.stringify(payload[field])) {
        return Response.json({error: 'An earlier version of this submission was already saved. Your changes have not been submitted.'}, {status: 409});
      }
    }
    if (!batch && !request.headers.get('accept')?.includes('application/json')) {
      return Response.redirect(new URL('/research-demo-thanks.html', request.url), 303);
    }
    return Response.json({receipt: id, count}, {status: result.modified ? 201 : 200, headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    const inputError = error instanceof InputError;
    return Response.json({error: inputError ? error.message : 'Storage is temporarily unavailable. Please retry.'},
      {status: inputError ? 422 : 503});
  }
}
