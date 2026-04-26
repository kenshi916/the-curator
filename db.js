const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'curator.db'));

// Enable WAL mode for better concurrent performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ─── Schema ───────────────────────────────────────────────
db.exec(`

  -- Users / Accounts
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password      TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'renter' CHECK(role IN ('renter','agent')),
    phone         TEXT DEFAULT '',
    company       TEXT DEFAULT '',
    license       TEXT DEFAULT '',
    bio           TEXT DEFAULT '',
    location      TEXT DEFAULT '',
    profile_photo TEXT DEFAULT '',
    theme         TEXT DEFAULT 'dark',
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Listings (properties)
  CREATE TABLE IF NOT EXISTS listings (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    title         TEXT NOT NULL,
    price         TEXT NOT NULL,
    address       TEXT DEFAULT '',
    city          TEXT DEFAULT '',
    neighborhood  TEXT DEFAULT '',
    beds          INTEGER DEFAULT 0,
    baths         INTEGER DEFAULT 0,
    sqft          TEXT DEFAULT '',
    type          TEXT DEFAULT 'Apartment',
    description   TEXT DEFAULT '',
    cover_photo   TEXT DEFAULT '',
    photos        TEXT DEFAULT '[]',
    video_url     TEXT DEFAULT '',
    amenities     TEXT DEFAULT '[]',
    pet_policy    TEXT DEFAULT '',
    available_date TEXT DEFAULT '',
    status        TEXT DEFAULT 'active' CHECK(status IN ('active','draft','archived')),
    likes_count   INTEGER DEFAULT 0,
    saves_count   INTEGER DEFAULT 0,
    views_count   INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Follows (renter follows agent)
  CREATE TABLE IF NOT EXISTS follows (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    follower_id   INTEGER NOT NULL,
    following_id  INTEGER NOT NULL,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (follower_id)  REFERENCES users(id),
    FOREIGN KEY (following_id) REFERENCES users(id),
    UNIQUE(follower_id, following_id)
  );

  -- Saves (user saves a listing)
  CREATE TABLE IF NOT EXISTS saves (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    listing_id    INTEGER NOT NULL,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)    REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    UNIQUE(user_id, listing_id)
  );

  -- Likes (user likes a listing)
  CREATE TABLE IF NOT EXISTS likes (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    listing_id    INTEGER NOT NULL,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)    REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    UNIQUE(user_id, listing_id)
  );

  -- Conversations
  CREATE TABLE IF NOT EXISTS conversations (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    agent_id      INTEGER NOT NULL,
    listing_id    INTEGER,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)    REFERENCES users(id),
    FOREIGN KEY (agent_id)   REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    UNIQUE(user_id, agent_id)
  );

  -- Messages
  CREATE TABLE IF NOT EXISTS messages (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    sender_id       INTEGER NOT NULL,
    text            TEXT NOT NULL,
    type            TEXT DEFAULT 'text' CHECK(type IN ('text','listing_card','tour_card','image')),
    metadata        TEXT DEFAULT '{}',
    read            INTEGER DEFAULT 0,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id),
    FOREIGN KEY (sender_id)       REFERENCES users(id)
  );

  -- Notifications
  CREATE TABLE IF NOT EXISTS notifications (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    type        TEXT DEFAULT 'general',
    title       TEXT NOT NULL,
    body        TEXT DEFAULT '',
    icon        TEXT DEFAULT 'notifications',
    link        TEXT DEFAULT '',
    read        INTEGER DEFAULT 0,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Applications
  CREATE TABLE IF NOT EXISTS applications (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    listing_id  INTEGER NOT NULL,
    status      TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),
    move_in     TEXT DEFAULT '',
    message     TEXT DEFAULT '',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)    REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id)
  );

  -- Tours
  CREATE TABLE IF NOT EXISTS tours (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    listing_id  INTEGER NOT NULL,
    agent_id    INTEGER,
    date        TEXT NOT NULL,
    time        TEXT NOT NULL,
    status      TEXT DEFAULT 'confirmed' CHECK(status IN ('confirmed','cancelled','completed')),
    notes       TEXT DEFAULT '',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)    REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (agent_id)   REFERENCES users(id)
  );

  -- Group Chats
  CREATE TABLE IF NOT EXISTS group_chats (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    icon_color    TEXT DEFAULT 'ff5733',
    created_by    INTEGER NOT NULL,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  -- Group Chat Members
  CREATE TABLE IF NOT EXISTS group_members (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id      INTEGER NOT NULL,
    user_id       INTEGER NOT NULL,
    role          TEXT DEFAULT 'member' CHECK(role IN ('admin','member')),
    joined_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id) REFERENCES group_chats(id),
    FOREIGN KEY (user_id)  REFERENCES users(id),
    UNIQUE(group_id, user_id)
  );

  -- Group Messages
  CREATE TABLE IF NOT EXISTS group_messages (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id      INTEGER NOT NULL,
    sender_id     INTEGER NOT NULL,
    text          TEXT NOT NULL,
    type          TEXT DEFAULT 'text',
    metadata      TEXT DEFAULT '{}',
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id)  REFERENCES group_chats(id),
    FOREIGN KEY (sender_id) REFERENCES users(id)
  );

  -- Comments on listings
  CREATE TABLE IF NOT EXISTS comments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    listing_id  INTEGER NOT NULL,
    parent_id   INTEGER,
    text        TEXT NOT NULL,
    likes_count INTEGER DEFAULT 0,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)    REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (parent_id)  REFERENCES comments(id)
  );

  -- Universal Renter Profile (fill once, reuse everywhere)
  CREATE TABLE IF NOT EXISTS renter_profiles (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id           INTEGER NOT NULL UNIQUE,
    legal_name        TEXT DEFAULT '',
    dob               TEXT DEFAULT '',
    ssn_encrypted     TEXT DEFAULT '',
    current_address   TEXT DEFAULT '',
    gov_id_url        TEXT DEFAULT '',
    num_occupants     INTEGER DEFAULT 1,
    pets_json         TEXT DEFAULT '[]',
    vehicles_json     TEXT DEFAULT '[]',
    preferred_move_in TEXT DEFAULT '',
    desired_lease_months INTEGER DEFAULT 12,
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Rental History entries
  CREATE TABLE IF NOT EXISTS rental_history (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id           INTEGER NOT NULL,
    address           TEXT DEFAULT '',
    landlord_name     TEXT DEFAULT '',
    landlord_phone    TEXT DEFAULT '',
    landlord_email    TEXT DEFAULT '',
    rent_amount       TEXT DEFAULT '',
    start_date        TEXT DEFAULT '',
    end_date          TEXT DEFAULT '',
    reason_leaving    TEXT DEFAULT '',
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Extended application details (per submission)
  CREATE TABLE IF NOT EXISTS application_details (
    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id        INTEGER NOT NULL,
    employer_name         TEXT DEFAULT '',
    job_title             TEXT DEFAULT '',
    monthly_gross_income  REAL DEFAULT 0,
    employment_length     TEXT DEFAULT '',
    supervisor_name       TEXT DEFAULT '',
    supervisor_phone      TEXT DEFAULT '',
    pay_stubs_urls        TEXT DEFAULT '[]',
    bank_statements_urls  TEXT DEFAULT '[]',
    tax_returns_urls      TEXT DEFAULT '[]',
    offer_letter_url      TEXT DEFAULT '',
    income_meets_3x       INTEGER DEFAULT 0,
    credit_bg_consent     INTEGER DEFAULT 0,
    application_fee       REAL DEFAULT 75,
    screening_report_url  TEXT DEFAULT '',
    cosigner_needed       INTEGER DEFAULT 0,
    cosigner_name         TEXT DEFAULT '',
    cosigner_email        TEXT DEFAULT '',
    cosigner_phone        TEXT DEFAULT '',
    cosigner_income       TEXT DEFAULT '',
    cosigner_employer     TEXT DEFAULT '',
    references_json       TEXT DEFAULT '[]',
    personal_statement    TEXT DEFAULT '',
    reason_moving         TEXT DEFAULT '',
    renters_insurance     TEXT DEFAULT '',
    esignature_name       TEXT DEFAULT '',
    esignature_date       TEXT DEFAULT '',
    is_first_rental       INTEGER DEFAULT 0,
    eviction_disclosed    INTEGER DEFAULT 0,
    eviction_explanation  TEXT DEFAULT '',
    created_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id) REFERENCES applications(id)
  );

  -- Saved searches (with alert preferences)
  CREATE TABLE IF NOT EXISTS saved_searches (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    name          TEXT NOT NULL,
    criteria_json TEXT DEFAULT '{}',
    alerts_email  INTEGER DEFAULT 1,
    alerts_push   INTEGER DEFAULT 1,
    last_run_at   DATETIME,
    new_matches   INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Collections (folders like "NYC trip", "Couple picks")
  CREATE TABLE IF NOT EXISTS collections (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    name        TEXT NOT NULL,
    icon_color  TEXT DEFAULT '',
    is_shared   INTEGER DEFAULT 0,
    share_token TEXT UNIQUE,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS collection_items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL,
    listing_id    INTEGER NOT NULL,
    note          TEXT DEFAULT '',
    added_by      INTEGER,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (collection_id) REFERENCES collections(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    UNIQUE(collection_id, listing_id)
  );

  -- Shared wishlists (collaborative — for roommates/couples)
  CREATE TABLE IF NOT EXISTS wishlists (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id    INTEGER NOT NULL,
    name        TEXT NOT NULL,
    description TEXT DEFAULT '',
    share_token TEXT UNIQUE NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS wishlist_members (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    wishlist_id INTEGER NOT NULL,
    user_id     INTEGER NOT NULL,
    role        TEXT DEFAULT 'member',      -- 'owner' | 'member'
    joined_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (wishlist_id) REFERENCES wishlists(id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    UNIQUE(wishlist_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS wishlist_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    wishlist_id INTEGER NOT NULL,
    listing_id  INTEGER NOT NULL,
    added_by    INTEGER NOT NULL,
    note        TEXT DEFAULT '',
    vote_love   INTEGER DEFAULT 0,         -- count of love reactions
    vote_meh    INTEGER DEFAULT 0,         -- count of meh reactions
    vote_nope   INTEGER DEFAULT 0,         -- count of nope reactions
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (wishlist_id) REFERENCES wishlists(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (added_by) REFERENCES users(id),
    UNIQUE(wishlist_id, listing_id)
  );

  CREATE TABLE IF NOT EXISTS wishlist_votes (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    wishlist_item_id INTEGER NOT NULL,
    user_id         INTEGER NOT NULL,
    reaction        TEXT NOT NULL,          -- 'love' | 'meh' | 'nope'
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (wishlist_item_id) REFERENCES wishlist_items(id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    UNIQUE(wishlist_item_id, user_id)
  );

  -- Alerts (price drops, availability changes, new matches)
  CREATE TABLE IF NOT EXISTS alerts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    type        TEXT NOT NULL,              -- 'price_drop' | 'back_on_market' | 'new_match' | 'price_jump'
    listing_id  INTEGER,
    search_id   INTEGER,
    old_value   TEXT,
    new_value   TEXT,
    message     TEXT,
    read_at     DATETIME,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (search_id) REFERENCES saved_searches(id)
  );

  -- Price history (for detecting drops)
  CREATE TABLE IF NOT EXISTS price_history (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id  INTEGER NOT NULL,
    price       TEXT NOT NULL,
    changed_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (listing_id) REFERENCES listings(id)
  );

`);

// Add columns to applications table if they don't exist
try { db.exec("ALTER TABLE applications ADD COLUMN lease_term TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE applications ADD COLUMN screening_status TEXT DEFAULT 'pending'"); } catch(e) {}

// Add columns to listings for availability tracking
try { db.exec("ALTER TABLE listings ADD COLUMN availability TEXT DEFAULT 'available'"); } catch(e) {}
try { db.exec("ALTER TABLE listings ADD COLUMN last_price_change DATETIME"); } catch(e) {}

// ─── Seed demo data ──────────────────────────────────────

const seedAgents = [
  { name: 'Marcus Chen',   email: 'marcus@curator.com',   company: 'Vanguard Realty',       password: 'demo123' },
  { name: 'Sofia Reyes',   email: 'sofia@curator.com',    company: 'Pinnacle Properties',   password: 'demo123' },
  { name: 'James Park',    email: 'james@curator.com',    company: 'Metropolitan Living',   password: 'demo123' },
  { name: 'Ava Mitchell',  email: 'ava@curator.com',      company: 'Luxe Real Estate',      password: 'demo123' },
  { name: 'Liam Torres',   email: 'liam@curator.com',     company: 'Summit Realty Group',   password: 'demo123' },
];

const seedListings = [
  { title: 'The Mason',             price: '$4,250/mo', city: 'West Loop',       beds: 2, baths: 2, sqft: '1,100', type: 'Apartment',  agent_idx: 0,
    cover_photo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCIeAF9gXC1uN96yuAYsuo2dBsJw9w_I9lNXKgNiYMFGN52YPoM5qJ6299ll2vu5urx6JELylOalWuIyAVSZ9MzqBWZaKsJB_xQrLpbNwKTaxiqiQboyDvcfuqudB_WckgHGeWBvNTAUASAmXMdenJHebO5PQHJNGjNxLq7YI1XtpfuUtcYo9WtQlMG1gf5HDsbYL5qo310IgZ6VNhneZv_5kf-OoSXQDi09aKPw4aTW09YPsnW4OBfemnCuYUcmUkWPx4bKmM_StE' },
  { title: 'Skyline Lofts',         price: '$3,200/mo', city: 'Arts District',   beds: 1, baths: 1, sqft: '850',   type: 'Loft',       agent_idx: 1,
    cover_photo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDHyy-iKCzHSCCkQvRWNNxmJxMPXaEkTJ84XMBj4B1ZZMq_pPbDg7R3nqGze_O6vlKG4C-K-oXDLolMaSZxIx0Uxt7fwCjCqWwRLTTbylWxR7J44w9qhNHtGjsCd-Sp-5VqLZJ4uw' },
  { title: 'The Meridian',          price: '$4,500/mo', city: 'Midtown',         beds: 3, baths: 2, sqft: '1,600', type: 'Apartment',  agent_idx: 2,
    cover_photo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBY5HBBKMnQ_0H29IZJPy4Koy4JwygW1dELTaMaAuyTh0-c5dHVPjJAzF22iNvrsH3EQXSA3RVQUO9vXsNHIpMfkXUP4Lj-TA' },
  { title: 'Parkview Residences',   price: '$2,100/mo', city: 'Uptown',          beds: 1, baths: 1, sqft: '720',   type: 'Studio',     agent_idx: 3,
    cover_photo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuA7Xq0ANqjH4MRJqhU0OvPnf67YgBRXJpJY7V5pXGjhm6gHBjFi6jz6Qmj4bGj5LgO_MjSPjZAh6CLqyTFI_VxGzFjXJTTMQ' },
  { title: 'Harbor Point',          price: '$5,800/mo', city: 'Waterfront',      beds: 3, baths: 3, sqft: '2,100', type: 'Penthouse',  agent_idx: 4,
    cover_photo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDDyPGYdEHZIxPXG8IYocRz0AGrfqjxH7L3F3WP06iH9RNI2sJAk3aVG5MKxPJg3zTQVAJ8F9FJSi6JAtUGvXfmG-Tz' },
];

// Only seed if empty
const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
if (userCount === 0) {
  const bcrypt = require('bcryptjs');
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password, role, company)
    VALUES (@name, @email, @password, @role, @company)
  `);
  const insertListing = db.prepare(`
    INSERT INTO listings (user_id, title, price, city, beds, baths, sqft, type, cover_photo)
    VALUES (@user_id, @title, @price, @city, @beds, @baths, @sqft, @type, @cover_photo)
  `);

  const seedAll = db.transaction(() => {
    // Insert agents
    const agentIds = [];
    for (const agent of seedAgents) {
      const hash = bcrypt.hashSync(agent.password, 10);
      const result = insertUser.run({
        name: agent.name, email: agent.email,
        password: hash, role: 'agent', company: agent.company
      });
      agentIds.push(result.lastInsertRowid);
    }

    // Insert listings
    for (const listing of seedListings) {
      insertListing.run({
        user_id: agentIds[listing.agent_idx],
        title: listing.title, price: listing.price,
        city: listing.city, beds: listing.beds, baths: listing.baths,
        sqft: listing.sqft, type: listing.type, cover_photo: listing.cover_photo,
      });
    }
  });

  seedAll();
  console.log('✅ Database seeded with demo agents & listings');
}

module.exports = db;
