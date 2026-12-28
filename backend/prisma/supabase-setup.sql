-- Run this ONCE in Supabase: SQL Editor > New query.
-- It makes the database user of the MediVault backend, which can use the MediVault tables and nothing else.
-- First replace CHANGE_THIS_PASSWORD with a new password of at least 20 letters and numbers.

create extension if not exists btree_gist;

create user prisma with password 'CHANGE_THIS_PASSWORD';

-- Lets the Supabase dashboard show the tables this user creates.
grant prisma to postgres;

grant usage, create on schema public to prisma;
