'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const compression = require('compression');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { Pool } = require('pg');
const bookingRules = require('./booking-rules.cjs');

const app = express();

const port = Number(process.env.PORT || 5180);
const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false }
    })
  : null;
const tokenSecret = process.env.TOKEN_SECRET;
const adminEmails = new Set([
  'sriram@scarfaceev.com',
  'hasith@scarfaceev.com',
  'vinaykumarpatel1126@gmail.com',
  ...(process.env.ADMIN_EMAILS || '').split(',')
].map(email => email.trim().toLowerCase()).filter(Boolean));
const publicRoot = path.resolve(__dirname, '../Mobile/www');

app.disable('x-powered-by');
app.use(compression());
app.use(cors({
  origin: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map(x => x.trim()) : true,
  credentials: false
}));
app.use(express.json({ limit: '2mb' }));

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseBookingMinutes(value) {
    return bookingRules.calculateDuration(value, 'minutes');
}

function requireDatabase(req, res, next) {
  if (!pool) return next(httpError(503, 'PostgreSQL is not configured.'));
  next();
}

function requireAuth(req, res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
  if (!match) return next(httpError(401, 'Sign in to continue.'));
  try {
    req.auth = jwt.verify(match[1], tokenSecret);
    next();
  } catch {
    next(httpError(401, 'Your session expired. Sign in again.'));
  }
}

function requireAdmin(req, res, next) {
  pool.query("SELECT roles ? 'admin' AS allowed FROM users WHERE id=$1", [req.auth.sub])
    .then(({ rows }) => {
      if (!rows[0]?.allowed) return next(httpError(403, 'Admin access is required.'));
      next();
    })
    .catch(next);
}

function isAdmin(email) {
  return adminEmails.has(normalizeEmail(email));
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function validateEmail(email) {
    if (!bookingRules.validateEmail(email)) {
        throw httpError(
            400,
            'Enter a valid email address.'
        );
    }
}

function hashOtp(email, code) {
  return crypto.createHash('sha256')
    .update(`${email}:${code}:${process.env.OTP_PEPPER || tokenSecret}`)
    .digest('hex');
}

function userJson(row) {
  return {
    id: row.id,
    uid: row.id,
    email: row.email,
    name: row.name,
    displayName: row.name,
    roles: row.roles,
    greenCredits: row.green_credits,
    profileImageURL: row.profile_image_url,
    phoneNumber: row.phone_number,
    createdAt: row.created_at,
    isVerified: row.is_verified,
    totalBookings: row.total_bookings,
    rating: row.rating,
    emailVerified: true
  };
}

function toWebStation(row) {
  const data = row.payload || {};
  return {
    ...data,
    id: row.id,
    owner: row.owner_id,
    enabled: row.enabled,
    lock: row.locked_booking_id || '',
    lat: row.latitude ?? data.lat ?? data.location?.latitude,
    lon: row.longitude ?? data.lon ?? data.location?.longitude,
    name: data.name || data.address || 'Charging station',
    address: data.address || '',
    connector: data.connector || data.connectorType || data.type || 'Connector details unavailable'
  };
}

function toNativeStation(row) {
  const data = row.payload || {};
  return {
    ...data,
    id: row.id,
    hostId: row.owner_id,
    status: data.status || (row.enabled ? 'available' : 'offline'),
    currentBookingId: row.locked_booking_id || data.currentBookingId || null
  };
}

function toWebBooking(row) {
  const data = row.payload || {};
  return {
    ...data,
    id: row.id,
    station: row.station_id,
    host: row.host_id,
    driver: row.driver_id,
    state: data.state || data.status || row.status,
    minutes: data.minutes ?? Math.round((data.estimatedDuration || 3600) / 60),
    created: data.created || data.requestedAt || row.created_at,
    updated: data.updated || row.updated_at
  };
}

function toNativeBooking(row) {
  const data = row.payload || {};
  return {
    ...data,
    id: row.id,
    chargerId: row.station_id,
    hostId: row.host_id,
    driverId: row.driver_id,
    status: row.status,
    requestedAt: data.requestedAt || row.created_at
  };
}

async function ensureUser(client, email, name) {
  const roles = isAdmin(email) ? ['driver', 'host', 'admin'] : ['driver'];
  const { rows } = await client.query(
    `INSERT INTO users (email, name, roles, is_verified)
     VALUES ($1, $2, $3::jsonb, true)
     ON CONFLICT (email) DO UPDATE SET
       name = CASE WHEN users.name = 'User' AND EXCLUDED.name <> 'User' THEN EXCLUDED.name ELSE users.name END,
       roles = CASE WHEN $4 THEN
         (SELECT jsonb_agg(DISTINCT value) FROM jsonb_array_elements(users.roles || '["host","admin"]'::jsonb))
         ELSE users.roles END,
       is_verified = true,
       updated_at = now()
     RETURNING *`,
    [email, name || 'User', JSON.stringify(roles), isAdmin(email)]
  );
  return rows[0];
}

app.get('/api/health', async (req, res, next) => {
  if (!pool) return res.status(503).json({ error: 'PostgreSQL is not configured.' });
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/request-otp', requireDatabase, async (req, res, next) => {
  try {
    if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) {
      throw httpError(503, 'Email delivery is not configured.');
    }
    const email = normalizeEmail(req.body.email);
    validateEmail(email);
    const prior = await pool.query('SELECT sent_at FROM otp_challenges WHERE email=$1', [email]);
    if (prior.rowCount && Date.now() - new Date(prior.rows[0].sent_at).getTime() < 60_000) {
      throw httpError(429, 'Wait one minute before requesting another code.');
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await pool.query(
      `INSERT INTO otp_challenges (email, code_hash, expires_at, attempts, sent_at, name)
       VALUES ($1, $2, now() + interval '10 minutes', 0, now(), $3)
       ON CONFLICT (email) DO UPDATE SET
         code_hash=EXCLUDED.code_hash, expires_at=EXCLUDED.expires_at,
         attempts=0, sent_at=now(), name=EXCLUDED.name`,
      [email, hashOtp(email, code), String(req.body.name || '').trim().slice(0, 80) || null]
    );
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      } : undefined
    });
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM,
        to: email,
        subject: 'Your Scarface EV sign-in code',
        text: `Your Scarface EV verification code is ${code}. It expires in 10 minutes.`
      });
    } catch (error) {
      await pool.query('DELETE FROM otp_challenges WHERE email=$1', [email]);
      throw error;
    }
    res.status(202).json({ message: 'If the address can receive email, a verification code has been sent.' });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/verify-otp', requireDatabase, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const email = normalizeEmail(req.body.email);
    const code = String(req.body.code || '').trim();
    validateEmail(email);
    if (!bookingRules.validateOTP(code)) {
    throw httpError(
        400,
        'Enter the six-digit verification code.'
    );
}
    await client.query('BEGIN');
    const challenge = await client.query(
      'SELECT * FROM otp_challenges WHERE email=$1 FOR UPDATE',
      [email]
    );
    if (!challenge.rowCount) throw httpError(401, 'The code is invalid or expired.');
    const row = challenge.rows[0];
    if (new Date(row.expires_at) <= new Date() || row.attempts >= 5) {
      await client.query('DELETE FROM otp_challenges WHERE email=$1', [email]);
      throw httpError(401, 'The code is invalid or expired.');
    }
    const given = Buffer.from(hashOtp(email, code), 'hex');
    const expected = Buffer.from(row.code_hash, 'hex');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      await client.query('UPDATE otp_challenges SET attempts=attempts+1 WHERE email=$1', [email]);
      await client.query('COMMIT');
      throw httpError(401, 'The code is invalid or expired.');
    }
    const user = await ensureUser(client, email, row.name);
    await client.query('DELETE FROM otp_challenges WHERE email=$1', [email]);
    await client.query('COMMIT');
    const token = jwt.sign({ sub: user.id, email: user.email }, tokenSecret, { expiresIn: '14d' });
    res.json({ token, user: userJson(user) });
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    next(error);
  } finally {
    client.release();
  }
});

app.get('/api/auth/me', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE id=$1', [req.auth.sub]);
    if (!rows.length) throw httpError(401, 'Account not found.');
    res.json({ user: userJson(rows[0]) });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admins', requireDatabase, requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id,email,name,profile_image_url,created_at,is_verified
       FROM users WHERE roles ? 'admin' ORDER BY lower(name),lower(email)`
    );
    res.json({
      items: rows.map(row => ({
        id: row.id,
        email: row.email,
        name: row.name,
        profileImageURL: row.profile_image_url,
        createdAt: row.created_at,
        isVerified: row.is_verified !== false
      }))
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admins', requireDatabase, requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    validateEmail(email);
    const { rows } = await pool.query(
      `INSERT INTO users (email,roles,is_verified)
       VALUES ($1,'["driver","host","admin"]'::jsonb,false)
       ON CONFLICT (email) DO UPDATE SET
         roles=(SELECT jsonb_agg(DISTINCT value)
                FROM jsonb_array_elements(users.roles || '["host","admin"]'::jsonb)),
         updated_at=now()
       RETURNING id,email,name,profile_image_url,created_at,is_verified`,
      [email]
    );
    const row = rows[0];
    res.status(201).json({
      item: {
        id: row.id,
        email: row.email,
        name: row.name,
        profileImageURL: row.profile_image_url,
        createdAt: row.created_at,
        isVerified: row.is_verified !== false
      }
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/logout', (req, res) => res.status(204).end());

app.get('/api/stations', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const native = req.query.format === 'native';
    const values = req.query.hostId ? [req.query.hostId] : [];
    const query = `SELECT * FROM stations ${values.length ? 'WHERE owner_id=$1' : ''} ORDER BY created_at DESC`;
    const { rows } = await pool.query(query, values);
    res.json({ items: rows.map(native ? toNativeStation : toWebStation) });
  } catch (error) { next(error); }
});

app.get('/api/stations/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM stations WHERE id=$1', [req.params.id]);
    if (!rows.length) throw httpError(404, 'Station not found.');
    res.json({ item: req.query.format === 'native' ? toNativeStation(rows[0]) : toWebStation(rows[0]) });
  } catch (error) { next(error); }
});

app.post('/api/stations', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const role = await pool.query("SELECT roles ? 'host' AS allowed FROM users WHERE id=$1", [req.auth.sub]);
    if (!role.rows[0]?.allowed) throw httpError(403, 'A host account is required to list a station.');
    const d = req.body || {};
    const native = Boolean(d.location && d.hostId);
    const lat = Number(native ? d.location.latitude : d.lat);
    const lon = Number(native ? d.location.longitude : d.lon);
    if (!String(d.name || d.address || '').trim() || !String(d.address || '').trim() ||
        (!native && !String(d.connector || '').trim()) || !Number.isFinite(lat) || !Number.isFinite(lon) ||
        lat < -85 || lat > 85 || lon < -180 || lon > 180) {
      throw httpError(400, 'Enter valid station details and coordinates.');
    }
    const payload = { ...d };
    delete payload.id;
    delete payload.hostId;
    const { rows } = await pool.query(
      `INSERT INTO stations (owner_id,payload,enabled,latitude,longitude)
       VALUES ($1,$2::jsonb,true,$3,$4) RETURNING *`,
      [req.auth.sub, JSON.stringify(payload), lat, lon]
    );
    res.status(201).json({ item: native ? toNativeStation(rows[0]) : toWebStation(rows[0]) });
  } catch (error) { next(error); }
});

app.patch('/api/stations/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const current = await pool.query('SELECT * FROM stations WHERE id=$1 AND owner_id=$2', [req.params.id, req.auth.sub]);
    if (!current.rowCount) throw httpError(404, 'Station not found.');
    if (current.rows[0].locked_booking_id) throw httpError(409, 'This station is reserved.');
    const isWebToggle = typeof req.body.enabled === 'boolean' && Object.keys(req.body).length === 1;
    const payload = isWebToggle ? current.rows[0].payload : { ...current.rows[0].payload, ...req.body };
    const enabled = isWebToggle ? req.body.enabled : (payload.status ? payload.status === 'available' : current.rows[0].enabled);
    const lat = Number(payload.location?.latitude ?? current.rows[0].latitude);
    const lon = Number(payload.location?.longitude ?? current.rows[0].longitude);
    const { rows } = await pool.query(
      `UPDATE stations SET payload=$3::jsonb,enabled=$4,latitude=$5,longitude=$6,updated_at=now()
       WHERE id=$1 AND owner_id=$2 RETURNING *`,
      [req.params.id, req.auth.sub, JSON.stringify(payload), enabled, lat, lon]
    );
    if (!rows.length) throw httpError(404, 'Station not found or currently reserved.');
    res.json({ item: req.query.format === 'native' ? toNativeStation(rows[0]) : toWebStation(rows[0]) });
  } catch (error) { next(error); }
});

app.delete('/api/stations/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM stations WHERE id=$1 AND owner_id=$2 AND locked_booking_id IS NULL',
      [req.params.id,req.auth.sub]
    );
    if (!rowCount) throw httpError(404, 'Station not found or currently reserved.');
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get('/api/bookings', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const admin = await pool.query("SELECT roles ? 'admin' AS allowed FROM users WHERE id=$1", [req.auth.sub]);
    const isAdmin = Boolean(admin.rows[0]?.allowed);
    const native = req.query.format === 'native';
    const query = isAdmin
      ? native
        ? 'SELECT * FROM bookings ORDER BY created_at DESC'
        : `SELECT b.*, u.name AS customer_name, u.email AS customer_email
           FROM bookings b LEFT JOIN users u ON u.id=b.driver_id ORDER BY b.created_at DESC`
      : 'SELECT * FROM bookings WHERE driver_id=$1 OR host_id=$1 ORDER BY created_at DESC';
    const { rows } = await pool.query(query, isAdmin ? [] : [req.auth.sub]);
    const items = rows.map(row => {
      const item = native ? toNativeBooking(row) : toWebBooking(row);
      return isAdmin && !native
        ? { ...item, customerName: row.customer_name || item.customerName || '', customerEmail: row.customer_email || item.customerEmail || '' }
        : item;
    });
    res.json({ items });
  } catch (error) { next(error); }
});

app.get('/api/bookings/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const admin = await pool.query("SELECT roles ? 'admin' AS allowed FROM users WHERE id=$1", [req.auth.sub]);
    const { rows } = await pool.query(
      admin.rows[0]?.allowed
        ? 'SELECT * FROM bookings WHERE id=$1'
        : 'SELECT * FROM bookings WHERE id=$1 AND (host_id=$2 OR driver_id=$2)',
      admin.rows[0]?.allowed ? [req.params.id] : [req.params.id,req.auth.sub]
    );
    if (!rows.length) throw httpError(404, 'Booking not found.');
    res.json({ item: req.query.format === 'native' ? toNativeBooking(rows[0]) : toWebBooking(rows[0]) });
  } catch (error) { next(error); }
});

app.post('/api/bookings', requireDatabase, requireAuth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const d = req.body || {};
    const native = Boolean(d.chargerId);
    const station = d.station || d.chargerId;
    const minutes = native ? Math.max(1, Math.round(Number(d.estimatedDuration || 3600) / 60)) : parseBookingMinutes(d.minutes);
    let scheduledStartTime;
    if (!native) {
      if (d.scheduledStartTime === undefined || d.scheduledStartTime === null || d.scheduledStartTime === '') {
        scheduledStartTime = new Date().toISOString();
      } else {
        const requestedTime = new Date(d.scheduledStartTime);
        if (!Number.isFinite(requestedTime.getTime()) || requestedTime.getTime() <= Date.now()) {
          throw httpError(400, 'Choose a future requested date and time.');
        }
        scheduledStartTime = requestedTime.toISOString();
      }
    }
    await client.query('BEGIN');
    const found = await client.query('SELECT * FROM stations WHERE id=$1 FOR UPDATE', [station]);
    if (!found.rowCount) throw httpError(404, 'Station not found.');
    const s = found.rows[0];

bookingRules.validateCharger(s, req.auth.sub);
const existingBooking = await client.query(
    `SELECT id FROM bookings
     WHERE driver_id = $1
     AND station_id = $2
     AND status IN ('pending', 'accepted', 'active')`,
    [req.auth.sub, s.id]
);

if (existingBooking.rowCount > 0) {
    throw httpError(
        409,
        'You already have an active or pending booking for this charger.'
    );
}
    const data = native
      ? { ...d, id: undefined, chargerId: s.id, hostId: s.owner_id, driverId: req.auth.sub, status: 'pending' }
      : { station: s.id, host: s.owner_id, driver: req.auth.sub, minutes, scheduledStartTime, state: 'pending', created: new Date().toISOString() };
    delete data.id;
    const { rows } = await client.query(
      `INSERT INTO bookings (station_id,host_id,driver_id,status,payload)
       VALUES ($1,$2,$3,'pending',$4::jsonb) RETURNING *`,
      [s.id,s.owner_id,req.auth.sub,JSON.stringify(data)]
    );
    await client.query('COMMIT');
    res.status(201).json({ item: native ? toNativeBooking(rows[0]) : toWebBooking(rows[0]) });
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    next(error);
  } finally { client.release(); }
});

app.patch('/api/bookings/:id', requireDatabase, requireAuth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const nextState = String(req.body.state || req.body.status || '');
    const native = Object.prototype.hasOwnProperty.call(req.body, 'status');
    await client.query('BEGIN');
    const found = await client.query('SELECT * FROM bookings WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!found.rowCount) throw httpError(404, 'Booking not found.');
    const booking = found.rows[0];
    const admin = await client.query("SELECT roles ? 'admin' AS allowed FROM users WHERE id=$1", [req.auth.sub]);
    const hosting = booking.host_id === req.auth.sub || Boolean(admin.rows[0]?.allowed);
    const driving = booking.driver_id === req.auth.sub;
    if (!hosting && !driving) throw httpError(403, 'You cannot update this request.');
    const allowed = booking.status === 'pending'
      ? (hosting ? ['accepted', 'declined', 'cancelled'] : ['cancelled'])
      : booking.status === 'accepted'
        ? (hosting ? ['cancelled'] : ['active', 'cancelled'])
        : booking.status === 'active' ? ['completed'] : [];
    if (!allowed.includes(nextState)) throw httpError(409, 'That request transition is not allowed.');
    if (nextState === 'accepted') {
      const stationResult = await client.query('SELECT * FROM stations WHERE id=$1 FOR UPDATE', [booking.station_id]);
      if (!stationResult.rowCount || !stationResult.rows[0].enabled || stationResult.rows[0].locked_booking_id) {
        throw httpError(409, 'This station is paused or already reserved.');
      }
      await client.query('UPDATE stations SET locked_booking_id=$1 WHERE id=$2', [booking.id, booking.station_id]);
    } else if (['cancelled', 'completed'].includes(nextState) && booking.status !== 'pending') {
      await client.query('UPDATE stations SET locked_booking_id=NULL WHERE id=$1 AND locked_booking_id=$2', [booking.station_id, booking.id]);
    }
    const payload = native
      ? {
          ...booking.payload,
          ...req.body,
          id: booking.id,
          chargerId: booking.station_id,
          hostId: booking.host_id,
          driverId: booking.driver_id,
          status: nextState
        }
      : { ...booking.payload, state: nextState, updated: new Date().toISOString() };
    const { rows } = await client.query(
      'UPDATE bookings SET status=$2,payload=$3::jsonb,updated_at=now() WHERE id=$1 RETURNING *',
      [booking.id,nextState,JSON.stringify(payload)]
    );
    await client.query('COMMIT');
    res.json({ item: native ? toNativeBooking(rows[0]) : toWebBooking(rows[0]) });
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    next(error);
  } finally { client.release(); }
});

app.get('/api/users/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.* FROM users u WHERE u.id=$1 AND (
       u.id=$2 OR EXISTS (SELECT 1 FROM bookings b WHERE (b.host_id=$2 OR b.driver_id=$2)
       AND (b.host_id=u.id OR b.driver_id=u.id)))`,
      [req.params.id,req.auth.sub]
    );
    if (!rows.length) throw httpError(404, 'User not found.');
    res.json({ user: userJson(rows[0]) });
  } catch (error) { next(error); }
});

app.patch('/api/users/me', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE users SET name=COALESCE($2,name), profile_image_url=COALESCE($3,profile_image_url),
       phone_number=COALESCE($4,phone_number), updated_at=now() WHERE id=$1 RETURNING *`,
      [req.auth.sub,req.body.name,req.body.profileImageURL,req.body.phoneNumber]
    );
    res.json({ user: userJson(rows[0]) });
  } catch (error) { next(error); }
});

app.patch('/api/users/me/credits', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const delta = Number(req.body.delta);
    if (!Number.isInteger(delta) || Math.abs(delta) > 100_000) throw httpError(400, 'Invalid credit adjustment.');
    const { rows } = await pool.query(
      'UPDATE users SET green_credits=green_credits+$2, updated_at=now() WHERE id=$1 RETURNING *',
      [req.auth.sub,delta]
    );
    res.json({ user: userJson(rows[0]) });
  } catch (error) { next(error); }
});

app.patch('/api/users/me/roles', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const role = String(req.body.role || '');
    if (!['driver','host'].includes(role)) throw httpError(400, 'Unsupported account role.');
    const { rows } = await pool.query(
      `UPDATE users SET roles=(SELECT jsonb_agg(DISTINCT value) FROM jsonb_array_elements(roles || $2::jsonb)),
       updated_at=now() WHERE id=$1 RETURNING *`,
      [req.auth.sub, JSON.stringify([role])]
    );
    if (!rows.length) throw httpError(404, 'User not found.');
    res.json({ user: userJson(rows[0]) });
  } catch (error) { next(error); }
});

app.post('/api/users/me/avatar', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const contentType = String(req.body.contentType || '');
    const encoded = String(req.body.data || '');
    if (!['image/jpeg','image/png'].includes(contentType) || encoded.length > 1_400_000) {
      throw httpError(400, 'Provide a JPEG or PNG image under 1 MB.');
    }
    const data = Buffer.from(encoded, 'base64');
    if (data.length > 1_000_000) throw httpError(400, 'Profile image must be under 1 MB.');
    await pool.query(
      `INSERT INTO profile_images(user_id,content_type,image_data) VALUES($1,$2,$3)
       ON CONFLICT(user_id) DO UPDATE SET content_type=$2,image_data=$3,updated_at=now()`,
      [req.auth.sub,contentType,data]
    );
    const profileImageURL = `/api/users/${req.auth.sub}/avatar`;
    const { rows } = await pool.query(
      'UPDATE users SET profile_image_url=$2,updated_at=now() WHERE id=$1 RETURNING *',
      [req.auth.sub,profileImageURL]
    );
    res.json({ user: userJson(rows[0]) });
  } catch (error) { next(error); }
});

app.get('/api/users/:id/avatar', requireDatabase, async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT content_type,image_data FROM profile_images WHERE user_id=$1', [req.params.id]);
    if (!rows.length) throw httpError(404, 'Image not found.');
    res.type(rows[0].content_type).send(rows[0].image_data);
  } catch (error) { next(error); }
});

app.delete('/api/users/me/avatar', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM profile_images WHERE user_id=$1', [req.auth.sub]);
    await pool.query('UPDATE users SET profile_image_url=NULL,updated_at=now() WHERE id=$1', [req.auth.sub]);
    res.status(204).end();
  } catch (error) { next(error); }
});

app.delete('/api/users/me', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM users WHERE id=$1', [req.auth.sub]);
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get('/api/*path', (req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use(express.static(publicRoot, {
  extensions: ['html'],
  setHeaders(res, filePath) {
    res.setHeader('Cache-Control', path.extname(filePath) === '.html'
      ? 'no-cache'
      : 'public, max-age=0, must-revalidate');
  }
}));
app.get('*path', (req, res) => res.sendFile(path.join(publicRoot, 'index.html')));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number(error.status || 500);
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'A server error occurred.' : error.message });
});

async function start() {
  if (!tokenSecret || tokenSecret.length < 32) {
    throw new Error('TOKEN_SECRET must be set to a random secret with at least 32 characters.');
  }
  if (pool) {
    await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  }
  app.listen(port, '0.0.0.0', () => console.log(`Scarface EV API listening on ${port}`));
}

if (require.main === module) {
  start().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { app, start, isAdmin, parseBookingMinutes };
