CREATE TABLE IF NOT EXISTS `changes` (
	`seq` integer PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target` text NOT NULL,
	`title` text NOT NULL,
	`time` integer NOT NULL,
	`demo` integer DEFAULT 0 NOT NULL
);
CREATE TABLE IF NOT EXISTS `entries` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`data` text NOT NULL
);
CREATE TABLE IF NOT EXISTS `pages` (
	`doc` text NOT NULL,
	`version` integer NOT NULL,
	`time` integer NOT NULL,
	`editor` text NOT NULL,
	`body` text NOT NULL,
	PRIMARY KEY(`doc`, `version`)
);
CREATE TABLE IF NOT EXISTS accounts(
 member TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL,
 verifier TEXT NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
 digest TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES accounts(member) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_member ON sessions(member);
CREATE TABLE IF NOT EXISTS invites(
 digest TEXT PRIMARY KEY, member TEXT NOT NULL UNIQUE, login TEXT NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS entries_kind ON entries(kind);
