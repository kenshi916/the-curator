const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const path = require('path');
const db = require('./db');
const multer = require('multer');
const fs = require('fs');

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2,8)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } }); // 50MB max

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(uploadsDir));

// ═══════════════════════════════════════════════════════════
//  AUTH
// ═══════════════════════════════════════════════════════════

// Sign Up
app.post('/api/auth/signup', (req, res) => {
  const { name, email, password, role, phone, company, license } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email, and password are required' });

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: 'An account with this email already exists' });

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (name, email, password, role, phone, company, license)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name, email, hash, role || 'renter', phone || '', company || '', license || '');

  const user = db.prepare('SELECT id, name, email, role, company, phone, bio, location, profile_photo, theme FROM users WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ user });
});

// Log In
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const { password: _, ...safe } = user;
  res.json({ user: safe });
});

// Get current user
app.get('/api/users/:id', (req, res) => {
  const user = db.prepare('SELECT id, name, email, role, company, phone, bio, location, profile_photo, theme, created_at FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

// Update user profile
app.patch('/api/users/:id', (req, res) => {
  const fields = ['name', 'phone', 'company', 'license', 'bio', 'location', 'profile_photo', 'theme'];
  const updates = [];
  const values = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      updates.push(`${f} = ?`);
      values.push(req.body[f]);
    }
  }
  if (!updates.length) return res.status(400).json({ error: 'No fields to update' });
  values.push(req.params.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  const user = db.prepare('SELECT id, name, email, role, company, phone, bio, location, profile_photo, theme FROM users WHERE id = ?').get(req.params.id);
  res.json({ user });
});

// ═══════════════════════════════════════════════════════════
//  LISTINGS
// ═══════════════════════════════════════════════════════════

// Get all listings (feed)
app.get('/api/listings', (req, res) => {
  const { status, user_id, search, type, min_price, max_price, beds } = req.query;
  let sql = `SELECT l.*, u.name as agent_name, u.company as agent_company
             FROM listings l JOIN users u ON l.user_id = u.id WHERE 1=1`;
  const params = [];

  if (status)   { sql += ' AND l.status = ?';    params.push(status); }
  else          { sql += " AND l.status = 'active'"; }
  if (user_id)  { sql += ' AND l.user_id = ?';   params.push(user_id); }
  if (type)     { sql += ' AND l.type = ?';       params.push(type); }
  if (beds)     { sql += ' AND l.beds >= ?';      params.push(beds); }
  if (search)   { sql += ' AND (l.title LIKE ? OR l.city LIKE ? OR l.neighborhood LIKE ?)';
                  params.push(`%${search}%`, `%${search}%`, `%${search}%`); }

  sql += ' ORDER BY l.created_at DESC';
  const listings = db.prepare(sql).all(...params);
  res.json({ listings });
});

// Get single listing
app.get('/api/listings/:id', (req, res) => {
  const listing = db.prepare(`
    SELECT l.*, u.name as agent_name, u.company as agent_company, u.profile_photo as agent_photo
    FROM listings l JOIN users u ON l.user_id = u.id WHERE l.id = ?
  `).get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found' });
  res.json({ listing });
});

// Create listing
app.post('/api/listings', (req, res) => {
  const { user_id, title, price, address, city, neighborhood, beds, baths, sqft, type, description, cover_photo, photos, video_url, amenities, pet_policy, available_date, status } = req.body;
  if (!user_id || !title || !price) return res.status(400).json({ error: 'user_id, title, and price are required' });

  const result = db.prepare(`
    INSERT INTO listings (user_id, title, price, address, city, neighborhood, beds, baths, sqft, type, description, cover_photo, photos, video_url, amenities, pet_policy, available_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(user_id, title, price, address||'', city||'', neighborhood||'', beds||0, baths||0, sqft||'', type||'Apartment', description||'', cover_photo||'', JSON.stringify(photos||[]), video_url||'', JSON.stringify(amenities||[]), pet_policy||'', available_date||'', status||'active');

  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ listing });
});

// Update listing
app.patch('/api/listings/:id', (req, res) => {
  const fields = ['title','price','address','city','neighborhood','beds','baths','sqft','type','description','cover_photo','photos','video_url','amenities','pet_policy','available_date','status'];
  const updates = [];
  const values = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      updates.push(`${f} = ?`);
      values.push(typeof req.body[f] === 'object' ? JSON.stringify(req.body[f]) : req.body[f]);
    }
  }
  if (!updates.length) return res.status(400).json({ error: 'No fields to update' });
  values.push(req.params.id);
  db.prepare(`UPDATE listings SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  res.json({ listing });
});

// Delete listing
app.delete('/api/listings/:id', (req, res) => {
  db.prepare('DELETE FROM listings WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ═══════════════════════════════════════════════════════════
//  RENTCAST API (proxy — keeps API key server-side)
// ═══════════════════════════════════════════════════════════
const RENTCAST_KEY = '2f0f7ee5a59f44baa2f7f4fb6c324eb5';
const RENTCAST_BASE = 'https://api.rentcast.io/v1';

async function rentcast(endpoint, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = `${RENTCAST_BASE}${endpoint}${qs ? '?' + qs : ''}`;
  const res = await fetch(url, {
    headers: { 'X-Api-Key': RENTCAST_KEY, 'Accept': 'application/json' }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`RentCast ${res.status}: ${text}`);
  }
  return res.json();
}

// Rental listings search
app.get('/api/rentcast/listings', async (req, res) => {
  try {
    const { city, state, zipCode, bedrooms, bathrooms, minPrice, maxPrice, limit, offset, propertyType } = req.query;
    const params = {};
    if (city) params.city = city;
    if (state) params.state = state;
    if (zipCode) params.zipCode = zipCode;
    if (bedrooms) params.bedrooms = bedrooms;
    if (bathrooms) params.bathrooms = bathrooms;
    if (minPrice) params.minPrice = minPrice;
    if (maxPrice) params.maxPrice = maxPrice;
    if (propertyType) params.propertyType = propertyType;
    params.limit = limit || 20;
    if (offset) params.offset = offset;
    params.status = 'Active';

    const data = await rentcast('/listings/rental/long-term', params);
    res.json({ listings: data || [] });
  } catch (e) {
    console.error('RentCast listings error:', e.message);
    res.status(502).json({ error: 'RentCast API error', detail: e.message });
  }
});

// Rent estimate for an address
app.get('/api/rentcast/estimate', async (req, res) => {
  try {
    const { address, propertyType, bedrooms, bathrooms, squareFootage } = req.query;
    if (!address) return res.status(400).json({ error: 'address required' });
    const params = { address };
    if (propertyType) params.propertyType = propertyType;
    if (bedrooms) params.bedrooms = bedrooms;
    if (bathrooms) params.bathrooms = bathrooms;
    if (squareFootage) params.squareFootage = squareFootage;

    const data = await rentcast('/avm/rent/long-term', params);
    res.json(data);
  } catch (e) {
    console.error('RentCast estimate error:', e.message);
    res.status(502).json({ error: 'RentCast API error', detail: e.message });
  }
});

// Property records lookup
app.get('/api/rentcast/properties', async (req, res) => {
  try {
    const { address, zipCode, city, state, limit } = req.query;
    const params = {};
    if (address) params.address = address;
    if (zipCode) params.zipCode = zipCode;
    if (city) params.city = city;
    if (state) params.state = state;
    params.limit = limit || 20;

    const data = await rentcast('/properties', params);
    res.json({ properties: data || [] });
  } catch (e) {
    console.error('RentCast properties error:', e.message);
    res.status(502).json({ error: 'RentCast API error', detail: e.message });
  }
});

// Market statistics
app.get('/api/rentcast/markets', async (req, res) => {
  try {
    const { zipCode, city, state } = req.query;
    const params = {};
    if (zipCode) params.zipCode = zipCode;
    if (city) params.city = city;
    if (state) params.state = state;

    const data = await rentcast('/markets', params);
    res.json(data);
  } catch (e) {
    console.error('RentCast markets error:', e.message);
    res.status(502).json({ error: 'RentCast API error', detail: e.message });
  }
});

// Property value estimate
app.get('/api/rentcast/value', async (req, res) => {
  try {
    const { address, propertyType, bedrooms, bathrooms, squareFootage } = req.query;
    if (!address) return res.status(400).json({ error: 'address required' });
    const params = { address };
    if (propertyType) params.propertyType = propertyType;
    if (bedrooms) params.bedrooms = bedrooms;
    if (bathrooms) params.bathrooms = bathrooms;
    if (squareFootage) params.squareFootage = squareFootage;

    const data = await rentcast('/avm/value', params);
    res.json(data);
  } catch (e) {
    console.error('RentCast value error:', e.message);
    res.status(502).json({ error: 'RentCast API error', detail: e.message });
  }
});

// ═══════════════════════════════════════════════════════════
//  FOLLOWS
// ═══════════════════════════════════════════════════════════

// Follow an agent
app.post('/api/follows', (req, res) => {
  const { follower_id, following_id } = req.body;
  try {
    db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(follower_id, following_id);
    res.status(201).json({ success: true });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Already following' });
    throw e;
  }
});

// Unfollow
app.delete('/api/follows', (req, res) => {
  const { follower_id, following_id } = req.body;
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(follower_id, following_id);
  res.json({ success: true });
});

// Get who a user follows
app.get('/api/follows/:user_id/following', (req, res) => {
  const following = db.prepare(`
    SELECT u.id, u.name, u.company, u.profile_photo
    FROM follows f JOIN users u ON f.following_id = u.id
    WHERE f.follower_id = ?
  `).all(req.params.user_id);
  res.json({ following });
});

// Get an agent's followers
app.get('/api/follows/:user_id/followers', (req, res) => {
  const followers = db.prepare(`
    SELECT u.id, u.name, u.profile_photo
    FROM follows f JOIN users u ON f.follower_id = u.id
    WHERE f.following_id = ?
  `).all(req.params.user_id);
  res.json({ followers, count: followers.length });
});

// ═══════════════════════════════════════════════════════════
//  SAVES & LIKES
// ═══════════════════════════════════════════════════════════

// Save a listing
app.post('/api/saves', (req, res) => {
  const { user_id, listing_id } = req.body;
  try {
    db.prepare('INSERT INTO saves (user_id, listing_id) VALUES (?, ?)').run(user_id, listing_id);
    db.prepare('UPDATE listings SET saves_count = saves_count + 1 WHERE id = ?').run(listing_id);
    res.status(201).json({ success: true });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Already saved' });
    throw e;
  }
});

// Unsave
app.delete('/api/saves', (req, res) => {
  const { user_id, listing_id } = req.body;
  const result = db.prepare('DELETE FROM saves WHERE user_id = ? AND listing_id = ?').run(user_id, listing_id);
  if (result.changes) db.prepare('UPDATE listings SET saves_count = MAX(saves_count - 1, 0) WHERE id = ?').run(listing_id);
  res.json({ success: true });
});

// Get user's saved listings
app.get('/api/saves/:user_id', (req, res) => {
  const saved = db.prepare(`
    SELECT l.*, u.name as agent_name, u.company as agent_company
    FROM saves s
    JOIN listings l ON s.listing_id = l.id
    JOIN users u ON l.user_id = u.id
    WHERE s.user_id = ?
    ORDER BY s.created_at DESC
  `).all(req.params.user_id);
  res.json({ saved });
});

// Like a listing
app.post('/api/likes', (req, res) => {
  const { user_id, listing_id } = req.body;
  try {
    db.prepare('INSERT INTO likes (user_id, listing_id) VALUES (?, ?)').run(user_id, listing_id);
    db.prepare('UPDATE listings SET likes_count = likes_count + 1 WHERE id = ?').run(listing_id);
    res.status(201).json({ success: true });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Already liked' });
    throw e;
  }
});

// Unlike
app.delete('/api/likes', (req, res) => {
  const { user_id, listing_id } = req.body;
  const result = db.prepare('DELETE FROM likes WHERE user_id = ? AND listing_id = ?').run(user_id, listing_id);
  if (result.changes) db.prepare('UPDATE listings SET likes_count = MAX(likes_count - 1, 0) WHERE id = ?').run(listing_id);
  res.json({ success: true });
});

// Check if user liked/saved a listing
app.get('/api/interactions/:user_id/:listing_id', (req, res) => {
  const liked = !!db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND listing_id = ?').get(req.params.user_id, req.params.listing_id);
  const saved = !!db.prepare('SELECT 1 FROM saves WHERE user_id = ? AND listing_id = ?').get(req.params.user_id, req.params.listing_id);
  const following = (() => {
    const listing = db.prepare('SELECT user_id FROM listings WHERE id = ?').get(req.params.listing_id);
    if (!listing) return false;
    return !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(req.params.user_id, listing.user_id);
  })();
  res.json({ liked, saved, following });
});

// ═══════════════════════════════════════════════════════════
//  CONVERSATIONS & MESSAGES
// ═══════════════════════════════════════════════════════════

// Get user's conversations
app.get('/api/conversations/:user_id', (req, res) => {
  const convos = db.prepare(`
    SELECT c.*,
      u.name as agent_name, u.company as agent_company, u.profile_photo as agent_photo,
      (SELECT text FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
      (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message_at,
      (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id AND sender_id != ? AND read = 0) as unread_count
    FROM conversations c
    JOIN users u ON c.agent_id = u.id
    WHERE c.user_id = ?
    ORDER BY last_message_at DESC
  `).all(req.params.user_id, req.params.user_id);
  res.json({ conversations: convos });
});

// Get messages in a conversation
app.get('/api/conversations/:user_id/:agent_id/messages', (req, res) => {
  let convo = db.prepare('SELECT * FROM conversations WHERE user_id = ? AND agent_id = ?')
    .get(req.params.user_id, req.params.agent_id);

  if (!convo) return res.json({ messages: [], conversation_id: null });

  const messages = db.prepare(`
    SELECT m.*, u.name as sender_name
    FROM messages m JOIN users u ON m.sender_id = u.id
    WHERE m.conversation_id = ?
    ORDER BY m.created_at ASC
  `).all(convo.id);

  // Mark messages as read
  db.prepare('UPDATE messages SET read = 1 WHERE conversation_id = ? AND sender_id != ?')
    .run(convo.id, req.params.user_id);

  res.json({ messages, conversation_id: convo.id });
});

// Send a message
app.post('/api/messages', (req, res) => {
  const { user_id, agent_id, text, type, metadata, listing_id } = req.body;
  if (!user_id || !agent_id || !text) return res.status(400).json({ error: 'user_id, agent_id, and text are required' });

  // Get or create conversation
  let convo = db.prepare('SELECT * FROM conversations WHERE user_id = ? AND agent_id = ?').get(user_id, agent_id);
  if (!convo) {
    const r = db.prepare('INSERT INTO conversations (user_id, agent_id, listing_id) VALUES (?, ?, ?)').run(user_id, agent_id, listing_id || null);
    convo = { id: r.lastInsertRowid };
  }

  const result = db.prepare(`
    INSERT INTO messages (conversation_id, sender_id, text, type, metadata)
    VALUES (?, ?, ?, ?, ?)
  `).run(convo.id, user_id, text, type || 'text', JSON.stringify(metadata || {}));

  const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ message, conversation_id: convo.id });
});

// ═══════════════════════════════════════════════════════════
//  NOTIFICATIONS
// ═══════════════════════════════════════════════════════════

app.get('/api/notifications/:user_id', (req, res) => {
  const notifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.params.user_id);
  const unread = db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0').get(req.params.user_id).c;
  res.json({ notifications, unread });
});

app.post('/api/notifications', (req, res) => {
  const { user_id, type, title, body, icon, link } = req.body;
  const result = db.prepare('INSERT INTO notifications (user_id, type, title, body, icon, link) VALUES (?, ?, ?, ?, ?, ?)')
    .run(user_id, type||'general', title, body||'', icon||'notifications', link||'');
  res.status(201).json({ id: result.lastInsertRowid });
});

app.patch('/api/notifications/:user_id/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.params.user_id);
  res.json({ success: true });
});

// ═══════════════════════════════════════════════════════════
//  APPLICATIONS
// ═══════════════════════════════════════════════════════════

app.post('/api/applications', (req, res) => {
  const { user_id, listing_id, move_in, message } = req.body;
  const result = db.prepare('INSERT INTO applications (user_id, listing_id, move_in, message) VALUES (?, ?, ?, ?)')
    .run(user_id, listing_id, move_in||'', message||'');
  const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ application: app });
});

app.get('/api/applications/:user_id', (req, res) => {
  const apps = db.prepare(`
    SELECT a.*, l.title as listing_title, l.cover_photo, l.price, l.city
    FROM applications a JOIN listings l ON a.listing_id = l.id
    WHERE a.user_id = ?
    ORDER BY a.created_at DESC
  `).all(req.params.user_id);
  res.json({ applications: apps });
});

app.patch('/api/applications/:id', (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE applications SET status = ? WHERE id = ?').run(status, req.params.id);
  const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
  res.json({ application: app });
});

// ═══════════════════════════════════════════════════════════
//  RENTER PROFILES (Universal Profile)
// ═══════════════════════════════════════════════════════════

// Upsert renter profile
app.post('/api/renter-profile', (req, res) => {
  const { user_id, legal_name, dob, ssn_encrypted, current_address, gov_id_url,
          num_occupants, pets_json, vehicles_json, preferred_move_in, desired_lease_months } = req.body;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });

  const existing = db.prepare('SELECT id FROM renter_profiles WHERE user_id = ?').get(user_id);
  if (existing) {
    db.prepare(`UPDATE renter_profiles SET legal_name=?, dob=?, ssn_encrypted=?, current_address=?,
      gov_id_url=?, num_occupants=?, pets_json=?, vehicles_json=?, preferred_move_in=?,
      desired_lease_months=?, updated_at=CURRENT_TIMESTAMP WHERE user_id=?`)
      .run(legal_name||'', dob||'', ssn_encrypted||'', current_address||'',
        gov_id_url||'', num_occupants||1, pets_json||'[]', vehicles_json||'[]',
        preferred_move_in||'', desired_lease_months||12, user_id);
  } else {
    db.prepare(`INSERT INTO renter_profiles (user_id, legal_name, dob, ssn_encrypted, current_address,
      gov_id_url, num_occupants, pets_json, vehicles_json, preferred_move_in, desired_lease_months)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
      .run(user_id, legal_name||'', dob||'', ssn_encrypted||'', current_address||'',
        gov_id_url||'', num_occupants||1, pets_json||'[]', vehicles_json||'[]',
        preferred_move_in||'', desired_lease_months||12);
  }
  const profile = db.prepare('SELECT * FROM renter_profiles WHERE user_id = ?').get(user_id);
  res.json({ profile });
});

// Get renter profile
app.get('/api/renter-profile/:user_id', (req, res) => {
  const profile = db.prepare('SELECT * FROM renter_profiles WHERE user_id = ?').get(req.params.user_id);
  res.json({ profile: profile || null });
});

// ═══════════════════════════════════════════════════════════
//  RENTAL HISTORY
// ═══════════════════════════════════════════════════════════

app.post('/api/rental-history', (req, res) => {
  const { user_id, entries } = req.body;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  // Replace all entries for this user
  db.prepare('DELETE FROM rental_history WHERE user_id = ?').run(user_id);
  const insert = db.prepare(`INSERT INTO rental_history (user_id, address, landlord_name, landlord_phone,
    landlord_email, rent_amount, start_date, end_date, reason_leaving) VALUES (?,?,?,?,?,?,?,?,?)`);
  if (entries && entries.length) {
    for (const e of entries) {
      insert.run(user_id, e.address||'', e.landlord_name||'', e.landlord_phone||'',
        e.landlord_email||'', e.rent_amount||'', e.start_date||'', e.end_date||'', e.reason_leaving||'');
    }
  }
  const history = db.prepare('SELECT * FROM rental_history WHERE user_id = ? ORDER BY id').all(user_id);
  res.json({ history });
});

app.get('/api/rental-history/:user_id', (req, res) => {
  const history = db.prepare('SELECT * FROM rental_history WHERE user_id = ? ORDER BY id').all(req.params.user_id);
  res.json({ history });
});

// ═══════════════════════════════════════════════════════════
//  APPLICATION DETAILS (Extended)
// ═══════════════════════════════════════════════════════════

app.post('/api/application-details', (req, res) => {
  const d = req.body;
  if (!d.application_id) return res.status(400).json({ error: 'application_id required' });
  const result = db.prepare(`INSERT INTO application_details (application_id, employer_name, job_title,
    monthly_gross_income, employment_length, supervisor_name, supervisor_phone, pay_stubs_urls,
    bank_statements_urls, tax_returns_urls, offer_letter_url, income_meets_3x, credit_bg_consent,
    application_fee, screening_report_url, cosigner_needed, cosigner_name, cosigner_email,
    cosigner_phone, cosigner_income, cosigner_employer, references_json, personal_statement,
    reason_moving, renters_insurance, esignature_name, esignature_date, is_first_rental,
    eviction_disclosed, eviction_explanation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(d.application_id, d.employer_name||'', d.job_title||'', d.monthly_gross_income||0,
      d.employment_length||'', d.supervisor_name||'', d.supervisor_phone||'',
      JSON.stringify(d.pay_stubs_urls||[]), JSON.stringify(d.bank_statements_urls||[]),
      JSON.stringify(d.tax_returns_urls||[]), d.offer_letter_url||'',
      d.income_meets_3x?1:0, d.credit_bg_consent?1:0, d.application_fee||75,
      d.screening_report_url||'', d.cosigner_needed?1:0, d.cosigner_name||'',
      d.cosigner_email||'', d.cosigner_phone||'', d.cosigner_income||'',
      d.cosigner_employer||'', JSON.stringify(d.references_json||[]),
      d.personal_statement||'', d.reason_moving||'', d.renters_insurance||'',
      d.esignature_name||'', d.esignature_date||'', d.is_first_rental?1:0,
      d.eviction_disclosed?1:0, d.eviction_explanation||'');
  const detail = db.prepare('SELECT * FROM application_details WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ detail });
});

app.get('/api/application-details/:application_id', (req, res) => {
  const detail = db.prepare('SELECT * FROM application_details WHERE application_id = ?').get(req.params.application_id);
  res.json({ detail: detail || null });
});

// ═══════════════════════════════════════════════════════════
//  AGENT DASHBOARD
// ═══════════════════════════════════════════════════════════

// Get all applications for an agent's listings
app.get('/api/agent/applications/:agent_id', (req, res) => {
  const apps = db.prepare(`
    SELECT a.*, l.title as listing_title, l.cover_photo, l.price, l.city,
      u.name as applicant_name, u.email as applicant_email, u.profile_photo as applicant_photo,
      ad.monthly_gross_income, ad.income_meets_3x, ad.cosigner_needed
    FROM applications a
    JOIN listings l ON a.listing_id = l.id
    JOIN users u ON a.user_id = u.id
    LEFT JOIN application_details ad ON ad.application_id = a.id
    WHERE l.user_id = ?
    ORDER BY a.created_at DESC
  `).all(req.params.agent_id);
  res.json({ applications: apps });
});

// Get full application detail for agent screening view
app.get('/api/agent/application/:app_id/full', (req, res) => {
  const app = db.prepare(`
    SELECT a.*, l.title as listing_title, l.cover_photo, l.price, l.city, l.beds, l.baths, l.sqft,
      u.name as applicant_name, u.email as applicant_email, u.phone as applicant_phone,
      u.profile_photo as applicant_photo
    FROM applications a
    JOIN listings l ON a.listing_id = l.id
    JOIN users u ON a.user_id = u.id
    WHERE a.id = ?
  `).get(req.params.app_id);
  if (!app) return res.status(404).json({ error: 'Application not found' });

  const detail = db.prepare('SELECT * FROM application_details WHERE application_id = ?').get(app.id);
  const renterProfile = db.prepare('SELECT * FROM renter_profiles WHERE user_id = ?').get(app.user_id);
  const rentalHistory = db.prepare('SELECT * FROM rental_history WHERE user_id = ? ORDER BY id').all(app.user_id);

  // Behavioral context
  const saved = !!db.prepare('SELECT 1 FROM saves WHERE user_id = ? AND listing_id = ?').get(app.user_id, app.listing_id);
  const liked = !!db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND listing_id = ?').get(app.user_id, app.listing_id);
  const following = !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(app.user_id, app.user_id);

  res.json({ application: app, detail, renterProfile, rentalHistory, engagement: { saved, liked, following } });
});

// ═══════════════════════════════════════════════════════════
//  TOURS
// ═══════════════════════════════════════════════════════════

app.post('/api/tours', (req, res) => {
  const { user_id, listing_id, agent_id, date, time, notes } = req.body;
  const result = db.prepare('INSERT INTO tours (user_id, listing_id, agent_id, date, time, notes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(user_id, listing_id, agent_id||null, date, time, notes||'');
  const tour = db.prepare('SELECT * FROM tours WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ tour });
});

app.get('/api/tours/:user_id', (req, res) => {
  const tours = db.prepare(`
    SELECT t.*, l.title as listing_title, l.cover_photo, l.price, l.city,
      u.name as agent_name
    FROM tours t
    JOIN listings l ON t.listing_id = l.id
    LEFT JOIN users u ON t.agent_id = u.id
    WHERE t.user_id = ?
    ORDER BY t.date DESC
  `).all(req.params.user_id);
  res.json({ tours });
});

app.patch('/api/tours/:id', (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE tours SET status = ? WHERE id = ?').run(status, req.params.id);
  const tour = db.prepare('SELECT * FROM tours WHERE id = ?').get(req.params.id);
  res.json({ tour });
});

// ═══════════════════════════════════════════════════════════
//  COMMENTS
// ═══════════════════════════════════════════════════════════

app.get('/api/comments/:listing_id', (req, res) => {
  const comments = db.prepare(`
    SELECT c.*, u.name as user_name, u.profile_photo as user_photo
    FROM comments c JOIN users u ON c.user_id = u.id
    WHERE c.listing_id = ? AND c.parent_id IS NULL
    ORDER BY c.created_at DESC
  `).all(req.params.listing_id);

  // Attach replies
  for (const comment of comments) {
    comment.replies = db.prepare(`
      SELECT c.*, u.name as user_name, u.profile_photo as user_photo
      FROM comments c JOIN users u ON c.user_id = u.id
      WHERE c.parent_id = ?
      ORDER BY c.created_at ASC
    `).all(comment.id);
  }
  res.json({ comments });
});

app.post('/api/comments', (req, res) => {
  const { user_id, listing_id, parent_id, text } = req.body;
  const result = db.prepare('INSERT INTO comments (user_id, listing_id, parent_id, text) VALUES (?, ?, ?, ?)')
    .run(user_id, listing_id, parent_id||null, text);
  const comment = db.prepare('SELECT c.*, u.name as user_name FROM comments c JOIN users u ON c.user_id = u.id WHERE c.id = ?').get(result.lastInsertRowid);
  res.status(201).json({ comment });
});

// ═══════════════════════════════════════════════════════════
//  SEARCH AGENTS
// ═══════════════════════════════════════════════════════════

app.get('/api/agents', (req, res) => {
  const { search } = req.query;
  let sql = `SELECT id, name, email, company, profile_photo, bio, location,
    (SELECT COUNT(*) FROM listings WHERE user_id = users.id AND status = 'active') as listing_count,
    (SELECT COUNT(*) FROM follows WHERE following_id = users.id) as follower_count
    FROM users WHERE role = 'agent'`;
  const params = [];
  if (search) {
    sql += ' AND (name LIKE ? OR company LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += ' ORDER BY follower_count DESC';
  const agents = db.prepare(sql).all(...params);
  res.json({ agents });
});

// ═══════════════════════════════════════════════════════════
//  GROUP CHATS
// ═══════════════════════════════════════════════════════════

// Create group chat
app.post('/api/groups', (req, res) => {
  const { name, created_by, member_ids, icon_color } = req.body;
  if (!name || !created_by) return res.status(400).json({ error: 'name and created_by required' });

  const result = db.prepare('INSERT INTO group_chats (name, created_by, icon_color) VALUES (?, ?, ?)')
    .run(name, created_by, icon_color || 'ff5733');
  const groupId = result.lastInsertRowid;

  // Add creator as admin
  db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(groupId, created_by, 'admin');

  // Add other members
  if (member_ids && member_ids.length) {
    const insert = db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)');
    member_ids.forEach(uid => { if (uid !== created_by) insert.run(groupId, uid); });
  }

  // Add system message
  db.prepare("INSERT INTO group_messages (group_id, sender_id, text, type) VALUES (?, ?, ?, 'system')")
    .run(groupId, created_by, `Group "${name}" created`);

  const group = db.prepare('SELECT * FROM group_chats WHERE id = ?').get(groupId);
  res.status(201).json({ group });
});

// Get user's group chats
app.get('/api/groups/:user_id', (req, res) => {
  const groups = db.prepare(`
    SELECT g.*,
      (SELECT text FROM group_messages WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1) as last_message,
      (SELECT u.name FROM group_messages gm JOIN users u ON gm.sender_id = u.id WHERE gm.group_id = g.id ORDER BY gm.created_at DESC LIMIT 1) as last_sender,
      (SELECT created_at FROM group_messages WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1) as last_message_at,
      (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count
    FROM group_chats g
    JOIN group_members gm ON g.id = gm.group_id
    WHERE gm.user_id = ?
    ORDER BY last_message_at DESC
  `).all(req.params.user_id);
  res.json({ groups });
});

// Get group details + members
app.get('/api/groups/:group_id/details', (req, res) => {
  const group = db.prepare('SELECT * FROM group_chats WHERE id = ?').get(req.params.group_id);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  const members = db.prepare(`
    SELECT u.id, u.name, u.role, u.company, u.profile_photo, gm.role as group_role
    FROM group_members gm JOIN users u ON gm.user_id = u.id
    WHERE gm.group_id = ?
  `).all(req.params.group_id);
  res.json({ group, members });
});

// Get group messages
app.get('/api/groups/:group_id/messages', (req, res) => {
  const messages = db.prepare(`
    SELECT gm.*, u.name as sender_name, u.profile_photo as sender_photo
    FROM group_messages gm JOIN users u ON gm.sender_id = u.id
    WHERE gm.group_id = ?
    ORDER BY gm.created_at ASC
  `).all(req.params.group_id);
  res.json({ messages });
});

// Send group message
app.post('/api/groups/:group_id/messages', (req, res) => {
  const { sender_id, text, type, metadata } = req.body;
  if (!sender_id || !text) return res.status(400).json({ error: 'sender_id and text required' });

  const result = db.prepare('INSERT INTO group_messages (group_id, sender_id, text, type, metadata) VALUES (?, ?, ?, ?, ?)')
    .run(req.params.group_id, sender_id, text, type || 'text', JSON.stringify(metadata || {}));
  const message = db.prepare('SELECT gm.*, u.name as sender_name FROM group_messages gm JOIN users u ON gm.sender_id = u.id WHERE gm.id = ?')
    .get(result.lastInsertRowid);
  res.status(201).json({ message });
});

// Add member to group
app.post('/api/groups/:group_id/members', (req, res) => {
  const { user_id } = req.body;
  try {
    db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)').run(req.params.group_id, user_id);
    const user = db.prepare('SELECT name FROM users WHERE id = ?').get(user_id);
    db.prepare("INSERT INTO group_messages (group_id, sender_id, text, type) VALUES (?, ?, ?, 'system')")
      .run(req.params.group_id, user_id, `${user.name} joined the group`);
    res.status(201).json({ success: true });
  } catch(e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Already a member' });
    throw e;
  }
});

// Leave group
app.delete('/api/groups/:group_id/members/:user_id', (req, res) => {
  db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(req.params.group_id, req.params.user_id);
  const user = db.prepare('SELECT name FROM users WHERE id = ?').get(req.params.user_id);
  db.prepare("INSERT INTO group_messages (group_id, sender_id, text, type) VALUES (?, ?, ?, 'system')")
    .run(req.params.group_id, parseInt(req.params.user_id), `${user.name} left the group`);
  res.json({ success: true });
});

// ═══════════════════════════════════════════════════════════
//  STATS
// ═══════════════════════════════════════════════════════════

app.get('/api/stats/:user_id', (req, res) => {
  const uid = req.params.user_id;
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(uid);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (user.role === 'agent') {
    const listings = db.prepare("SELECT COUNT(*) as c FROM listings WHERE user_id = ? AND status = 'active'").get(uid).c;
    const followers = db.prepare('SELECT COUNT(*) as c FROM follows WHERE following_id = ?').get(uid).c;
    const tours = db.prepare('SELECT COUNT(*) as c FROM tours WHERE agent_id = ?').get(uid).c;
    res.json({ listings, followers, tours });
  } else {
    const saved = db.prepare('SELECT COUNT(*) as c FROM saves WHERE user_id = ?').get(uid).c;
    const liked = db.prepare('SELECT COUNT(*) as c FROM likes WHERE user_id = ?').get(uid).c;
    const following = db.prepare('SELECT COUNT(*) as c FROM follows WHERE follower_id = ?').get(uid).c;
    res.json({ saved, liked, following });
  }
});

// ═══════════════════════════════════════════════════════════
//  FILE UPLOADS (Express 5 compatible — wrap multer in async)
// ═══════════════════════════════════════════════════════════

// Helper: wrap multer for Express 5
function handleUpload(multerFn) {
  return (req, res, next) => {
    multerFn(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  };
}

// Upload single image
app.post('/api/upload', handleUpload(upload.single('file')), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `/uploads/${req.file.filename}`;
  res.status(201).json({ url, filename: req.file.filename, size: req.file.size });
});

// Upload multiple images
app.post('/api/upload/multiple', handleUpload(upload.array('files', 20)), (req, res) => {
  if (!req.files || !req.files.length) return res.status(400).json({ error: 'No files uploaded' });
  const files = req.files.map(f => ({
    url: `/uploads/${f.filename}`,
    filename: f.filename,
    size: f.size,
    originalName: f.originalname,
  }));
  res.status(201).json({ files });
});

// Upload video
app.post('/api/upload/video', handleUpload(upload.single('video')), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No video uploaded' });
  const url = `/uploads/${req.file.filename}`;
  res.status(201).json({ url, filename: req.file.filename, size: req.file.size });
});

// ═══════════════════════════════════════════════════════════
//  STATIC FILES (after all API routes so /api/* isn't caught)
// ═══════════════════════════════════════════════════════════
app.use(express.static(path.join(__dirname)));

// ═══════════════════════════════════════════════════════════
//  START
// ═══════════════════════════════════════════════════════════

app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║   🏠  The Curator API — Running!        ║
  ║   http://localhost:${PORT}                 ║
  ║                                          ║
  ║   Endpoints:                             ║
  ║   POST   /api/auth/signup                ║
  ║   POST   /api/auth/login                 ║
  ║   GET    /api/listings                   ║
  ║   POST   /api/listings                   ║
  ║   GET    /api/conversations/:user_id     ║
  ║   POST   /api/messages                   ║
  ║   GET    /api/agents                     ║
  ║   ...and more                            ║
  ╚══════════════════════════════════════════╝
  `);
});
