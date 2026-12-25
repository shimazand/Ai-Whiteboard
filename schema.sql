create table if not exists board_updates(id bigserial primary key,board_id text not null,update_data bytea not null);
create index if not exists updates_board on board_updates(board_id,id);
create table if not exists board_snapshots(board_id text primary key,snapshot bytea not null,updated_at timestamptz default now());
create table if not exists board_versions(id bigserial primary key,board_id text not null,snapshot bytea not null,label text,created_at timestamptz default now());
create table if not exists users_mirro(id text primary key, handle text unique not null,password_hash text not null);
create table if not exists workspaces(id uuid primary key default gen_random_uuid(), owner_id text references users_mirro,name text not null);
create table if not exists boards(id text primary key, workspace_id uuid references workspaces,name text not null);
create table if not exists board_members(board_id text references boards,user_id text,handle text not null,role text not null,primary key(board_id,user_id),unique(board_id,handle));
create table if not exists invites(code uuid primary key default gen_random_uuid(),board_id text references boards,role text not null,expires timestamptz default now()+interval '7 days');
create table if not exists board_comments(
 id uuid primary key default gen_random_uuid(), board_id text not null,object_id text not null,
 user_id text not null,user_name text not null,body text not null,parent_id uuid references board_comments,
 resolved boolean default false,created_at timestamptz default now());
create index if not exists comments_board on board_comments(board_id,created_at);
-- Separate inbox avoids modifying older notification schemas.
create table if not exists comment_notifications(
 id uuid primary key default gen_random_uuid(),board_id text not null,user_id text not null,
 comment_id uuid references board_comments, seen boolean default false,created_at timestamptz default now());
create index if not exists inbox on comment_notifications(board_id,user_id,created_at);
create table if not exists ai_jobs(id uuid primary key default gen_random_uuid(),board_id text,user_id text,kind text,input jsonb,status text default 'pending',result jsonb,created_at timestamptz default now(),started timestamptz);
