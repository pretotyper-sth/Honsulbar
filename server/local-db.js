import {contactHash} from './contact-blocks.js';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

class LocalDbError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS = [
  '20260924_toss_login_disconnect.sql',
  '20260924_service_backend.sql',
  '20260924_welcome_2000.sql',
  '20260924_subscription.sql',
  '20260924_admin_ops.sql',
  '20260924_report_guard.sql',
  '20260926_rejoin_visit.sql',
  '20261012_safety_automation.sql',
  '20261014_report_triage.sql',
  '20261016_face_verification.sql',
  '20261024_voice_evidence.sql',
  '20261025_scoped_safety_cleanup.sql',
  '20261101_multi_platform_identity.sql',
  '20261102_android_push.sql',
  '20261102_android_ads.sql',
  '20261102_account_transfer.sql',
  '20261102_play_refund_review.sql',
  '20261102_auth_cleanup.sql',
  '20261108_solo_visit_clock.sql',
  '20261108_z_preview_before_profile.sql',
  '20261109_signup_consent.sql',
  '20261110_full_voice_recordings.sql',
  '20261111_toss_quick_match.sql',
  '20261112_departure_credit.sql',
  '20261112_z_fix_departure_credit.sql',
  '20261112_zz_repeat_first_guest.sql',
  '20261112_zzz_first_guest_order_credit.sql',
  '20261112_zzzz_restore_visit_after_refund.sql',
  '20261115_preserve_solo_seat_time.sql',
  '20261115_z_bar_orientation.sql',
  '20261115_zz_photo_retry_window.sql',
  '20261115_zzz_toss_profile_photo_update.sql',
  '20261115_zzzz_toss_drink_duration.sql',
  '20261116_visit_clock_snapshot.sql',
  '20261116_z_toss_profile_photo_screening.sql',
  '20261117_z_drink_gifts.sql',
  '20261117_zz_swap_auto_decline.sql',
  '20261117_zzz_bar_operations.sql',
  '20261118_operating_drink_minutes.sql',
  '20261122_pair_shell_game.sql',
  '20261126_coupons.sql',
  '20261127_ubl.sql',
  '20261128_contact_blocks.sql',
  '20261128_ubl_monitoring.sql',
  '20261128_solo_departure_entitlements.sql',
  '20261129_waiting_games_review_ubl.sql',
  '20261202_table_magic.sql',
  '20261202_secret_rooms.sql',
  '20261205_solo_shell_game.sql',
  '20261205_bar_game_ubl.sql',
];
const TABLES = new Set([
  'hb_safety_ops', 'hb_voice_evidence', 'hb_voice_consents', 'hb_push_devices', 'hb_android_ad_claims', 'hb_account_transfers', 'hb_auth_cleanup',
  'hb_members', 'hb_sessions', 'hb_tickets', 'hb_outbox', 'hb_visits', 'hb_rooms',
  'hb_ledger', 'hb_notifications', 'hb_waitlist', 'hb_requests', 'hb_focus',
  'toss_login_links', 'hb_orders', 'hb_ad_claims', 'hb_events',
  'hb_contact_phones', 'hb_contact_blocks', 'hb_contact_config', 'hb_coupons', 'hb_coupon_attempts', 'hb_pair_shell_games', 'hb_table_magic', 'hb_secret_sessions', 'hb_secret_declines', 'hb_secret_payments', 'hb_bar_operations', 'hb_photo_checks', 'hb_photo_challenges', 'hb_restrictions', 'hb_photo_access',
]);
const GUESTS = [
  { key: '91880001', nick: '느긋한 토끼', gender: 'male', drink: 'highball', file: '1.jpg' },
  { key: '91880002', nick: '포근한 구름', gender: 'female', drink: 'wine', file: '2.jpg' },
  { key: '91880003', nick: '조용한 여우', gender: 'male', drink: 'beer', file: '3.jpg' },
  { key: '91880004', nick: '반짝이는 달', gender: 'female', drink: 'cocktail', file: '4.jpg' },
];

let boot;

function ident(name) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name) || name.length > 40) throw new LocalDbError('잘못된 요청이에요.', 400);
  return name;
}

function sqlFile(name) {
  return readFileSync(join(root, 'supabase/migrations', name), 'utf8');
}

async function seed(db) {
  const seated = await db.query(`select count(*)::int as n from hb_visits where not coalesce(away,false)`);
  if(process.env.HB_LOCAL_CONTACT_BLOCKS==='1'){
    for(const guest of GUESTS){const {rows}=await db.query('select id from hb_members where toss_key=$1',[guest.key]);if(rows[0])await db.query('select hb_contact_verify($1,$2)',[rows[0].id,contactHash('010'+guest.key.padStart(8,'0').slice(-8))]);}
  }
  if (seated.rows[0].n > 0) return;
  for (const guest of GUESTS) {
    const photoPath = join(root, 'scripts/local-guests', guest.file);
    const photo = existsSync(photoPath)
      ? `data:image/jpeg;base64,${readFileSync(photoPath).toString('base64')}`
      : 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wAAAAD/wAALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEAMQAAAB/wA=';
    const login = await db.query('select hb_login($1) as id', [guest.key]);
    const id = login.rows[0].id;
    if(process.env.HB_LOCAL_CONTACT_BLOCKS==='1')await db.query('select hb_contact_verify($1,$2)',[id,contactHash('010'+guest.key.padStart(8,'0').slice(-8))]);
    await db.query("insert into hb_photo_checks(token_hash,member_id,photo_digest) values(encode(sha256(convert_to('local-seed:'||$1::text,'UTF8')),'hex'),$1::uuid,encode(sha256(convert_to($2,'UTF8')),'hex')) on conflict do nothing",[id,photo]);
    await db.query('select hb_action($1,$2,$3::jsonb)', [id, 'profile', JSON.stringify({
      nickname: guest.nick, gender: guest.gender, photo, photoProof: `local-seed:${id}`, faceConsent: true,
    })]);
    await db.query('select hb_action($1,$2,$3::jsonb)', [id, 'enter', JSON.stringify({
      region: '서울', number: 1, drinkId: guest.drink,
    })]);
  }
  await db.query(`update hb_visits set heartbeat_at=now() where member_id in (select id from hb_members where toss_key like '9188%')`);
  console.log('local db: 서울 1호점에 손님 4명을 넣어 두었어요.');
}

export async function grantLocalTestPoints(db,memberId) {
  if (process.env.HB_LOCAL_DB!=='1'||process.env.HB_DEV_LOGIN!=='1'||process.env.VERCEL_ENV==='production'||process.env.NODE_ENV==='production') return;
  await db.exec('create table if not exists hb_local_test_grants(member_id uuid primary key references hb_members(id) on delete cascade)');
  await db.query(`with granted as (
    insert into hb_local_test_grants(member_id) select id from hb_members where id=$1 and toss_key ~ '^9[0-9]{1,8}$'
    on conflict do nothing returning member_id
  ), topup as (
    select m.id,greatest(0,10000-m.balance) as amount from hb_members m join granted g on g.member_id=m.id for update of m
  ), updated as (
    update hb_members m set balance=m.balance+t.amount from topup t where m.id=t.id returning m.id,t.amount
  ) insert into hb_ledger(member_id,label,amount,reference)
    select id,'로컬 테스트 포인트',amount,'local-test:10000:'||id from updated where amount>0`,[memberId]);
}

async function start() {
  if(process.env.VERCEL_ENV==='production'||process.env.NODE_ENV==='production')throw new LocalDbError('운영 환경에서는 로컬 DB를 사용할 수 없어요.',503);
  console.log('local db: PGlite로 켜요. 프로덕션 DB는 쓰지 않아요.');
  const db = new PGlite(process.env.HB_LOCAL_DB_PATH || join(root, '.local-pg'));
  for (const role of ['anon', 'authenticated', 'service_role']) {
    try { await db.exec(`create role ${role}`); } catch {}
  }
  for (const name of MIGRATIONS) await db.exec(sqlFile(name));
  await db.exec('update hb_ubl_config set is_test=true where id=1');
  if(process.env.HB_LOCAL_CONTACT_BLOCKS==='1')await db.exec('update hb_contact_config set enabled=true where id=1');
  if (process.env.HB_LOCAL_SAFETY_CHECKS !== '1') {
    await db.exec(`create or replace function public.hb_safety_paused() returns boolean language sql stable security definer set search_path=public as $$ select false $$;`);
    await db.query('select hb_sync_safety_time()');
    console.log('local db: 운영 공백에 따른 안전 점검을 로컬에서만 해제했어요.');
  }
  if (process.env.HB_LOCAL_SEED_GUESTS !== '0') {
  await seed(db);
  const members=await db.query("select id from hb_members where toss_key ~ '^9[0-9]{1,8}$'");
  for(const member of members.rows)await grantLocalTestPoints(db,member.id);
  setInterval(() => {
    db.query(`update hb_visits set heartbeat_at=now() where member_id in (select id from hb_members where toss_key like '9188%')`).catch(() => {});
  }, 25000).unref();
  }
  return db;
}

function getDb() {
  boot ||= start();
  return boot;
}

export function parseFilters(search) {
  const params = new URLSearchParams(search);
  const filters = [];
  const values = [];
  let select = '*';
  let order = '';
  let limit = '';
  let offset = '';
  let onConflict = '';
  for (const [rawKey, rawValue] of params.entries()) {
    const key = decodeURIComponent(rawKey);
    const value = decodeURIComponent(rawValue);
    if (key === 'select') { select = value === '*' ? '*' : value.split(',').map(ident).join(', '); continue; }
    if (key === 'limit') { limit = ` limit ${Math.min(200, Math.max(0, Number(value) || 0))}`; continue; }
    if (key === 'offset') { offset = ` offset ${Math.max(0, Number(value) || 0)}`; continue; }
    if (key === 'order') {
      const [col, dir] = value.split('.');
      order = ` order by ${ident(col)} ${dir === 'asc' ? 'asc' : 'desc'}`;
      continue;
    }
    if (key === 'on_conflict') { onConflict = ident(value); continue; }
    const column = ident(key);
    if (value.startsWith('eq.')) { values.push(value.slice(3)); filters.push(`${column} = $${values.length}`); }
    else if (value.startsWith('gt.')) { values.push(value.slice(3)); filters.push(`${column} > $${values.length}`); }
    else if (value.startsWith('lt.')) { values.push(value.slice(3)); filters.push(`${column} < $${values.length}`); }
    else if (value === 'is.null') { filters.push(`${column} is null`); }
    else if (value.startsWith('in.(') && value.endsWith(')')) {
      const items = value.slice(4, -1).split(',').map(item => item.trim()).filter(Boolean);
      items.forEach(item => values.push(item));
      const slots = items.map((_, index) => `$${values.length - items.length + index + 1}`);
      filters.push(`${column} in (${slots.join(',')})`);
    }
  }
  return { filters, values, select, order, limit, offset, onConflict };
}

async function callRpc(db, name, body = {}) {
  const args = body && typeof body === 'object' ? body : {};
  const keys = Object.keys(args);
  const sql = keys.length
    ? `select ${ident(name)}(${keys.map((key, index) => `${ident(key)} => $${index + 1}`).join(', ')}) as r`
    : `select ${ident(name)}() as r`;
  const result = await db.query(sql, keys.map(key => args[key]));
  const value=result.rows[0]?.r ?? null;
  if(name==='hb_login'&&value)await grantLocalTestPoints(db,value);
  return value;
}

export async function rest(path, { method = 'GET', body } = {}) {
  const db = await getDb();
  try {
    const q = path.indexOf('?');
    const table = q < 0 ? path : path.slice(0, q);
    const search = q < 0 ? '' : path.slice(q + 1);
    if (table.startsWith('rpc/')) return await callRpc(db, table.slice(4), body);
    if (!TABLES.has(table)) throw new LocalDbError('지원하지 않는 요청이에요.', 400);
    const parsed = parseFilters(search);
    const where = parsed.filters.length ? ` where ${parsed.filters.join(' and ')}` : '';
    if (method === 'GET') {
      const result = await db.query(`select ${parsed.select} from ${table}${where}${parsed.order}${parsed.limit}${parsed.offset}`, parsed.values);
      return result.rows;
    }
    if (method === 'DELETE') {
      await db.query(`delete from ${table}${where}`, parsed.values);
      return [];
    }
    if (method === 'PATCH') {
      const entries = Object.entries(body || {});
      if (!entries.length) return [];
      const sets = entries.map(([key], index) => `${ident(key)} = $${parsed.values.length + index + 1}`);
      const result = await db.query(`update ${table} set ${sets.join(', ')}${where} returning *`, [...parsed.values, ...entries.map(([, value]) => value)]);
      return result.rows;
    }
    if (method === 'POST') {
      const entries = Object.entries(body || {});
      const cols = entries.map(([key]) => ident(key));
      const vals = entries.map(([, value]) => value);
      const slots = cols.map((_, index) => `$${index + 1}`);
      const conflict = parsed.onConflict
        ? ` on conflict (${parsed.onConflict}) do update set ${cols.filter(col => col !== parsed.onConflict).map(col => `${col} = excluded.${col}`).join(', ')}`
        : '';
      const result = await db.query(`insert into ${table} (${cols.join(',')}) values (${slots.join(',')})${conflict} returning *`, vals);
      return result.rows;
    }
    throw new LocalDbError('지원하지 않는 요청이에요.', 405);
  } catch (error) {
    if (error instanceof LocalDbError) throw error;
    const message = String(error?.message || '');
    if (error.code === 'P0001' || /P0001|raise exception|ERROR:/i.test(message)) {
      const text = message.replace(/^[\s\S]*ERROR:\s*/i, '').split('\n')[0].trim();
      throw new LocalDbError(text || '요청을 저장하지 못했어요.', 400);
    }
    throw new LocalDbError(error.message || '요청을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 503);
  }
}
