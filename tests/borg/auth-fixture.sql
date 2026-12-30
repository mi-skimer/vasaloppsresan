-- Only isolated test database: mimic existing auth.users foreign key.
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-4000-8000-000000000501'),('00000000-0000-4000-8000-000000000502'),('00000000-0000-4000-8000-000000000503');
