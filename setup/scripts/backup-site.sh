#!/usr/bin/env bash
# Run on the Mac: copies the live database and uploads off the server, then proves
# the copy opens. Without it the VPS holds the only copy of the live content.
# Usage: bash setup/scripts/backup-site.sh user@server
# api/tests/guide-uploads-and-images.test.js (row 7 of setup/ARCHITECTURE/uploads-and-images.md)
# reads this file for `public/uploads-originals`, so renaming that path or this file breaks the test.
set -euo pipefail
umask 077

server="${1:?usage: backup-site.sh user@server}"
app="${REMOTE_APP:-/var/www/thejesuswebsite}"
root="${BACKUP_ROOT:-$HOME/Backups/thejesuswebsite}"
dest="$root/$(date +%Y-%m-%d-%H%M%S)"

echo "1/3 Connecting to the server..."
remote_tmp="$(ssh "$server" 'mktemp -d')"
trap 'ssh "$server" "rm -rf \"$remote_tmp\""' EXIT

echo "2/3 Copying the database and pictures on the server..."
# better-sqlite3's backup is safe while the site writes; copying the file is not.
ssh "$server" "cd '$app/api' && node -e \"require('better-sqlite3')('../database/thejesuswebsite.db',{readonly:true}).backup('$remote_tmp/site.db').catch(e=>{console.error(e);process.exit(1)})\" && tar -czf '$remote_tmp/uploads.tar.gz' -C '$app' public/uploads \$(cd '$app' && ls -d public/uploads-originals 2>/dev/null)"

echo "3/3 Downloading to this Mac, then testing the copy. This can take some minutes..."
mkdir -p "$dest"
scp "$server:$remote_tmp/site.db" "$server:$remote_tmp/uploads.tar.gz" "$dest/"

# Restore test: work on copies, so the backup itself is never opened for writing.
check="$(mktemp -d)"
cp "$dest/site.db" "$check/site.db"
result="$(sqlite3 "$check/site.db" 'PRAGMA integrity_check;')"
tables="$(sqlite3 "$check/site.db" "SELECT count(*) FROM sqlite_master WHERE type='table';")"
tar -xzf "$dest/uploads.tar.gz" -C "$check"
files="$(find "$check/public/uploads" -type f | wc -l | tr -d ' ')"
rm -rf "$check"
[[ "$result" == "ok" && "$tables" -gt 0 ]] || { echo "Restore test FAILED: $result ($tables tables)" >&2; exit 1; }
echo "Backup ok: $dest ($tables tables, $files uploaded files)"

# 35 days is the longest a deleted record may stay in a backup. Pruning runs only
# after a good backup, so a broken run never removes the last copies.
find "$root" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +35 -exec rm -rf {} +
