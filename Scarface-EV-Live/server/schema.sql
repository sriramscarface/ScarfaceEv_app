CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    name text NOT NULL DEFAULT 'User',
    roles jsonb NOT NULL DEFAULT '["driver"]'::jsonb,
    green_credits integer NOT NULL DEFAULT 0,
    profile_image_url text,
    phone_number text,
    created_at timestamptz NOT NULL DEFAULT now(),
    is_verified boolean,
    total_bookings integer,
    rating double precision,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS otp_challenges (
    email text PRIMARY KEY,
    code_hash text NOT NULL,
    expires_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    sent_at timestamptz NOT NULL DEFAULT now(),
    name text
);

CREATE TABLE IF NOT EXISTS stations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    payload jsonb NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    locked_booking_id uuid,
    latitude double precision,
    longitude double precision,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stations_owner_idx ON stations(owner_id);
CREATE INDEX IF NOT EXISTS stations_enabled_idx ON stations(enabled);

CREATE TABLE IF NOT EXISTS bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    station_id uuid REFERENCES stations(id) ON DELETE SET NULL,
    host_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    driver_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status text NOT NULL,
    payload jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_host_idx ON bookings(host_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_driver_idx ON bookings(driver_id, created_at DESC);

CREATE TABLE IF NOT EXISTS profile_images (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    content_type text NOT NULL,
    image_data bytea NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
