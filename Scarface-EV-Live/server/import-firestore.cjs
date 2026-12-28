'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const { Pool } = require('pg');

function uuidFor(value) {
  const hex = crypto.createHash('md5').update(String(value)).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function documents(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    return Object.entries(value).map(([id, data]) => ({ id, data }));
  }
  return [];
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before importing.');
  const input = process.argv[2];
  if (!input) throw new Error('Usage: node import-firestore.cjs <firestore-export.json>');
  const exportData = JSON.parse(fs.readFileSync(input, 'utf8'));
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  const userIds = new Map();
  const allUsers = documents(exportData.users);
  try {
    await client.query('BEGIN');
    await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    await client.query(fs.readFileSync(require.resolve('./schema.sql'), 'utf8'));
    for (const doc of allUsers) {
      const d = doc.data || doc;
      if (!d.email) continue;
      const id = uuidFor(doc.id || d.id || d.uid || d.email);
      userIds.set(String(doc.id || d.id || d.uid || ''), id);
      const roles = Array.isArray(d.roles) ? d.roles : ['driver'];
      await client.query(
        `INSERT INTO users (id,email,name,roles,green_credits,profile_image_url,phone_number,created_at,is_verified,total_bookings,rating)
         VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name,roles=EXCLUDED.roles,
         green_credits=EXCLUDED.green_credits,profile_image_url=EXCLUDED.profile_image_url`,
        [id,String(d.email).trim().toLowerCase(),d.name||d.displayName||'User',JSON.stringify(roles),
         Number(d.greenCredits||0),d.profileImageURL||d.profileImageUrl||null,d.phoneNumber||null,
         d.createdAt?.seconds ? new Date(d.createdAt.seconds*1000) : new Date(),
         d.isVerified??null,d.totalBookings??null,d.rating??null]
      );
      const actual = await client.query('SELECT id FROM users WHERE email=$1', [String(d.email).trim().toLowerCase()]);
      userIds.set(String(doc.id || d.id || d.uid || ''), actual.rows[0].id);
    }

    const stationDocs = [...documents(exportData.evStations), ...documents(exportData.chargers)];
    const stationIds = new Map();
    for (const doc of stationDocs) {
      const d = doc.data || doc;
      const sourceId = String(doc.id || d.id || crypto.randomUUID());
      const ownerSource = String(d.owner || d.hostId || '');
      const ownerId = userIds.get(ownerSource);
      if (!ownerId) {
        console.warn(`Skipping station ${sourceId}: owner ${ownerSource || '(missing)'} is not in users export.`);
        continue;
      }
      const id = uuidFor(`station:${sourceId}`);
      stationIds.set(sourceId, id);
      const lat = Number(d.lat ?? d.location?.latitude);
      const lon = Number(d.lon ?? d.location?.longitude);
      await client.query(
        `INSERT INTO stations(id,owner_id,payload,enabled,latitude,longitude)
         VALUES($1,$2,$3::jsonb,$4,$5,$6) ON CONFLICT(id) DO NOTHING`,
        [id,ownerId,JSON.stringify(d),d.enabled!==false,Number.isFinite(lat)?lat:null,Number.isFinite(lon)?lon:null]
      );
    }

    const bookingDocs = [...documents(exportData.evBookings), ...documents(exportData.bookings)];
    for (const doc of bookingDocs) {
      const d = doc.data || doc;
      const sourceId = String(doc.id || d.id || crypto.randomUUID());
      const hostId = userIds.get(String(d.host || d.hostId || ''));
      const driverId = userIds.get(String(d.driver || d.driverId || ''));
      const stationId = stationIds.get(String(d.station || d.chargerId || ''));
      if (!hostId || !driverId) {
        console.warn(`Skipping booking ${sourceId}: host or driver is missing from users export.`);
        continue;
      }
      const id = uuidFor(`booking:${sourceId}`);
      const status = String(d.state || d.status || 'pending');
      await client.query(
        `INSERT INTO bookings(id,station_id,host_id,driver_id,status,payload,created_at)
         VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT(id) DO NOTHING`,
        [id,stationId||null,hostId,driverId,status,JSON.stringify(d),
         d.created?.seconds ? new Date(d.created.seconds*1000) :
         d.requestedAt?.seconds ? new Date(d.requestedAt.seconds*1000) : new Date()]
      );
    }
    await client.query('COMMIT');
    console.log(`Imported ${allUsers.length} user documents, ${stationDocs.length} stations, and ${bookingDocs.length} bookings where references matched.`);
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
