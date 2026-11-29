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
    platform: text('platform', 100), version: text('version', 160), unit: text('unit', 30),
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

export default async function collect(request) {
  if (request.method !== 'POST') return new Response('Use POST.', {status: 405, headers: {Allow: 'POST'}});
  if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) {
    return Response.json({error: 'Use the classroom form.'}, {status: 415});
  }
  if (Number(request.headers.get('content-length')) > 240000) return new Response(null, {status: 413});
  const body = await request.text();
  if (body.length > 240000) return new Response(null, {status: 413});
  const params = new URLSearchParams(body);
  if (params.get('website')) return new Response(null, {status: 400});
  try {
    const record = parseRound(params);
    const id = params.get('submission_id') || randomUUID();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new InputError('Invalid submission reference. Reload the exercise.');
    }
    const store = getStore({name: 'ai-classroom-rounds', consistency: 'strong'});
    const folder = record.student_code === '__deployment_check__' ? 'checks' : 'rounds';
    const key = folder + '/' + record.experiment + '/' + id + '.json';
    const result = await store.setJSON(key, {received_at: new Date().toISOString(), record}, {onlyIfNew: true});
    if (!result.modified) {
      const existing = await store.get(key, {type: 'json'});
      if (JSON.stringify(existing?.record) !== JSON.stringify(record)) {
        return Response.json({error: 'This round was already recorded with different answers. Reload to start a new entry.'}, {status: 409});
      }
    }
    if (!request.headers.get('accept')?.includes('application/json')) {
      return Response.redirect(new URL('/research-demo-thanks.html', request.url), 303);
    }
    return Response.json({receipt: id}, {status: result.modified ? 201 : 200, headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    const inputError = error instanceof InputError;
    return Response.json({error: inputError ? error.message : 'Storage is temporarily unavailable. Please retry.'},
      {status: inputError ? 422 : 503});
  }
}
